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

require_once dirname(__DIR__) . '/helpers/ZohoFlowHelper.php';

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
        $dueDate     = !empty($data['dueDate'])
            ? date('Y-m-d', strtotime((string) $data['dueDate']))
            : date('Y-m-d', strtotime($invoiceDate . ' +7 days'));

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

        $netBase = round((float) ($data['baseAmount'] ?? 0) / 1.18, 2);
        $resolvedDisc = ZohoFlowHelper::resolveInvoiceDiscountFields(
            (string) ($data['planName'] ?? ''),
            $netBase > 0 ? $netBase : $planRate,
            $data['discountPercent'] ?? null,
            $discountAmount,
            $planRate,
            (string) ($data['billingPeriod'] ?? 'yearly')
        );
        $planRate       = $resolvedDisc['rate'];
        $discountPct    = $resolvedDisc['discountPercent'];
        $discountAmount = $resolvedDisc['discountAmount'];

        $rawPlanName     = (string) ($data['planName'] ?? '');
        $displayPlanName = ZohoFlowHelper::formatPlanNameWithStorage($rawPlanName, (int) ($data['storageGB'] ?? 0));

        $lineItem = [
            'name'        => $displayPlanName !== '' ? $displayPlanName : $rawPlanName,
            'description' => $description,
            'rate'        => $planRate,
            'quantity'    => 1,
        ];
        $matchedItemId = self::findItemId($rawPlanName);
        if ($matchedItemId !== '') {
            $lineItem['item_id'] = $matchedItemId;
        }

        $hasDiscount = ($discountAmount > 0 || $discountPct > 0);
        if ($hasDiscount) {
            if (
                $discountPct > 0
                && ($discountAmount <= 0 || abs(round($planRate * ($discountPct / 100), 2) - round($discountAmount, 2)) <= 0.05)
            ) {
                $lineItem['discount'] = rtrim(rtrim(number_format($discountPct, 2, '.', ''), '0'), '.') . '%';
            } else {
                $lineItem['discount'] = round($discountAmount, 2);
            }
        }

        $lineItems = [$lineItem];

        // Multi-line invoices (e.g. several pending years on one quotation): when `items` is supplied,
        // every item becomes its own Zoho line with its own rate / discount.
        if (!empty($data['items']) && is_array($data['items'])) {
            $lineItems = [];
            $hasDiscount = false;
            foreach ($data['items'] as $it) {
                $rate = (float) ($it['planRate'] ?? 0);
                $dAmt = (float) ($it['discountAmount'] ?? 0);
                $dPct = ZohoFlowHelper::normalizeDiscountPercent($it['discountPercent'] ?? null, $dAmt, $rate);
                $itRawPlan     = (string) ($it['planName'] ?? $data['planName']);
                $itDisplayPlan = ZohoFlowHelper::formatPlanNameWithStorage($itRawPlan, (int) ($it['storageGB'] ?? 0));
                $line = [
                    'name'        => $itDisplayPlan !== '' ? $itDisplayPlan : $itRawPlan,
                    'description' => (string) ($it['description'] ?? ''),
                    'rate'        => $rate,
                    'quantity'    => (float) ($it['quantity'] ?? 1) ?: 1,
                ];
                $iid = self::findItemId($itRawPlan);
                if ($iid !== '') {
                    $line['item_id'] = $iid;
                }
                if ($dAmt > 0 || $dPct > 0) {
                    $hasDiscount = true;
                    if ($dPct > 0 && ($dAmt <= 0 || abs(round($rate * ($dPct / 100), 2) - round($dAmt, 2)) <= 0.05)) {
                        $line['discount'] = rtrim(rtrim(number_format($dPct, 2, '.', ''), '0'), '.') . '%';
                    } else {
                        $line['discount'] = round($dAmt, 2);
                    }
                }
                $lineItems[] = $line;
            }
        }

        $customerEmail = trim((string)($data['customerEmail'] ?? ''));
        $customerName  = ZohoFlowHelper::formatCustomerName((string)($data['customerName'] ?? ''), $customerEmail);
        $companyName   = ZohoFlowHelper::normalizeCompanyName((string)($data['companyName'] ?? ''));
        $gstNumber     = ZohoFlowHelper::extractValidGstin((string)($data['gstNumber'] ?? ''));

        $contactId = trim((string)($data['booksCustomerId'] ?? ''));
        $billingAddrArr = is_array($data['billingAddress'] ?? null) ? $data['billingAddress'] : [];
        if (!empty($data['customBilling']) && $customerName !== '') {
            try {
                $byName = self::call('GET', '/contacts?contact_name=' . urlencode($customerName));
                $matchedContact = $byName['contacts'][0] ?? null;
                $matchedId = (string) ($matchedContact['contact_id'] ?? '');
                if ($matchedId !== '') {
                    $contactId = $matchedId;
                    if (($matchedContact['status'] ?? '') === 'inactive') {
                        try {
                            self::call('POST', "/contacts/{$contactId}/active");
                            Logger::info("[ZohoBooks] Activated inactive contact '{$customerName}' ({$contactId})");
                        } catch (Throwable $actErr) {
                            Logger::warn("[ZohoBooks] Failed to activate contact {$contactId}: " . $actErr->getMessage());
                        }
                    }
                    Logger::info("[ZohoBooks] Matched customBilling contact '{$customerName}' ({$contactId})");
                }
            } catch (Throwable $e) {
                Logger::warn("[ZohoBooks] customBilling contact lookup failed for '{$customerName}': " . $e->getMessage());
            }
        }
        if ($contactId === '') {
            $contactId = self::findOrCreateContact(
                $customerName,
                $customerEmail,
                (string)($data['customerPhone'] ?? ''),
                $companyName,
                $gstNumber,
                $billingAddrArr
            );
        }
        if ($contactId !== '' && $customerName !== '') {
            $contactPut = [
                'contact_name' => $customerName,
                'company_name' => $companyName !== '' ? $companyName : $customerName,
            ];
            if (!empty($data['customBilling']) && !empty($billingAddrArr['address'])) {
                $contactPut['billing_address'] = [
                    'address' => $billingAddrArr['address'] ?? '',
                    'city'    => $billingAddrArr['city']    ?? '',
                    'state'   => $billingAddrArr['state']   ?? '',
                    'zip'     => $billingAddrArr['zipCode'] ?? '',
                    'country' => $billingAddrArr['country'] ?? 'India',
                ];
            }
            try {
                self::call('PUT', "/contacts/{$contactId}", $contactPut);
            } catch (Throwable $e) {
                Logger::warn("[ZohoBooks] Could not update contact {$contactId} name: " . $e->getMessage());
                if (str_contains(strtolower($e->getMessage()), 'already exists')) {
                    try {
                        $existing = self::call('GET', '/contacts?contact_name=' . urlencode($customerName));
                        $matchedContact = $existing['contacts'][0] ?? null;
                        $matchedId = (string) ($matchedContact['contact_id'] ?? '');
                        if ($matchedId !== '') {
                            $contactId = $matchedId;
                            if (($matchedContact['status'] ?? '') === 'inactive') {
                                try {
                                    self::call('POST', "/contacts/{$contactId}/active");
                                    Logger::info("[ZohoBooks] Activated inactive contact '{$customerName}' ({$contactId})");
                                } catch (Throwable $actErr) {
                                    Logger::warn("[ZohoBooks] Failed to activate contact {$contactId}: " . $actErr->getMessage());
                                }
                            }
                            Logger::info("[ZohoBooks] Switched contact_id to existing '{$customerName}' ({$contactId})");
                        }
                    } catch (Throwable $lookupErr) {
                        Logger::warn("[ZohoBooks] Contact lookup for '{$customerName}' failed: " . $lookupErr->getMessage());
                    }
                }
            }
        }

        $wmdRef = 'WMD-' . str_pad((string)(int)($data['orderId'] ?? 0), 4, '0', STR_PAD_LEFT);
        $explicitInvoiceNo = trim((string)($data['invoiceNumber'] ?? ''));

        $notesParts = ['Thank you for subscribing to WebMyDrive.'];
        $refNote = trim(implode(' | ', array_filter([$explicitInvoiceNo, (string) ($data['referenceNumber'] ?? $wmdRef)])));
        if ($refNote !== '') {
            $notesParts[] = 'Ref: ' . $refNote;
        }
        $notePaymentId = trim((string) ($data['paymentId'] ?? $data['referenceNumber'] ?? ''));
        if ($notePaymentId !== '') {
            $notesParts[] = 'Payment ID: ' . $notePaymentId;
        }
        $notes = implode("\n", $notesParts);

        $payload = [
            'customer_id'      => $contactId,
            'invoice_date'     => $invoiceDate,
            'due_date'         => $dueDate,
            'reference_number' => $wmdRef,
            'purchaseorder_no' => $wmdRef,
            'notes'            => $notes,
            'line_items'       => $lineItems,
        ];

        if ($hasDiscount) {
            $payload['discount_type']          = 'item_level';
            $payload['is_discount_before_tax'] = true;
        }

        if (
            defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED
            && empty($data['allowAutoNumber'])
            && ($explicitInvoiceNo === '' || !str_starts_with($explicitInvoiceNo, 'INV-'))
        ) {
            throw new RuntimeException('Cannot create Zoho Books invoice without a valid Sales Entry INV-* invoice number.');
        }

        if ($explicitInvoiceNo !== '') {
            $payload['invoice_number']                = $explicitInvoiceNo;
            $payload['ignore_auto_number_generation'] = true;
        } else {
            // Use Zoho Books Default INV-YY-YY- series (not the WMD-YY-YY- group).
            $groupId = defined('ZOHO_BOOKS_AUTONUMBER_GROUP_ID')
                ? (string) ZOHO_BOOKS_AUTONUMBER_GROUP_ID
                : '2098623000003171023';

            if ($groupId !== '') {
                $payload['autonumbergenerationgroup_id'] = $groupId;
            }
        }

        return $payload;
    }

    /** @var array<string, string>|null */
    private static ?array $itemMap = null;

    /**
     * Resolve Zoho Books catalog item_id for a plan name (normalizing hyphens vs en-dashes).
     */
    private static function findItemId(string $planName): string
    {
        $target = ZohoFlowHelper::normalizeItemKey($planName);
        if ($target === '') {
            return '';
        }

        if (self::$itemMap === null) {
            self::$itemMap = [];
            try {
                $resp = self::call('GET', '/items?per_page=200');
                foreach ($resp['items'] ?? [] as $it) {
                    $id   = trim((string) ($it['item_id'] ?? ''));
                    $name = ZohoFlowHelper::normalizeItemKey((string) ($it['name'] ?? ''));
                    if ($id !== '' && $name !== '' && !isset(self::$itemMap[$name])) {
                        self::$itemMap[$name] = $id;
                    }
                }
            } catch (Throwable $e) {
                Logger::warn('[ZohoBooks] Could not load catalog items: ' . $e->getMessage());
            }
        }

        if (isset(self::$itemMap[$target])) {
            return self::$itemMap[$target];
        }
        $stripped = ZohoFlowHelper::normalizeItemKey(ZohoFlowHelper::stripStorageSuffix($planName));
        return $stripped !== '' ? (self::$itemMap[$stripped] ?? '') : '';
    }

    // ── Public: find or create customer contact (used prior to Creator Customers) ─

    public static function ensureContact(array $data): string
    {
        $email = trim((string)($data['customerEmail'] ?? ''));
        $name  = ZohoFlowHelper::formatCustomerName((string)($data['customerName'] ?? ''), $email);

        return self::findOrCreateContact(
            $name,
            $email,
            (string)($data['customerPhone'] ?? ''),
            ZohoFlowHelper::normalizeCompanyName((string)($data['companyName'] ?? '')),
            ZohoFlowHelper::extractValidGstin((string)($data['gstNumber'] ?? '')),
            is_array($data['billingAddress'] ?? null) ? $data['billingAddress'] : [],
            trim((string)($data['booksCustomerId'] ?? ''))
        );
    }

    /**
     * Read-only lookup of a customer's billing details in Zoho Books (never creates a contact).
     *
     * @param array<string,mixed> $lookup
     * @return array<string,string>|null
     */
    public static function findContactDetails(array $lookup): ?array
    {
        if (!defined('ZOHO_BOOKS_SYNC_ENABLED') || !ZOHO_BOOKS_SYNC_ENABLED) {
            return null;
        }
        $booksId = trim((string) ($lookup['booksCustomerId'] ?? ''));
        $gst     = ZohoFlowHelper::extractValidGstin((string) ($lookup['gstNumber'] ?? ''));
        $email   = trim((string) ($lookup['customerEmail'] ?? ''));
        $phone   = trim((string) ($lookup['customerPhone'] ?? ''));
        $name    = trim((string) ($lookup['customerName'] ?? ''));

        $contact = null;
        $pickCustomer = static function (array $list): ?array {
            foreach ($list as $c) {
                if (is_array($c) && !empty($c['contact_id']) && ($c['contact_type'] ?? 'customer') === 'customer') {
                    return $c;
                }
            }
            return null;
        };

        if ($booksId !== '') {
            try {
                $res = self::call('GET', '/contacts/' . urlencode($booksId));
                if (!empty($res['contact']['contact_id']) && ($res['contact']['contact_type'] ?? 'customer') === 'customer') {
                    $contact = $res['contact'];
                }
            } catch (Throwable $e) {}
        }
        if (!$contact && $gst !== '') {
            try {
                $res = self::call('GET', '/contacts?gst_no=' . urlencode($gst));
                $contact = $pickCustomer($res['contacts'] ?? []);
            } catch (Throwable $e) {}
        }
        if (!$contact && $email !== '') {
            try {
                $res = self::call('GET', '/contacts?email=' . urlencode($email));
                $contact = $pickCustomer($res['contacts'] ?? []);
            } catch (Throwable $e) {}
        }
        if (!$contact && $phone !== '') {
            try {
                $res = self::call('GET', '/contacts?phone=' . urlencode($phone));
                $contact = $pickCustomer($res['contacts'] ?? []);
            } catch (Throwable $e) {}
        }
        if (!$contact && $name !== '') {
            try {
                $res = self::call('GET', '/contacts?contact_name=' . urlencode($name));
                $contact = $pickCustomer($res['contacts'] ?? []);
            } catch (Throwable $e) {}
        }

        if (!$contact) {
            return null;
        }
        // GET /contacts?email=... list payloads sometimes omit billing_address; fetch full contact if needed
        if (empty($contact['billing_address']) && !empty($contact['contact_id'])) {
            try {
                $full = self::call('GET', '/contacts/' . urlencode((string) $contact['contact_id']));
                if (!empty($full['contact']['contact_id'])) {
                    $contact = $full['contact'];
                }
            } catch (Throwable $e) {}
        }

        $ba = is_array($contact['billing_address'] ?? null) ? $contact['billing_address'] : [];
        $addrParts = array_values(array_filter([
            trim((string) ($ba['address'] ?? '')),
            trim((string) ($ba['street2'] ?? '')),
            trim((string) ($ba['city'] ?? '')),
            trim((string) ($ba['state'] ?? '')),
            trim((string) ($ba['zip'] ?? '')),
            trim((string) ($ba['country'] ?? '')),
        ], static fn($v) => $v !== ''));

        return [
            'name'      => trim((string) (($contact['company_name'] ?? '') ?: ($contact['contact_name'] ?? ''))),
            'address'   => implode(', ', $addrParts),
            'gstNumber' => trim((string) ($contact['gst_no'] ?? '')),
            'email'     => trim((string) ($contact['email'] ?? '')),
            'phone'     => trim((string) ($contact['phone'] ?? '')),
        ];
    }

    /**
     * Partial search for Zoho Books customer contacts (used by admin "Link Zoho Customer" picker).
     *
     * @return array<int,array<string,string>>
     */
    public static function searchContacts(string $query): array
    {
        if (!defined('ZOHO_BOOKS_SYNC_ENABLED') || !ZOHO_BOOKS_SYNC_ENABLED) {
            return [];
        }
        $q = trim($query);
        if ($q === '') {
            return [];
        }
        try {
            $res = self::call('GET', '/contacts?search_text=' . urlencode($q));
            $out = [];
            foreach ($res['contacts'] ?? [] as $c) {
                if (!is_array($c) || empty($c['contact_id'])) {
                    continue;
                }
                if (($c['contact_type'] ?? 'customer') !== 'customer') {
                    continue;
                }
                $out[] = [
                    'contact_id'   => (string) $c['contact_id'],
                    'contact_name' => trim((string) ($c['contact_name'] ?? '')),
                    'company_name' => trim((string) ($c['company_name'] ?? '')),
                    'email'        => trim((string) ($c['email'] ?? '')),
                    'phone'        => trim((string) ($c['phone'] ?? '')),
                    'gst_no'       => trim((string) ($c['gst_no'] ?? '')),
                    'status'       => trim((string) ($c['status'] ?? '')),
                ];
                if (count($out) >= 20) {
                    break;
                }
            }
            return $out;
        } catch (Throwable $e) {
            Logger::warn('[ZohoBooks::searchContacts] failed: ' . $e->getMessage());
            return [];
        }
    }

    // ── Find or create a contact ──────────────────────────────────────────────

    private static function findOrCreateContact(
        string $name,
        string $email,
        string $phone,
        string $companyName,
        string $gstNumber,
        array  $billingAddress,
        string $booksCustomerId = ''
    ): string {
        $email           = trim($email);
        $phone           = trim($phone);
        $booksCustomerId = trim($booksCustomerId);
        $name            = ZohoFlowHelper::formatCustomerName($name, $email);
        $companyName     = ZohoFlowHelper::normalizeCompanyName($companyName);
        $gstNumber       = ZohoFlowHelper::extractValidGstin($gstNumber);

        $syncExistingContact = static function (array $c) use ($name, $email, $phone, $companyName, $gstNumber, $billingAddress): string {
            $contactId = (string) $c['contact_id'];
            if (($c['status'] ?? '') === 'inactive') {
                try {
                    self::call('POST', '/contacts/' . $contactId . '/active');
                } catch (Throwable $e) {}
            }
            $updates      = [];
            $existingName = trim((string)($c['contact_name'] ?? ''));
            if ($name !== '' && $existingName === '') {
                $updates['contact_name'] = $name;
            }
            if ($email !== '' && trim((string)($c['email'] ?? '')) === '') {
                $updates['email'] = $email;
            }
            if ($phone !== '' && trim((string)($c['phone'] ?? '')) === '') {
                $updates['phone'] = $phone;
            }
            if ($companyName !== '' && trim((string)($c['company_name'] ?? '')) === '') {
                $updates['company_name'] = $companyName;
            }
            if ($gstNumber !== '' && trim((string)($c['gst_no'] ?? '')) === '') {
                $updates['gst_no']        = $gstNumber;
                $updates['gst_treatment'] = 'business_gst';
            }
            if (!empty($billingAddress['address']) && trim((string)($c['billing_address']['address'] ?? '')) === '') {
                $updates['billing_address'] = [
                    'address' => $billingAddress['address'] ?? '',
                    'city'    => $billingAddress['city']    ?? '',
                    'state'   => $billingAddress['state']   ?? '',
                    'zip'     => $billingAddress['zipCode'] ?? '',
                    'country' => $billingAddress['country'] ?? 'India',
                ];
            }
            if ($updates !== []) {
                try {
                    self::call('PUT', '/contacts/' . $contactId, $updates);
                } catch (Throwable $e) {
                    Logger::warn('[ZohoBooks] Could not update contact details: ' . $e->getMessage());
                }
            }
            return $contactId;
        };

        // 0. Reuse persisted Zoho Books contact_id if provided
        if ($booksCustomerId !== '') {
            try {
                $byId = self::call('GET', '/contacts/' . urlencode($booksCustomerId));
                $c = $byId['contact'] ?? null;
                if (is_array($c) && !empty($c['contact_id']) && ($c['contact_type'] ?? 'customer') === 'customer') {
                    return $syncExistingContact($c);
                }
            } catch (Throwable $e) {
                Logger::warn('[ZohoBooks] Persisted booksCustomerId lookup failed (' . $booksCustomerId . '): ' . $e->getMessage());
            }
        }

        // 1. Search by GSTIN if provided (prevents duplicate contacts when email/name differs)
        if ($gstNumber !== '') {
            try {
                $gstSearch = self::call('GET', '/contacts?gst_no=' . urlencode($gstNumber));
                foreach ($gstSearch['contacts'] ?? [] as $c) {
                    if (
                        strtoupper(trim((string)($c['gst_no'] ?? ''))) === $gstNumber
                        && ($c['contact_type'] ?? 'customer') === 'customer'
                    ) {
                        return $syncExistingContact($c);
                    }
                }
            } catch (Throwable $e) {}
        }

        // 2. Search by email (strictly only if email is non-empty)
        if ($email !== '') {
            $search = self::call('GET', '/contacts?email=' . urlencode($email));
            foreach ($search['contacts'] ?? [] as $c) {
                // Must match email AND must be a customer (never a vendor)
                if (
                    !empty($c['email']) &&
                    strtolower(trim((string)$c['email'])) === strtolower($email) &&
                    ($c['contact_type'] ?? 'customer') === 'customer'
                ) {
                    return $syncExistingContact($c);
                }
            }
        }

        // 3. Search by phone (only if phone is non-empty)
        if ($phone !== '') {
            try {
                $phoneSearch  = self::call('GET', '/contacts?phone=' . urlencode($phone));
                $targetDigits = preg_replace('/\D+/', '', $phone) ?? '';
                $targetLast10 = strlen($targetDigits) >= 10 ? substr($targetDigits, -10) : $targetDigits;
                foreach ($phoneSearch['contacts'] ?? [] as $c) {
                    if (($c['contact_type'] ?? 'customer') !== 'customer') {
                        continue;
                    }
                    $cPhone  = trim((string)($c['phone'] ?? ($c['mobile'] ?? '')));
                    $cDigits = preg_replace('/\D+/', '', $cPhone) ?? '';
                    $cLast10 = strlen($cDigits) >= 10 ? substr($cDigits, -10) : $cDigits;
                    if ($cPhone !== '' && ($cPhone === $phone || ($targetLast10 !== '' && $cLast10 === $targetLast10))) {
                        return $syncExistingContact($c);
                    }
                }
            } catch (Throwable $e) {
                Logger::warn('[ZohoBooks] Phone contact lookup failed: ' . $e->getMessage());
            }
        }

        // 4. Search by name (only if name is non-empty)
        if ($name !== '') {
            $nameSearch = self::call('GET', '/contacts?contact_name=' . urlencode($name));
            foreach ($nameSearch['contacts'] ?? [] as $c) {
                if (
                    strtolower(trim((string)($c['contact_name'] ?? ''))) === strtolower($name) &&
                    ($c['contact_type'] ?? 'customer') === 'customer'
                ) {
                    return $syncExistingContact($c);
                }
            }
        }

        // 3. Create new customer contact
        $contact = [
            'contact_name'    => $name,
            'company_name'    => $companyName,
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

        if ($gstNumber !== '') {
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

        $createPath = !empty($payload['ignore_auto_number_generation'])
            ? '/invoices?ignore_auto_number_generation=true'
            : '/invoices';

        Logger::info('[ZohoBooks] Creating draft invoice payload=' . json_encode($payload));

        try {
            $created = self::call('POST', $createPath, $payload);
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
                    $created = self::call('POST', '/invoices?ignore_auto_number_generation=true', $retry);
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

        $zohoTotal     = round((float) ($created['invoice']['total'] ?? 0), 2);
        $expectedTotal = round((float) ($data['baseAmount'] ?? 0), 2);
        if ($expectedTotal > 0 && $zohoTotal > 0) {
            $diff = round($expectedTotal - $zohoTotal, 2);
            if (abs($diff) >= 0.01) {
                if (abs($diff) <= 50.0) {
                    try {
                        $updated = self::call('PUT', "/invoices/{$invoiceId}", [
                            'adjustment'             => $diff,
                            'adjustment_description' => 'Rounding Adjustment',
                        ]);
                        $zohoTotal = round((float) ($updated['invoice']['total'] ?? $expectedTotal), 2);
                        Logger::info("[ZohoBooks] Adjusted draft invoice {$invoiceId} by {$diff} to match paid total {$expectedTotal} (zohoTotal={$zohoTotal})");
                    } catch (Throwable $adjErr) {
                        Logger::warn("[ZohoBooks] Failed adjusting invoice {$invoiceId} by {$diff}: " . $adjErr->getMessage());
                    }
                } else {
                    Logger::warn("[ZohoBooks] Invoice {$invoiceId} total {$zohoTotal} differs from paid {$expectedTotal} by {$diff} (> ₹50); skipping auto-adjustment.");
                }
            }
        }

        $pdfBytes  = self::callPdf($invoiceId);
        $pdfBase64 = base64_encode($pdfBytes);

        Logger::info("[ZohoBooks] Draft invoice {$invoiceId} created, PDF fetched");

        return [
            'invoice_id'     => $invoiceId,
            'invoice_number' => $created['invoice']['invoice_number'] ?? '',
            'customer_id'    => (string) ($created['invoice']['customer_id'] ?? ''),
            'total'          => $zohoTotal,
            'pdf_base64'     => $pdfBase64,
        ];
    }

    /**
     * Next free INV-26-27-* number (Default Books series).
     * Scans Zoho Books, Zoho Creator Sales_Entries, and local DB tables to stay unified.
     */
    public static function allocateNextInvNumber(): string
    {
        $prefix = defined('ZOHO_CREATOR_INVOICE_NO_PREFIX')
            ? (string) ZOHO_CREATOR_INVOICE_NO_PREFIX
            : 'INV-26-27-';

        $max   = 301; // known latest in Books at cutover; scan Books + Creator + local DB
        $regex = '/^' . preg_quote($prefix, '/') . '(\d+)$/';

        if (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED) {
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
                        if (preg_match($regex, $num, $m)) {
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
        }

        if (class_exists('ZohoCreatorService') && ZohoCreatorService::isConfigured()) {
            $max = max($max, ZohoCreatorService::getMaxInvoiceSequence($prefix));
        }

        try {
            $like = $prefix . '%';
            foreach (Database::query('SELECT invoiceNumber AS num FROM `invoices` WHERE invoiceNumber LIKE :p', [':p' => $like]) as $r) {
                if (preg_match($regex, (string) ($r['num'] ?? ''), $m)) {
                    $max = max($max, (int) $m[1]);
                }
            }
            foreach (Database::query('SELECT entryNumber AS num FROM `SalesEntry` WHERE entryNumber LIKE :p', [':p' => $like]) as $r) {
                if (preg_match($regex, (string) ($r['num'] ?? ''), $m)) {
                    $max = max($max, (int) $m[1]);
                }
            }
        } catch (Throwable $e) {
            Logger::warn('[ZohoBooks] Local INV scan fallback: ' . $e->getMessage());
        }

        return $prefix . str_pad((string) ($max + 1), 6, '0', STR_PAD_LEFT);
    }

    // ── Public: mark invoice as sent without emailing customer ────────────────

    public static function markInvoiceSent(string $invoiceId): void
    {
        try {
            self::call('POST', "/invoices/{$invoiceId}/status/sent");
            Logger::info("[ZohoBooks] Invoice {$invoiceId} marked as sent (email disabled)");
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Could not mark invoice {$invoiceId} as sent: " . $e->getMessage());
        }
    }

    // ── Public: send a draft invoice via email (disabled unless ZOHO_BOOKS_EMAIL_ENABLED=true) ──

    public static function sendDraftInvoice(string $invoiceId, string $customerEmail, string $customerName, string $planName): void
    {
        if (!defined('ZOHO_BOOKS_EMAIL_ENABLED') || !ZOHO_BOOKS_EMAIL_ENABLED) {
            self::markInvoiceSent($invoiceId);
            Logger::info("[ZohoBooks] Invoice email disabled — skipped emailing {$customerEmail} for invoice {$invoiceId}");
            return;
        }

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

    /** @var array<string, string> */
    private static array $accountIdCache = [];

    // ── Private: look up Chart of Accounts ID by name (e.g. "Zoho Payments Clearing") ──

    private static function findAccountIdByName(string $accountName, bool $exactOnly = false): string
    {
        $key = strtolower(trim($accountName));
        if ($key === '') {
            return '';
        }
        $cacheKey = $key . ($exactOnly ? ':exact' : '');
        if (isset(self::$accountIdCache[$cacheKey])) {
            return self::$accountIdCache[$cacheKey];
        }

        if ($key === 'zoho payments clearing' && defined('ZOHO_BOOKS_DEPOSIT_ACCOUNT_ID') && ZOHO_BOOKS_DEPOSIT_ACCOUNT_ID !== '') {
            self::$accountIdCache[$cacheKey] = (string) ZOHO_BOOKS_DEPOSIT_ACCOUNT_ID;
            return self::$accountIdCache[$cacheKey];
        }

        try {
            $res = self::call('GET', '/chartofaccounts?filter_by=AccountType.All');
            $accounts = $res['chartofaccounts'] ?? [];
            foreach ($accounts as $acc) {
                $name = strtolower(trim((string) ($acc['account_name'] ?? '')));
                if ($name === $key && !empty($acc['account_id'])) {
                    self::$accountIdCache[$cacheKey] = (string) $acc['account_id'];
                    return self::$accountIdCache[$cacheKey];
                }
            }
            if (!$exactOnly) {
                foreach ($accounts as $acc) {
                    $name = strtolower(trim((string) ($acc['account_name'] ?? '')));
                    if ($name !== '' && str_contains($name, $key) && !empty($acc['account_id'])) {
                        self::$accountIdCache[$cacheKey] = (string) $acc['account_id'];
                        return self::$accountIdCache[$cacheKey];
                    }
                }
            }
            Logger::warn("[ZohoBooks] Chart of accounts entry '{$accountName}' not found.");
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Failed to look up account '{$accountName}': " . $e->getMessage());
        }

        self::$accountIdCache[$cacheKey] = '';
        return '';
    }

    // ── Private: build payment reference_number combining Invoice No + User/Automation Ref ID ──

    private static function buildPaymentReference(array $data, string $invoiceNumber): string
    {
        $parts = [];
        $invNo = trim($invoiceNumber);
        $userRef = trim((string) ($data['referenceNumber'] ?? ''));
        $payId = trim((string) ($data['paymentId'] ?? ''));

        if ($invNo !== '') {
            $parts[] = $invNo;
        }
        if ($userRef !== '' && !in_array($userRef, $parts, true)) {
            $parts[] = $userRef;
        }
        $combined = implode(' | ', $parts);
        if ($payId !== '' && !in_array($payId, $parts, true)) {
            $withPay = $combined !== '' ? ($combined . ' | ' . $payId) : $payId;
            if (strlen($withPay) <= 49) {
                $combined = $withPay;
            }
        }

        return substr($combined, 0, 49);
    }

    // ── Public: record full customer payment so Zoho Books marks invoice PAID ──

    public static function recordInvoicePayment(
        string $invoiceId,
        string $customerId,
        float $amount,
        string $referenceNumber = '',
        string $paymentDate = '',
        string $notes = ''
    ): ?array {
        if ($invoiceId === '' || $customerId === '' || $amount <= 0) {
            return null;
        }
        $date = $paymentDate !== '' ? date('Y-m-d', strtotime($paymentDate)) : date('Y-m-d');
        $rounded = round($amount, 2);
        $body = [
            'customer_id'  => $customerId,
            'payment_mode' => 'Zoho Payments',
            'amount'       => $rounded,
            'date'         => $date,
            'invoices'     => [
                [
                    'invoice_id'     => $invoiceId,
                    'amount_applied' => $rounded,
                ],
            ],
        ];
        $depositAccountId = self::findAccountIdByName('Zoho Payments Clearing');
        if ($depositAccountId !== '') {
            $body['account_id'] = $depositAccountId;
        }
        if ($referenceNumber !== '') {
            $body['reference_number'] = substr($referenceNumber, 0, 49);
        }
        if ($notes !== '') {
            $body['description'] = $notes;
        }

        try {
            $res = self::call('POST', '/customerpayments', $body);
            $paymentId = $res['payment']['payment_id'] ?? '';
            Logger::info("[ZohoBooks] Recorded payment {$paymentId} (amount={$rounded}) on invoice {$invoiceId}");
            return $res;
        } catch (Throwable $e) {
            Logger::warn("[ZohoBooks] Could not record payment on invoice {$invoiceId}: " . $e->getMessage());
            return null;
        }
    }

    // ── Public: create invoice in Zoho Books (email only if ZOHO_BOOKS_EMAIL_ENABLED=true) ──

    public static function createAndSendInvoice(array $data): array
    {
        $draft = self::createDraftInvoice($data);

        if (defined('ZOHO_BOOKS_EMAIL_ENABLED') && ZOHO_BOOKS_EMAIL_ENABLED) {
            self::sendDraftInvoice(
                $draft['invoice_id'],
                $data['customerEmail'],
                $data['customerName'],
                $data['planName']
            );
            Logger::info("[ZohoBooks] Invoice {$draft['invoice_id']} created and emailed to {$data['customerEmail']}");
        } else {
            self::markInvoiceSent($draft['invoice_id']);
            Logger::info("[ZohoBooks] Invoice {$draft['invoice_id']} created and marked sent without email");
        }

        if (!empty($data['markPaid']) && !empty($draft['invoice_id']) && !empty($draft['customer_id']) && ($draft['total'] ?? 0) > 0) {
            $paymentRef = trim((string) ($data['paymentId'] ?? $data['referenceNumber'] ?? ''));
            $paymentNotes = self::buildPaymentReference($data, (string) ($draft['invoice_number'] ?? ''));
            self::recordInvoicePayment(
                $draft['invoice_id'],
                $draft['customer_id'],
                (float) $draft['total'],
                $paymentRef,
                '',
                $paymentNotes
            );
        }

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

    /**
     * Post a daily published Zoho Books manual journal for website receipts in Zoho Payments Clearing
     * (payment_mode = "Zoho Payments"):
     *   Dr Zoho Payments Sales - Unapplied
     *   Cr Zoho Payments Clearing
     *
     * @return array<string, mixed>
     */
    public static function postDailyWebsiteSalesJournal(string $saleDate = ''): array
    {
        if (trim($saleDate) === '') {
            $saleDate = (new DateTimeImmutable('yesterday', new DateTimeZone('Asia/Kolkata')))->format('Y-m-d');
        } else {
            $ts = strtotime($saleDate);
            if ($ts === false) {
                Logger::error("[ZohoJournal] Invalid sale date '{$saleDate}'");
                return ['status' => 'error', 'reason' => 'invalid_date'];
            }
            $saleDate = date('Y-m-d', $ts);
        }

        $referenceNumber = 'Website sales ' . date('d-m-Y', strtotime($saleDate));

        $unappliedAccountId = self::findAccountIdByName('Zoho Payments Sales - Unapplied', true);
        $clearingAccountId  = self::findAccountIdByName('Zoho Payments Clearing', true);
        if ($unappliedAccountId === '' || $clearingAccountId === '') {
            $missing = [];
            if ($unappliedAccountId === '') {
                $missing[] = 'Zoho Payments Sales - Unapplied';
            }
            if ($clearingAccountId === '') {
                $missing[] = 'Zoho Payments Clearing';
            }
            $msg = 'Missing required Zoho Books Chart of Accounts: ' . implode(', ', $missing);
            Logger::error("[ZohoJournal] {$msg} — aborting journal for {$saleDate}");
            return ['status' => 'error', 'reason' => 'missing_accounts', 'message' => $msg];
        }

        try {
            $existing = self::call('GET', '/journals?reference_number=' . urlencode($referenceNumber));
            foreach (($existing['journals'] ?? []) as $j) {
                $jRef = trim((string) ($j['reference_number'] ?? ''));
                $jStatus = strtolower(trim((string) ($j['status'] ?? '')));
                if (strcasecmp($jRef, $referenceNumber) === 0 && $jStatus !== 'void') {
                    $jid = (string) ($j['journal_id'] ?? '');
                    Logger::info("[ZohoJournal] Journal '{$referenceNumber}' already exists (journal_id={$jid}); skipping.");
                    return ['status' => 'skipped', 'reason' => 'already_exists', 'journal_id' => $jid, 'reference' => $referenceNumber];
                }
            }
        } catch (Throwable $e) {
            Logger::warn("[ZohoJournal] Failed checking existing journals for '{$referenceNumber}': " . $e->getMessage());
        }

        $totalAmount = 0.0;
        $noteLines   = [];
        $page        = 1;
        do {
            $res = self::call('GET', '/customerpayments?date=' . urlencode($saleDate) . '&per_page=200&page=' . $page);
            $payments = $res['customerpayments'] ?? [];
            foreach ($payments as $p) {
                $mode = trim((string) ($p['payment_mode'] ?? ''));
                if (strcasecmp($mode, 'Zoho Payments') !== 0) {
                    continue;
                }
                $accId   = (string) ($p['account_id'] ?? '');
                $accName = trim((string) ($p['account_name'] ?? ''));
                if ($accId !== $clearingAccountId && strcasecmp($accName, 'Zoho Payments Clearing') !== 0) {
                    continue;
                }
                $amt = round((float) ($p['amount'] ?? 0), 2);
                if ($amt <= 0) {
                    continue;
                }
                $totalAmount += $amt;
                $zBooksPayId = (string) ($p['payment_id'] ?? '');
                $gatewayRef  = trim((string) ($p['reference_number'] ?? ''));
                $noteLines[] = "Payment ID: {$zBooksPayId}"
                    . ($gatewayRef !== '' ? " | Ref: {$gatewayRef}" : '')
                    . " | INR " . number_format($amt, 2, '.', '');
            }
            $hasMore = !empty($res['page_context']['has_more_page']);
            $page++;
        } while ($hasMore && $page <= 20);

        $totalAmount = round($totalAmount, 2);
        if ($totalAmount <= 0 || empty($noteLines)) {
            Logger::info("[ZohoJournal] No Zoho Payments Clearing receipts on {$saleDate}; skipping journal.");
            return ['status' => 'skipped', 'reason' => 'zero_total', 'date' => $saleDate, 'total' => 0.0];
        }

        $notes = "Daily website sales ({$saleDate})\n" . implode("\n", $noteLines);
        $payload = [
            'journal_date'     => $saleDate,
            'reference_number' => $referenceNumber,
            'status'           => 'published',
            'notes'            => substr($notes, 0, 5000),
            'line_items'       => [
                [
                    'account_id'      => $unappliedAccountId,
                    'debit_or_credit' => 'debit',
                    'amount'          => $totalAmount,
                    'description'     => $referenceNumber,
                ],
                [
                    'account_id'      => $clearingAccountId,
                    'debit_or_credit' => 'credit',
                    'amount'          => $totalAmount,
                    'description'     => $referenceNumber,
                ],
            ],
        ];

        $created = self::call('POST', '/journals', $payload);
        $journalId = (string) ($created['journal']['journal_id'] ?? '');
        Logger::info("[ZohoJournal] Posted published journal {$journalId} ('{$referenceNumber}') amount={$totalAmount} payments=" . count($noteLines));

        return [
            'status'     => 'created',
            'journal_id' => $journalId,
            'reference'  => $referenceNumber,
            'date'       => $saleDate,
            'total'      => $totalAmount,
            'count'      => count($noteLines),
        ];
    }
}
