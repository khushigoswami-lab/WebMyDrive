<?php
/**
 * ZohoBooksService
 *
 * Creates and sends invoices via Zoho Books API (India — zohoapis.in).
 * OAuth access tokens are cached persistently (in DB and temp file) to respect
 * Zoho's 10-per-10-minutes token refresh rate limit.
 *
 * GST logic:
 *   - Billing state = Gujarat → CGST 9% + SGST 9%
 *   - Any other state / country  → IGST 18%
 */

declare(strict_types=1);

class ZohoBooksService
{
    private const API_BASE  = 'https://www.zohoapis.in/books/v3';
    private const TOKEN_URL = 'https://accounts.zoho.in/oauth/v2/token';

    // ── Access Token Caching (in-memory + database + file fallback) ───────────

    private static ?string $accessToken = null;

    private static function getCachedToken(): ?string
    {
        if (self::$accessToken !== null && self::$accessToken !== '') {
            return self::$accessToken;
        }

        // 1. Try DB cache (AdminConfig table)
        try {
            $row = Database::queryOne(
                "SELECT `value` FROM AdminConfig WHERE `key` = 'ZOHO_BOOKS_TOKEN_CACHE'"
            );
            if ($row && !empty($row['value'])) {
                $cache = json_decode((string)$row['value'], true);
                if (!empty($cache['access_token']) && !empty($cache['expires_at'])) {
                    // Use cached token if at least 120 seconds remain before expiry
                    if (time() < ((int)$cache['expires_at'] - 120)) {
                        self::$accessToken = (string)$cache['access_token'];
                        return self::$accessToken;
                    }
                }
            }
        } catch (Throwable $e) {
            // AdminConfig table might not be initialized or accessible yet
        }

        // 2. Try file cache fallback
        $file = sys_get_temp_dir() . '/zoho_books_token_cache.json';
        if (file_exists($file)) {
            $content = @file_get_contents($file);
            if ($content) {
                $cache = json_decode($content, true);
                if (!empty($cache['access_token']) && !empty($cache['expires_at'])) {
                    if (time() < ((int)$cache['expires_at'] - 120)) {
                        self::$accessToken = (string)$cache['access_token'];
                        return self::$accessToken;
                    }
                }
            }
        }

        return null;
    }

    private static function saveCachedToken(string $token, int $expiresIn = 3600): void
    {
        self::$accessToken = $token;
        $expiresAt = time() + max(300, $expiresIn);
        $payload   = json_encode(['access_token' => $token, 'expires_at' => $expiresAt]);

        // Save in DB
        try {
            Database::execute(
                'INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES (\'ZOHO_BOOKS_TOKEN_CACHE\', :val, NOW())
                 ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = VALUES(updatedAt)',
                [':val' => $payload]
            );
        } catch (Throwable $e) {
            Logger::warn('[ZohoBooks] Failed to save token cache in DB: ' . $e->getMessage());
        }

        // Save in temp file
        @file_put_contents(sys_get_temp_dir() . '/zoho_books_token_cache.json', $payload);
    }

    private static function invalidateToken(): void
    {
        self::$accessToken = null;
        try {
            Database::execute(
                "DELETE FROM AdminConfig WHERE `key` = 'ZOHO_BOOKS_TOKEN_CACHE'"
            );
        } catch (Throwable $e) {}

        $file = sys_get_temp_dir() . '/zoho_books_token_cache.json';
        if (file_exists($file)) {
            @unlink($file);
        }
    }

    private static function getAccessToken(bool $forceRefresh = false): string
    {
        if (!$forceRefresh) {
            $cached = self::getCachedToken();
            if ($cached !== null && $cached !== '') {
                return $cached;
            }
        }

        $postFields = http_build_query([
            'grant_type'    => 'refresh_token',
            'client_id'     => ZOHO_BOOKS_CLIENT_ID,
            'client_secret' => ZOHO_BOOKS_CLIENT_SECRET,
            'refresh_token' => ZOHO_BOOKS_REFRESH_TOKEN,
        ]);

        $ch = curl_init(self::TOKEN_URL);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $postFields,
            CURLOPT_TIMEOUT        => 15,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $resp    = (string) curl_exec($ch);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($curlErr) {
            throw new RuntimeException("Zoho Books OAuth connection failed: $curlErr");
        }

        $data = json_decode($resp, true) ?? [];
        if (!empty($data['access_token'])) {
            $expiresIn = (int)($data['expires_in'] ?? 3600);
            self::saveCachedToken($data['access_token'], $expiresIn);
            return $data['access_token'];
        }

        $errDesc = $data['error_description'] ?? ($data['error'] ?? $resp);
        if (stripos($errDesc, 'too many requests') !== false || stripos($errDesc, 'Access Denied') !== false) {
            Logger::error("[ZohoBooks] OAuth rate limited: $resp");
            throw new RuntimeException('Zoho Books: OAuth rate limit reached. Please wait a few minutes before trying again.');
        }

        Logger::error("[ZohoBooks] OAuth refresh failed: $resp");
        throw new RuntimeException('Zoho Books: failed to obtain access token: ' . $errDesc);
    }

    // ── Internal cURL helper (JSON) ───────────────────────────────────────────

    private static function call(string $method, string $path, array $body = []): array
    {
        $token = self::getAccessToken();
        $orgId = ZOHO_BOOKS_ORG_ID;
        $url   = self::API_BASE . $path . (str_contains($path, '?') ? '&' : '?') . "organization_id={$orgId}";

        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => [
                'Authorization: Zoho-oauthtoken ' . $token,
                'Content-Type: application/json',
            ],
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_SSL_VERIFYPEER => true,
        ];

        if ($method === 'POST') {
            $opts[CURLOPT_POST]       = true;
            $opts[CURLOPT_POSTFIELDS] = json_encode($body);
        } elseif ($method === 'PUT') {
            $opts[CURLOPT_CUSTOMREQUEST] = 'PUT';
            $opts[CURLOPT_POSTFIELDS]    = json_encode($body);
        } elseif ($method === 'DELETE') {
            $opts[CURLOPT_CUSTOMREQUEST] = 'DELETE';
        }

        $ch = curl_init($url);
        curl_setopt_array($ch, $opts);
        $resp    = curl_exec($ch);
        $code    = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($curlErr) throw new RuntimeException("Zoho Books cURL error: $curlErr");

        // Token expired / revoked — refresh once and retry
        if ($code === 401) {
            Logger::warn('[ZohoBooks] Token unauthorized (HTTP 401). Refreshing token and retrying...');
            self::invalidateToken();
            $newToken = self::getAccessToken(true);
            $opts[CURLOPT_HTTPHEADER] = [
                'Authorization: Zoho-oauthtoken ' . $newToken,
                'Content-Type: application/json',
            ];
            $ch = curl_init($url);
            curl_setopt_array($ch, $opts);
            $resp    = curl_exec($ch);
            $code    = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlErr = curl_error($ch);
            curl_close($ch);
            if ($curlErr) throw new RuntimeException("Zoho Books cURL error: $curlErr");
        }

        $data = json_decode((string)$resp, true) ?? [];
        if ($code < 200 || $code >= 300) {
            Logger::error('[ZohoBooks] API error HTTP=' . $code . ' path=' . $path . ' resp=' . $resp);
            throw new RuntimeException('Zoho Books API error (HTTP ' . $code . '): ' . ($data['message'] ?? $resp));
        }
        return $data;
    }

    // ── Internal cURL helper (binary PDF) ────────────────────────────────────

    private static function callPdf(string $invoiceId): string
    {
        $token = self::getAccessToken();
        $orgId = ZOHO_BOOKS_ORG_ID;
        $url   = self::API_BASE . "/invoices/{$invoiceId}?accept=pdf&organization_id={$orgId}";

        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => [
                'Authorization: Zoho-oauthtoken ' . $token,
                'Accept: application/pdf',
            ],
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_SSL_VERIFYPEER => true,
        ];

        $ch = curl_init($url);
        curl_setopt_array($ch, $opts);
        $pdf     = curl_exec($ch);
        $code    = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($curlErr) throw new RuntimeException("Zoho Books PDF cURL error: $curlErr");

        if ($code === 401) {
            Logger::warn('[ZohoBooks] Token unauthorized (HTTP 401) on PDF fetch. Refreshing token...');
            self::invalidateToken();
            $newToken = self::getAccessToken(true);
            $opts[CURLOPT_HTTPHEADER] = [
                'Authorization: Zoho-oauthtoken ' . $newToken,
                'Accept: application/pdf',
            ];
            $ch = curl_init($url);
            curl_setopt_array($ch, $opts);
            $pdf     = curl_exec($ch);
            $code    = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlErr = curl_error($ch);
            curl_close($ch);
            if ($curlErr) throw new RuntimeException("Zoho Books PDF cURL error: $curlErr");
        }

        if ($code < 200 || $code >= 300) {
            throw new RuntimeException("Zoho Books PDF fetch failed (HTTP $code)");
        }
        return (string) $pdf;
    }

    // ── Build line items + contact (shared) ──────────────────────────────────

    private static function buildPayload(array $data): array
    {
        $activationTs      = strtotime((string) ($data['activationDate'] ?? 'now')) ?: time();
        $activationDate    = date('Y-m-d', $activationTs);
        $activationDateFmt = date('d-M-Y', $activationTs);
        $renewalTs         = strtotime((string) ($data['renewalDate'] ?? '+1 year') . ' -1 day') ?: strtotime('+1 year');
        $renewalDateFmt    = date('d-M-Y', $renewalTs);

        // Zoho requires due_date > invoice_date. Past activation dates break this when
        // Books normalizes invoice_date to today — always issue as of today; keep
        // real activation/renewal in the line-item description.
        $invoiceDate = date('Y-m-d');
        $dueDate     = date('Y-m-d', strtotime($invoiceDate . ' +7 days'));

        $description = sprintf(
            "Username: %s\nActivation Date: %s\nRenewal Type: %s\nNext Renewal Date: %s",
            $data['username'] ?? '',
            $activationDateFmt,
            ucfirst($data['billingPeriod'] ?? 'yearly'),
            $renewalDateFmt
        );

        $planRate       = (float) ($data['planRate'] ?? 0);
        $discountAmount = (float) ($data['discountAmount'] ?? 0);
        if ($planRate <= 0) {
            $planRate = round((float)$data['baseAmount'] / 1.18, 2);
        }

        $lineItems = [[
            'name'        => $data['planName'],
            'description' => $description,
            'rate'        => $planRate,
            'quantity'    => 1,
        ]];

        if ($discountAmount > 0) {
            $lineItems[] = [
                'name'        => 'Discount',
                'description' => '',
                'rate'        => -$discountAmount,
                'quantity'    => 1,
            ];
        }

        $contactId = self::findOrCreateContact(
            (string)($data['customerName'] ?? ''),
            (string)($data['customerEmail'] ?? ''),
            (string)($data['customerPhone'] ?? ''),
            (string)($data['companyName'] ?? ''),
            (string)($data['gstNumber'] ?? ''),
            is_array($data['billingAddress'] ?? null) ? $data['billingAddress'] : []
        );

        $wmdRef = 'WMD-' . str_pad((string)(int)($data['orderId'] ?? 0), 4, '0', STR_PAD_LEFT);

        $payload = [
            'customer_id'      => $contactId,
            'invoice_date'     => $invoiceDate,
            'due_date'         => $dueDate,
            'reference_number' => $wmdRef,
            'purchaseorder_no' => $wmdRef,
            'notes'            => "Thank you for subscribing to WebMyDrive.",
            'line_items'       => $lineItems,
        ];

        // Use Zoho Books Default INV-YY-YY- series (not the WMD-YY-YY- group).
        $groupId = defined('ZOHO_BOOKS_AUTONUMBER_GROUP_ID')
            ? (string) ZOHO_BOOKS_AUTONUMBER_GROUP_ID
            : '2098623000003171023';

        if ($groupId !== '') {
            $payload['autonumbergenerationgroup_id'] = $groupId;
        }

        return $payload;
    }

    // ── Find or create a contact ──────────────────────────────────────────────

    private static function findOrCreateContact(
        string $name,
        string $email,
        string $phone,
        string $companyName,
        string $gstNumber,
        array  $billingAddress
    ): string {
        $email = trim($email);
        $name  = trim($name);

        // 1. Search by email (strictly only if email is non-empty)
        if ($email !== '') {
            $search = self::call('GET', '/contacts?email=' . urlencode($email));
            foreach ($search['contacts'] ?? [] as $c) {
                // Must match email AND must be a customer (never a vendor)
                if (
                    !empty($c['email']) &&
                    strtolower(trim((string)$c['email'])) === strtolower($email) &&
                    ($c['contact_type'] ?? 'customer') === 'customer'
                ) {
                    $contactId = (string) $c['contact_id'];
                    if (($c['status'] ?? '') === 'inactive') {
                        try {
                            self::call('POST', '/contacts/' . $contactId . '/active');
                        } catch (Throwable $e) {}
                    }
                    $existingName = trim($c['contact_name'] ?? '');
                    $newName = trim($name ?: $email);
                    if ($newName && $existingName !== $newName) {
                        try {
                            self::call('PUT', '/contacts/' . $contactId, ['contact_name' => $newName, 'email' => $email]);
                        } catch (Throwable $e) {
                            Logger::warn('[ZohoBooks] Could not update contact name: ' . $e->getMessage());
                        }
                    }
                    return $contactId;
                }
            }
        }

        // 2. Search by name (only if name is non-empty)
        if ($name !== '') {
            $nameSearch = self::call('GET', '/contacts?contact_name=' . urlencode($name));
            foreach ($nameSearch['contacts'] ?? [] as $c) {
                if (
                    strtolower(trim((string)($c['contact_name'] ?? ''))) === strtolower($name) &&
                    ($c['contact_type'] ?? 'customer') === 'customer'
                ) {
                    $contactId = (string) $c['contact_id'];
                    if (($c['status'] ?? '') === 'inactive') {
                        try {
                            self::call('POST', '/contacts/' . $contactId . '/active');
                        } catch (Throwable $e) {}
                    }
                    return $contactId;
                }
            }
        }

        // 3. Create new customer contact
        $contact = [
            'contact_name'    => $name ?: ($email ?: 'WebMyDrive Customer'),
            'company_name'    => $companyName ?: '',
            'email'           => $email,
            'phone'           => $phone,
            'contact_type'    => 'customer',
            'billing_address' => [
                'address' => $billingAddress['address'] ?? '',
                'city'    => $billingAddress['city']    ?? '',
                'state'   => $billingAddress['state']   ?? '',
                'zip'     => $billingAddress['zipCode'] ?? '',
                'country' => $billingAddress['country'] ?? 'India',
            ],
        ];

        if ($gstNumber) {
            $contact['gst_no']        = $gstNumber;
            $contact['gst_treatment'] = 'business_gst';
        }

        try {
            $result = self::call('POST', '/contacts', $contact);
            return (string) ($result['contact']['contact_id'] ?? '');
        } catch (RuntimeException $e) {
            if (str_contains($e->getMessage(), 'already exists')) {
                $fallback = self::call('GET', '/contacts?contact_name=' . urlencode($name ?: $email));
                foreach ($fallback['contacts'] ?? [] as $c) {
                    if (($c['contact_type'] ?? 'customer') === 'customer') {
                        return (string) $c['contact_id'];
                    }
                }
            }
            throw $e;
        }
    }

    // ── Public: create draft invoice + return PDF (base64) ───────────────────

    public static function createDraftInvoice(array $data): array
    {
        $payload = self::buildPayload($data);

        Logger::info('[ZohoBooks] Creating draft invoice payload=' . json_encode($payload));

        try {
            $created = self::call('POST', '/invoices', $payload);
        } catch (RuntimeException $e) {
            if (!str_contains($e->getMessage(), 'already exists')) {
                throw $e;
            }

            // Autonumber counter can lag behind real INV-26-27 sequence. Allocate next free INV.
            Logger::warn('[ZohoBooks] Invoice series collision: ' . $e->getMessage() . '. Retrying with next free INV number...');
            $created = null;
            $lastErr = $e;
            for ($attempt = 0; $attempt < 12; $attempt++) {
                try {
                    $nextNum = self::allocateNextInvNumber();
                    $retry = $payload;
                    unset($retry['autonumbergenerationgroup_id']);
                    $retry['ignore_auto_number_generation'] = true;
                    $retry['invoice_number'] = $nextNum;
                    $created = self::call('POST', '/invoices', $retry);
                    break;
                } catch (RuntimeException $retryErr) {
                    $lastErr = $retryErr;
                    if (!str_contains($retryErr->getMessage(), 'already exists')) {
                        throw $retryErr;
                    }
                }
            }
            if ($created === null) {
                throw $lastErr;
            }
        }

        $invoiceId = $created['invoice']['invoice_id'] ?? '';

        if (!$invoiceId) {
            throw new RuntimeException('Zoho Books: draft invoice created but no invoice_id returned');
        }

        $pdfBytes  = self::callPdf($invoiceId);
        $pdfBase64 = base64_encode($pdfBytes);

        Logger::info("[ZohoBooks] Draft invoice {$invoiceId} created, PDF fetched");

        return [
            'invoice_id'     => $invoiceId,
            'invoice_number' => $created['invoice']['invoice_number'] ?? '',
            'pdf_base64'     => $pdfBase64,
        ];
    }

    /**
     * Next free INV-26-27-* number (Default Books series). Starts after the highest existing INV.
     */
    private static function allocateNextInvNumber(): string
    {
        $prefix = defined('ZOHO_CREATOR_INVOICE_NO_PREFIX')
            ? (string) ZOHO_CREATOR_INVOICE_NO_PREFIX
            : 'INV-26-27-';

        $max = 301; // known latest in Books at cutover; scan recent pages to be safe
        try {
            for ($page = 1; $page <= 3; $page++) {
                $resp = self::call(
                    'GET',
                    '/invoices?invoice_number_contains=' . rawurlencode(rtrim($prefix, '-'))
                    . '&per_page=200&page=' . $page
                    . '&sort_column=created_time&sort_order=D'
                );
                foreach ($resp['invoices'] ?? [] as $inv) {
                    $num = (string) ($inv['invoice_number'] ?? '');
                    if (preg_match('/^' . preg_quote($prefix, '/') . '(\d+)$/', $num, $m)) {
                        $max = max($max, (int) $m[1]);
                    }
                }
                if (empty(($resp['page_context']['has_more_page'] ?? false))) {
                    break;
                }
            }
        } catch (Throwable $e) {
            Logger::warn('[ZohoBooks] Could not scan INV series for next number: ' . $e->getMessage());
        }

        return $prefix . str_pad((string) ($max + 1), 6, '0', STR_PAD_LEFT);
    }

    // ── Public: send a draft invoice via email ────────────────────────────────

    public static function sendDraftInvoice(string $invoiceId, string $customerEmail, string $customerName, string $planName): void
    {
        self::call('POST', "/invoices/{$invoiceId}/email", [
            'send_from_org_email_id' => true,
            'to_mail_ids'            => [$customerEmail],
            'subject'                => "Your WebMyDrive Invoice — {$planName}",
            'body'                   => "Dear {$customerName},\n\nPlease find your invoice for {$planName} attached.\n\nThank you for choosing WebMyDrive!\n\nTeam WebMyDrive",
        ]);

        Logger::info("[ZohoBooks] Invoice {$invoiceId} sent to {$customerEmail}");
    }

    // ── Public: void (cancel) a draft invoice ────────────────────────────────

    public static function voidInvoice(string $invoiceId): void
    {
        try {
            self::call('POST', "/invoices/{$invoiceId}/status/void");
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Could not void invoice {$invoiceId}: " . $e->getMessage());
        }
        try {
            self::call('DELETE', "/invoices/{$invoiceId}");
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Could not delete invoice {$invoiceId}: " . $e->getMessage());
        }
    }

    // ── Public: create draft + send in one step (payment webhook flow) ────────

    public static function createAndSendInvoice(array $data): array
    {
        $draft = self::createDraftInvoice($data);

        self::sendDraftInvoice(
            $draft['invoice_id'],
            $data['customerEmail'],
            $data['customerName'],
            $data['planName']
        );

        Logger::info("[ZohoBooks] Invoice {$draft['invoice_id']} created and sent to {$data['customerEmail']}");

        return [
            'invoice_id'     => $draft['invoice_id'],
            'invoice_number' => $draft['invoice_number'],
        ];
    }

    // ── Public: find invoice by portal order reference (WMD-0036) ───────────────

    public static function findInvoiceByReference(string $referenceNumber): ?array
    {
        $referenceNumber = trim($referenceNumber);
        if ($referenceNumber === '') {
            return null;
        }

        try {
            $search = self::call('GET', '/invoices?reference_number=' . urlencode($referenceNumber));
            $inv    = $search['invoices'][0] ?? null;
            if (!empty($inv['invoice_id'])) {
                return $inv;
            }
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Invoice lookup by reference {$referenceNumber} failed: " . $e->getMessage());
        }

        return null;
    }

    public static function findInvoiceByNumber(string $invoiceNumber): ?array
    {
        $invoiceNumber = trim($invoiceNumber);
        if ($invoiceNumber === '') {
            return null;
        }

        try {
            $search = self::call('GET', '/invoices?invoice_number=' . urlencode($invoiceNumber));
            $inv    = $search['invoices'][0] ?? null;
            if (!empty($inv['invoice_id'])) {
                return $inv;
            }
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Invoice lookup by number {$invoiceNumber} failed: " . $e->getMessage());
        }

        return null;
    }

    // ── Public: retrieve PDF binary by Zoho invoice id or number ─────────────

    public static function getPdfByInvoiceId(string $invoiceId): ?string
    {
        $invoiceId = trim($invoiceId);
        if ($invoiceId === '') {
            return null;
        }

        try {
            $pdf = self::callPdf($invoiceId);
            return self::isValidPdf($pdf) ? $pdf : null;
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Failed to fetch PDF for invoice id {$invoiceId}: " . $e->getMessage());
            return null;
        }
    }

    public static function getPdfByInvoiceNumber(string $invoiceNumber): ?string
    {
        $invoiceNumber = trim($invoiceNumber);
        if ($invoiceNumber === '') {
            return null;
        }

        try {
            $search = self::call('GET', '/invoices?invoice_number=' . urlencode($invoiceNumber));
            $inv    = $search['invoices'][0] ?? null;
            if (!empty($inv['invoice_id'])) {
                return self::getPdfByInvoiceId((string) $inv['invoice_id']);
            }
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Failed to fetch PDF for invoice {$invoiceNumber}: " . $e->getMessage());
        }

        return null;
    }

    /**
     * @return array{invoice_id: string, invoice_number: string, pdf_base64: string}|null
     */
    public static function getInvoicePdfForOrder(int $orderId): ?array
    {
        $reference = 'WMD-' . str_pad((string) $orderId, 4, '0', STR_PAD_LEFT);
        $invoice   = self::findInvoiceByReference($reference);
        if (!$invoice || empty($invoice['invoice_id'])) {
            return null;
        }

        $pdf = self::getPdfByInvoiceId((string) $invoice['invoice_id']);
        if ($pdf === null) {
            return null;
        }

        return [
            'invoice_id'     => (string) $invoice['invoice_id'],
            'invoice_number' => (string) ($invoice['invoice_number'] ?? ''),
            'pdf_base64'     => base64_encode($pdf),
        ];
    }

    private static function isValidPdf(string $bytes): bool
    {
        return str_starts_with($bytes, '%PDF');
    }
}
