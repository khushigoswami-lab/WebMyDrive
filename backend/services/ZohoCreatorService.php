<?php
/**
 * ZohoCreatorService
 *
 * Syncs paid WebMyDrive orders into TechnoDoc business-operations Creator app:
 *   Companies -> Customers -> Sales_Entries
 *
 * Requires refresh token scopes: ZohoCreator.form.CREATE (and optionally meta.form.READ).
 */

declare(strict_types=1);

class ZohoCreatorService
{
    private const TOKEN_URL = 'https://accounts.zoho.in/oauth/v2/token';
    private const CACHE_KEY = 'ZOHO_CREATOR_TOKEN_CACHE';

    private static ?string $accessToken = null;

    public static function isConfigured(): bool
    {
        return ZOHO_CREATOR_SYNC_ENABLED
            && ZOHO_CREATOR_ACCOUNT_OWNER !== ''
            && ZOHO_CREATOR_APP_LINK !== ''
            && ZOHO_CREATOR_FORM_LINK !== ''
            && ZOHO_CREATOR_REFRESH_TOKEN !== '';
    }

    /**
     * @param array{
     *   entry_number: string,
     *   order_id: string|int,
     *   customer_name?: string,
     *   customer_email?: string,
     *   plan_name?: string,
     *   amount?: float|int|string,
     *   payment_reference?: string,
     *   gst_number?: string,
     *   books_invoice_id?: string,
     *   creator_company_id?: string,
     *   creator_customer_id?: string,
     * } $payload
     * @return array{recordId: string, companyId: string, customerId: string, raw: array}
     */
    public static function createSalesEntryRecord(array $payload): array
    {
        if (!self::isConfigured()) {
            throw new RuntimeException('Zoho Creator sync is not fully configured.');
        }

        $email = trim((string) ($payload['customer_email'] ?? ''));
        if ($email === '') {
            throw new RuntimeException('Zoho Creator: customer email is required.');
        }

        $portalRef = trim((string) ($payload['entry_number'] ?? ''));
        $amount    = round((float) ($payload['amount'] ?? 0), 2);
        $name   = trim((string) ($payload['customer_name'] ?? ''));
        if ($name === '') {
            $name = strstr($email, '@', true) ?: $email;
        }

        $companyId  = trim((string) ($payload['creator_company_id'] ?? ''));
        $customerId = trim((string) ($payload['creator_customer_id'] ?? ''));

        if ($companyId === '') {
            $companyId = self::createFormRecord(ZOHO_CREATOR_COMPANIES_FORM, [
                'Company_Name' => $name,
                'Email'        => $email,
                'Is_Customer'  => true,
            ]);
        }

        if ($customerId === '') {
            $gstin = self::normalizeGstin((string) ($payload['gst_number'] ?? ''));
            $custData = [
                'Company'           => $companyId,
                'Registration_Type' => $gstin !== '' ? 'Regular' : 'Unregistered',
                'Is_Active'         => true,
            ];
            if ($gstin !== '') {
                $custData['GSTIN'] = $gstin;
            }
            $customerId = self::createFormRecord(ZOHO_CREATOR_CUSTOMERS_FORM, $custData);
        }

        $booksInvoice = trim((string) ($payload['books_invoice_id'] ?? ''));
        $orderId      = (string) ($payload['order_id'] ?? '');

        // Creator Invoice_No uses INV-26-27-* (same as other Sales_Entries). Never portal SE-WMD refs.
        $invoiceNo = trim((string) ($payload['invoice_number'] ?? ''));
        if ($invoiceNo === '') {
            $invoiceNo = self::nextCreatorInvoiceNumber();
        }

        $salesRecord = [
            'Invoice_Date'   => date('d-M-Y'),
            'Invoice_No'     => $invoiceNo,
            'Customer_GSTIN' => $customerId,
            'Company'        => $companyId,
            'Status'         => 'Confirmed',
            'Payment_Status' => 'Paid',
            'Grand_Total'    => (string) $amount,
            'Total_Amount'   => (string) $amount,
        ];

        if ($booksInvoice !== '') {
            $salesRecord['Zoho_Books_Invoice_ID'] = $booksInvoice;
        }

        if ($portalRef !== '') {
            $salesRecord['Client_PO_No'] = $portalRef;
        } elseif ($orderId !== '') {
            $salesRecord['Client_PO_No'] = 'ORDER-' . $orderId;
        }

        if (!empty($payload['payment_reference'])) {
            $salesRecord['Client_PO_No'] = (string) $payload['payment_reference'];
        }

        $response = self::createFormRecords(
            ZOHO_CREATOR_FORM_LINK,
            [$salesRecord],
            ['Invoice_No']
        );
        $recordId = self::extractRecordId($response);

        if ($recordId === '') {
            Logger::error('[ZohoCreator] Sales_Entries response missing ID: ' . json_encode($response));
            throw new RuntimeException('Zoho Creator: sales entry created but ID was not returned.');
        }

        $creatorInvoiceNo = self::extractFieldValue($response, 'Invoice_No') ?: $invoiceNo;

        return [
            'recordId'   => $recordId,
            'invoiceNo'  => $creatorInvoiceNo,
            'companyId'  => $companyId,
            'customerId' => $customerId,
            'raw'      => $response,
        ];
    }

    /**
     * @param array<string, scalar|null> $fields
     * @return array<string, mixed>
     */
    public static function updateSalesEntryRecord(string $recordId, array $fields): array
    {
        if (!self::isConfigured()) {
            throw new RuntimeException('Zoho Creator sync is not fully configured.');
        }

        $recordId = trim($recordId);
        if ($recordId === '') {
            throw new RuntimeException('Zoho Creator: record ID is required for update.');
        }

        $owner  = ZOHO_CREATOR_ACCOUNT_OWNER;
        $app    = ZOHO_CREATOR_APP_LINK;
        $report = ZOHO_CREATOR_SALES_REPORT;
        $path   = "/creator/v2.1/data/{$owner}/{$app}/report/{$report}/{$recordId}";
        $body   = [
            'data'          => $fields,
            'skip_workflow' => ['form_workflow'],
        ];

        $response = self::call('PATCH', $path, $body);
        self::assertCreateSuccess($response, ZOHO_CREATOR_FORM_LINK);

        return $response;
    }

    private static function nextCreatorInvoiceNumber(): string
    {
        $key = 'ZOHO_CREATOR_INV_COUNTER';
        $next = 1;

        try {
            $row = Database::queryOne(
                'SELECT `value` FROM AdminConfig WHERE `key` = :k',
                [':k' => $key]
            );
            $next = max(1, ((int) ($row['value'] ?? 0)) + 1);
            Database::execute(
                'INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES (:k, :v, NOW())
                 ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = VALUES(updatedAt)',
                [':k' => $key, ':v' => (string) $next]
            );
        } catch (Throwable $e) {
            Logger::warn('[ZohoCreator] Invoice counter fallback: ' . $e->getMessage());
            $next = (int) date('His');
        }

        return ZOHO_CREATOR_INVOICE_NO_PREFIX . str_pad((string) $next, 6, '0', STR_PAD_LEFT);
    }

    private static function normalizeGstin(string $gstin): string
    {
        $gstin = strtoupper(preg_replace('/\s+/', '', $gstin) ?? '');
        if (strlen($gstin) === 15) {
            return $gstin;
        }

        return '';
    }

    /** @param array<string, mixed> $record */
    private static function createFormRecord(string $form, array $record): string
    {
        $response = self::createFormRecords($form, [$record]);
        $recordId = self::extractRecordId($response);
        if ($recordId === '') {
            throw new RuntimeException("Zoho Creator: failed to create record in {$form}.");
        }

        return $recordId;
    }

    /** @param array<int, array<string, mixed>> $records */
    private static function createFormRecords(string $form, array $records, array $resultFields = []): array
    {
        $owner = ZOHO_CREATOR_ACCOUNT_OWNER;
        $app   = ZOHO_CREATOR_APP_LINK;
        $path  = "/creator/v2.1/data/{$owner}/{$app}/form/{$form}";
        $body  = ['data' => $records];
        if ($resultFields !== []) {
            $body['result'] = [
                'fields'  => $resultFields,
                'message' => true,
            ];
        }

        $response = self::call('POST', $path, $body);
        self::assertCreateSuccess($response, $form);

        return $response;
    }

    private static function extractFieldValue(array $response, string $field): string
    {
        if (!empty($response['data'][$field])) {
            return (string) $response['data'][$field];
        }

        foreach ($response['result'] ?? [] as $item) {
            if ((int) ($item['code'] ?? 0) === 3000 && !empty($item['data'][$field])) {
                return (string) $item['data'][$field];
            }
        }

        return '';
    }

    private static function assertCreateSuccess(array $response, string $form): void
    {
        $items = $response['result'] ?? [];
        if (!is_array($items) || $items === []) {
            return;
        }

        foreach ($items as $item) {
            $code = (int) ($item['code'] ?? 0);
            if ($code !== 3000) {
                $error = $item['error'] ?? ($item['message'] ?? 'Unknown Creator error');
                Logger::error("[ZohoCreator] {$form} create failed: " . json_encode($item));
                throw new RuntimeException('Zoho Creator: ' . (is_string($error) ? $error : json_encode($error)));
            }
        }
    }

    private static function extractRecordId(array $response): string
    {
        if (!empty($response['data']['ID'])) {
            return (string) $response['data']['ID'];
        }

        if (!empty($response['result']) && is_array($response['result'])) {
            foreach ($response['result'] as $item) {
                if ((int) ($item['code'] ?? 0) === 3000 && !empty($item['data']['ID'])) {
                    return (string) $item['data']['ID'];
                }
            }
        }

        return '';
    }

    private static function getCachedToken(): ?string
    {
        if (self::$accessToken !== null && self::$accessToken !== '') {
            return self::$accessToken;
        }

        try {
            $row = Database::queryOne(
                'SELECT `value` FROM AdminConfig WHERE `key` = :k',
                [':k' => self::CACHE_KEY]
            );
            if ($row && !empty($row['value'])) {
                $cache = json_decode((string) $row['value'], true);
                if (!empty($cache['access_token']) && !empty($cache['expires_at'])) {
                    if (time() < ((int) $cache['expires_at'] - 120)) {
                        self::$accessToken = (string) $cache['access_token'];
                        return self::$accessToken;
                    }
                }
            }
        } catch (Throwable $e) {
        }

        $file = sys_get_temp_dir() . '/zoho_creator_token_cache.json';
        if (file_exists($file)) {
            $content = @file_get_contents($file);
            if ($content) {
                $cache = json_decode($content, true);
                if (!empty($cache['access_token']) && !empty($cache['expires_at'])) {
                    if (time() < ((int) $cache['expires_at'] - 120)) {
                        self::$accessToken = (string) $cache['access_token'];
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
        $expiresAt         = time() + max(300, $expiresIn);
        $payload           = json_encode(['access_token' => $token, 'expires_at' => $expiresAt]);

        try {
            Database::execute(
                'INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES (:k, :val, NOW())
                 ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = VALUES(updatedAt)',
                [':k' => self::CACHE_KEY, ':val' => $payload]
            );
        } catch (Throwable $e) {
            Logger::warn('[ZohoCreator] Failed to save token cache in DB: ' . $e->getMessage());
        }

        @file_put_contents(sys_get_temp_dir() . '/zoho_creator_token_cache.json', $payload);
    }

    private static function invalidateToken(): void
    {
        self::$accessToken = null;
        try {
            Database::execute('DELETE FROM AdminConfig WHERE `key` = :k', [':k' => self::CACHE_KEY]);
        } catch (Throwable $e) {
        }

        $file = sys_get_temp_dir() . '/zoho_creator_token_cache.json';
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
            'client_id'     => ZOHO_CREATOR_CLIENT_ID,
            'client_secret' => ZOHO_CREATOR_CLIENT_SECRET,
            'refresh_token' => ZOHO_CREATOR_REFRESH_TOKEN,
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
            throw new RuntimeException("Zoho Creator OAuth connection failed: {$curlErr}");
        }

        $data = json_decode($resp, true) ?? [];
        if (!empty($data['access_token'])) {
            self::saveCachedToken($data['access_token'], (int) ($data['expires_in'] ?? 3600));
            return $data['access_token'];
        }

        $errDesc = $data['error_description'] ?? ($data['error'] ?? $resp);
        Logger::error("[ZohoCreator] OAuth refresh failed: {$resp}");
        throw new RuntimeException('Zoho Creator: failed to obtain access token: ' . $errDesc);
    }

    /** @param array<string, mixed> $body */
    private static function call(string $method, string $path, array $body = [], bool $retry = true): array
    {
        $token = self::getAccessToken();
        $url   = rtrim(ZOHO_CREATOR_API_BASE, '/') . $path;

        $headers = [
            'Authorization: Zoho-oauthtoken ' . $token,
        ];

        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_TIMEOUT        => 25,
            CURLOPT_SSL_VERIFYPEER => true,
        ];

        if ($method === 'POST') {
            $opts[CURLOPT_POST]       = true;
            $opts[CURLOPT_POSTFIELDS] = json_encode($body);
            $headers[]                = 'Content-Type: application/json';
            $opts[CURLOPT_HTTPHEADER] = $headers;
        } elseif ($method === 'PATCH' || $method === 'PUT') {
            $opts[CURLOPT_CUSTOMREQUEST] = $method;
            $opts[CURLOPT_POSTFIELDS]    = json_encode($body);
            $headers[]                   = 'Content-Type: application/json';
            $opts[CURLOPT_HTTPHEADER]    = $headers;
        }

        $ch = curl_init($url);
        curl_setopt_array($ch, $opts);
        $resp    = (string) curl_exec($ch);
        $http    = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($curlErr) {
            throw new RuntimeException("Zoho Creator API connection failed: {$curlErr}");
        }

        $data = json_decode($resp, true) ?? [];

        if ($http === 401 && $retry) {
            self::invalidateToken();
            return self::call($method, $path, $body, false);
        }

        if ($http >= 400) {
            $message = $data['message'] ?? ($data['error'] ?? $resp);
            Logger::error("[ZohoCreator] API {$method} {$path} failed (HTTP {$http}): {$resp}");
            throw new RuntimeException('Zoho Creator API error: ' . $message);
        }

        return $data;
    }
}
