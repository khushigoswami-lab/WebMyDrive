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

require_once dirname(__DIR__) . '/helpers/ZohoFlowHelper.php';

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
     *   company_name?: string,
     *   plan_name?: string,
     *   plan_rate?: float|int|string,
     *   discount_percent?: float|int|string,
     *   discount_amount?: float|int|string,
     *   amount?: float|int|string,
     *   payment_reference?: string,
     *   gst_number?: string,
     *   invoice_number?: string,
     *   books_invoice_id?: string,
     *   creator_company_id?: string,
     *   creator_customer_id?: string,
     * } $payload
     * @return array{recordId: string, invoiceNo: string, companyId: string, customerId: string, raw: array}
     */
    public static function createSalesEntryRecord(array $payload): array
    {
        if (!self::isConfigured()) {
            throw new RuntimeException('Zoho Creator sync is not fully configured.');
        }

        $email           = trim((string) ($payload['customer_email'] ?? ''));
        if ($email === '') {
            throw new RuntimeException('Zoho Creator: customer email is required.');
        }

        $portalRef       = trim((string) ($payload['entry_number'] ?? ''));
        $amount          = round((float) ($payload['amount'] ?? 0), 2);
        // Always format customer name consistently ("Khushi Goswami", "Amit Saha")
        $name            = ZohoFlowHelper::formatCustomerName((string) ($payload['customer_name'] ?? ''), $email);
        $phone           = trim((string) ($payload['customer_phone'] ?? ''));
        $companyName     = ZohoFlowHelper::normalizeCompanyName((string) ($payload['company_name'] ?? ''));
        $validGstin      = ZohoFlowHelper::extractValidGstin((string) ($payload['gst_number'] ?? ''));
        $panNumber       = ZohoFlowHelper::extractPanFromGstin($validGstin);
        $billingAddress  = ZohoFlowHelper::formatBillingAddress($payload['billing_address'] ?? '');
        $booksCustomerId = trim((string) ($payload['zoho_books_customer_id'] ?? ''));

        $companyId  = trim((string) ($payload['creator_company_id'] ?? ''));
        $customerId = trim((string) ($payload['creator_customer_id'] ?? ''));

        $customersReport = defined('ZOHO_CREATOR_CUSTOMERS_REPORT') ? ZOHO_CREATOR_CUSTOMERS_REPORT : 'All_Customers';
        $companiesReport = defined('ZOHO_CREATOR_COMPANIES_REPORT') ? ZOHO_CREATOR_COMPANIES_REPORT : 'All_Companies';
        $salesReport     = ZOHO_CREATOR_SALES_REPORT;

        // 0a. Targeted criteria lookup on All_Customers (Zoho_Books_Customer_ID -> GSTIN)
        if ($customerId === '' || $companyId === '') {
            $customerCriteria = [];
            if ($booksCustomerId !== '') {
                $customerCriteria[] = 'Zoho_Books_Customer_ID == "' . self::escapeCriteriaValue($booksCustomerId) . '"';
            }
            if ($validGstin !== '') {
                $customerCriteria[] = 'GSTIN == "' . self::escapeCriteriaValue($validGstin) . '"';
            }
            foreach ($customerCriteria as $crit) {
                $cust = self::findFirstReportRecordByCriteria($customersReport, $crit);
                if ($cust) {
                    if ($customerId === '' && !empty($cust['ID'])) {
                        $customerId = (string) $cust['ID'];
                    }
                    if ($companyId === '' && !empty($cust['Company']['ID'])) {
                        $companyId = (string) $cust['Company']['ID'];
                    }
                    if ($customerId !== '' && $companyId !== '') {
                        break;
                    }
                }
            }
        }

        // 0b. Targeted criteria lookup on All_Companies (Email -> Phone -> Company_Name)
        if ($companyId === '') {
            $companyCriteria = [];
            if ($email !== '') {
                $companyCriteria[] = 'Email == "' . self::escapeCriteriaValue($email) . '"';
            }
            if ($phone !== '') {
                $companyCriteria[] = 'Phone == "' . self::escapeCriteriaValue($phone) . '"';
            }
            if ($companyName !== '') {
                $companyCriteria[] = 'Company_Name == "' . self::escapeCriteriaValue($companyName) . '"';
            }
            if ($name !== '' && strcasecmp($name, $companyName) !== 0) {
                $companyCriteria[] = 'Company_Name == "' . self::escapeCriteriaValue($name) . '"';
            }
            foreach ($companyCriteria as $crit) {
                $comp = self::findFirstReportRecordByCriteria($companiesReport, $crit);
                if ($comp && !empty($comp['ID'])) {
                    $companyId = (string) $comp['ID'];
                    break;
                }
            }
        }

        // 0c. If Company is resolved but Customer is still empty, check All_Customers by Company ID
        if ($companyId !== '' && $customerId === '') {
            $custByComp = self::findFirstReportRecordByCriteria(
                $customersReport,
                'Company == ' . self::escapeCriteriaValue($companyId)
            );
            if ($custByComp && !empty($custByComp['ID'])) {
                $customerId = (string) $custByComp['ID'];
            }
        }

        // 0d. Targeted criteria lookup on Sales_Entries_Report as final fallback
        if ($customerId === '' || $companyId === '') {
            $salesCriteria = [];
            if ($validGstin !== '') {
                $salesCriteria[] = 'Customer_GSTIN.GSTIN == "' . self::escapeCriteriaValue($validGstin) . '"';
            }
            if ($email !== '') {
                $salesCriteria[] = 'Company.Email == "' . self::escapeCriteriaValue($email) . '"';
            }
            if ($phone !== '') {
                $salesCriteria[] = 'Company.Phone == "' . self::escapeCriteriaValue($phone) . '"';
            }
            if ($companyName !== '') {
                $salesCriteria[] = 'Company.Company_Name == "' . self::escapeCriteriaValue($companyName) . '"';
            }
            if ($name !== '' && strcasecmp($name, $companyName) !== 0) {
                $salesCriteria[] = 'Company.Company_Name == "' . self::escapeCriteriaValue($name) . '"';
            }
            foreach ($salesCriteria as $crit) {
                $row = self::findFirstReportRecordByCriteria($salesReport, $crit);
                if ($row) {
                    $rowComp = $row['Company'] ?? '';
                    $rowCust = $row['Customer_GSTIN'] ?? ($row['Customer'] ?? '');
                    $compId  = is_array($rowComp) ? (string) ($rowComp['ID'] ?? '') : (string) $rowComp;
                    $custId  = is_array($rowCust) ? (string) ($rowCust['ID'] ?? '') : (string) $rowCust;
                    if ($customerId === '' && $custId !== '') {
                        $customerId = $custId;
                    }
                    if ($companyId === '' && $compId !== '') {
                        $companyId = $compId;
                    }
                    if ($customerId !== '' && $companyId !== '') {
                        break;
                    }
                }
            }
        }

        // 1. Companies (write 10-char PAN from GSTIN when a valid GST number is provided)
        if ($companyId === '') {
            $companyRecord = [
                'Company_Name' => $companyName !== '' ? $companyName : $name,
                'Email'        => $email,
                'Is_Customer'  => true,
            ];
            if ($panNumber !== '') {
                $companyRecord['PAN'] = $panNumber;
            }
            $companyId = self::createFormRecordWithFallback(
                ZOHO_CREATOR_COMPANIES_FORM,
                $companyRecord,
                ['PAN']
            );
        }

        // 2. Customers (linked to Company; Regular + GSTIN when GST present, plus Books ID, State & Billing Address)
        if ($customerId === '') {
            $hasGst = $validGstin !== '';
            $state  = is_array($payload['billing_address'] ?? null)
                ? trim((string) ($payload['billing_address']['state'] ?? ''))
                : '';
            $custData = [
                'Company'           => $companyId,
                'Registration_Type' => $hasGst ? 'Regular' : 'Unregistered',
                'Is_Active'         => true,
            ];
            if ($hasGst) {
                $custData['GSTIN'] = $validGstin;
            }
            if ($state !== '') {
                $custData['State'] = $state;
            }
            if ($booksCustomerId !== '') {
                $custData['Zoho_Books_Customer_ID'] = $booksCustomerId;
            }
            if ($billingAddress !== '') {
                $custData['Billing_Address'] = $billingAddress;
            }
            $customerId = self::createFormRecordWithFallback(
                ZOHO_CREATOR_CUSTOMERS_FORM,
                $custData,
                ['Zoho_Books_Customer_ID', 'Billing_Address', 'State']
            );
        }

        $booksInvoice = trim((string) ($payload['books_invoice_id'] ?? ''));
        $orderId      = (string) ($payload['order_id'] ?? '');

        // 3. Sales_Entries follows the unified INV-26-27-* series aligned with Zoho Books.
        $invoiceNo = trim((string) ($payload['invoice_number'] ?? ''));
        if ($invoiceNo === '') {
            $invoiceNo = self::nextCreatorInvoiceNumber();
        }

        $planRate    = round((float) ($payload['plan_rate'] ?? 0), 2);
        $discountAmt = round((float) ($payload['discount_amount'] ?? 0), 2);
        $discountPct = ZohoFlowHelper::normalizeDiscountPercent(
            $payload['discount_percent'] ?? null,
            $discountAmt,
            $planRate
        );
        $subTotal  = round($amount / 1.18, 2);
        $taxAmount = round($amount - $subTotal, 2);
        if ($planRate <= 0) {
            $planRate = $subTotal;
        }
        $planDesc = trim((string) ($payload['plan_name'] ?? '')) ?: 'WebMyDrive Cloud Storage';
        $lineRow  = [
            'Description'      => $planDesc,
            'Unit'             => 'Nos',
            'Quantity'         => 1,
            'Rate'             => (string) $planRate,
            'Discount_Percent' => (string) $discountPct,
            'Tax_Rate'         => '18%',
            'Amount'           => (string) $subTotal,
            'Tax_Amount'       => (string) $taxAmount,
            'Line_Total'       => (string) $amount,
        ];
        $itemId = self::findCreatorItemId($planDesc);
        if ($itemId !== '') {
            $lineRow['Item'] = $itemId;
        }

        $salesRecord = [
            'Invoice_Date'   => date('d-M-Y'),
            'Invoice_No'     => $invoiceNo,
            'Customer_GSTIN' => $customerId,
            'Company'        => $companyId,
            'Status'         => 'Confirmed',
            'Payment_Status' => 'Paid',
            'Total_Amount'   => (string) $subTotal,
            'Total_Tax'      => (string) $taxAmount,
            'Grand_Total'    => (string) $amount,
            'Lines'          => [$lineRow],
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

        try {
            $response = self::createFormRecords(
                ZOHO_CREATOR_FORM_LINK,
                [$salesRecord],
                ['Invoice_No']
            );
        } catch (RuntimeException $e) {
            // If subform Lines fails Creator validation, retry header-only so order creation is never blocked
            if (isset($salesRecord['Lines']) && stripos($e->getMessage(), 'Lines') !== false) {
                Logger::warn('[ZohoCreator] Sales_Entries Lines subform rejected, retrying header-only: ' . $e->getMessage());
                unset($salesRecord['Lines']);
                $response = self::createFormRecords(
                    ZOHO_CREATOR_FORM_LINK,
                    [$salesRecord],
                    ['Invoice_No']
                );
            } else {
                throw $e;
            }
        }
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
            'raw'        => $response,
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

    /**
     * Escape a literal value for Zoho Creator Deluge report criteria.
     */
    private static function escapeCriteriaValue(string $value): string
    {
        return str_replace(['\\', '"'], ['\\\\', '\\"'], trim($value));
    }

    /**
     * Query a Zoho Creator report with a targeted criteria filter and return the first matching record.
     *
     * @return array<string, mixed>|null
     */
    private static function findFirstReportRecordByCriteria(string $report, string $criteria): ?array
    {
        try {
            $owner = ZOHO_CREATOR_ACCOUNT_OWNER;
            $app   = ZOHO_CREATOR_APP_LINK;
            $path  = "/creator/v2.1/data/{$owner}/{$app}/report/{$report}?max_records=10&criteria=" . urlencode($criteria);
            $resp  = self::call('GET', $path);
            $rows  = $resp['data'] ?? [];
            if (is_array($rows) && !empty($rows[0]) && is_array($rows[0])) {
                return $rows[0];
            }
        } catch (Throwable $e) {
            // Creator returns an error when 0 records match a criteria filter; fall through to next key.
        }

        return null;
    }

    /** @var array<string, string>|null */
    private static ?array $creatorItemMap = null;

    /**
     * Resolve Creator Items_Master record ID for a plan name.
     */
    private static function findCreatorItemId(string $planName): string
    {
        $target = ZohoFlowHelper::normalizeItemKey($planName);
        if ($target === '') {
            return '';
        }

        if (self::$creatorItemMap === null) {
            self::$creatorItemMap = [];
            try {
                $owner  = ZOHO_CREATOR_ACCOUNT_OWNER;
                $app    = ZOHO_CREATOR_APP_LINK;
                $report = defined('ZOHO_CREATOR_ITEMS_REPORT') ? ZOHO_CREATOR_ITEMS_REPORT : 'Items_Master_Report';
                $resp   = self::call('GET', "/creator/v2.1/data/{$owner}/{$app}/report/{$report}?max_records=200");
                foreach ($resp['data'] ?? [] as $row) {
                    $id   = trim((string) ($row['ID'] ?? ''));
                    $name = ZohoFlowHelper::normalizeItemKey((string) ($row['Item_Name'] ?? ($row['Name'] ?? '')));
                    if ($id !== '' && $name !== '' && !isset(self::$creatorItemMap[$name])) {
                        self::$creatorItemMap[$name] = $id;
                    }
                }
            } catch (Throwable $e) {
                Logger::warn('[ZohoCreator] Could not load Items_Master_Report: ' . $e->getMessage());
            }
        }

        if (isset(self::$creatorItemMap[$target])) {
            return self::$creatorItemMap[$target];
        }
        $stripped = ZohoFlowHelper::normalizeItemKey(ZohoFlowHelper::stripStorageSuffix($planName));
        return $stripped !== '' ? (self::$creatorItemMap[$stripped] ?? '') : '';
    }

    /**
     * Scan Creator Sales_Entries_Report for the highest existing INV-26-27-* sequence number.
     */
    public static function getMaxInvoiceSequence(string $prefix = ZOHO_CREATOR_INVOICE_NO_PREFIX): int
    {
        if (!self::isConfigured()) {
            return 0;
        }

        $max = 0;
        try {
            $owner  = ZOHO_CREATOR_ACCOUNT_OWNER;
            $app    = ZOHO_CREATOR_APP_LINK;
            $report = ZOHO_CREATOR_SALES_REPORT;
            $path   = "/creator/v2.1/data/{$owner}/{$app}/report/{$report}?max_records=200";
            $resp   = self::call('GET', $path);
            $regex  = '/^' . preg_quote($prefix, '/') . '(\d+)$/';
            foreach ($resp['data'] ?? [] as $row) {
                $num = trim((string) ($row['Invoice_No'] ?? ''));
                if ($num !== '' && preg_match($regex, $num, $m)) {
                    $max = max($max, (int) $m[1]);
                }
            }
        } catch (Throwable $e) {
            Logger::warn('[ZohoCreator] Could not scan Sales_Entries for max invoice sequence: ' . $e->getMessage());
        }

        return $max;
    }

    private static function nextCreatorInvoiceNumber(): string
    {
        if (class_exists('ZohoBooksService')) {
            return ZohoBooksService::allocateNextInvNumber();
        }

        $prefix = ZOHO_CREATOR_INVOICE_NO_PREFIX;
        $max    = max(301, self::getMaxInvoiceSequence($prefix));
        $key    = 'ZOHO_CREATOR_INV_COUNTER';

        try {
            $row = Database::queryOne(
                'SELECT `value` FROM AdminConfig WHERE `key` = :k',
                [':k' => $key]
            );
            $max  = max($max, (int) ($row['value'] ?? 0));
            $next = $max + 1;
            Database::execute(
                'INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES (:k, :v, NOW())
                 ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = VALUES(updatedAt)',
                [':k' => $key, ':v' => (string) $next]
            );
        } catch (Throwable $e) {
            Logger::warn('[ZohoCreator] Invoice counter fallback: ' . $e->getMessage());
            $next = $max + 1;
        }

        return $prefix . str_pad((string) $next, 6, '0', STR_PAD_LEFT);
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

    /**
     * Create a form record, gracefully stripping optional fields if Creator rejects them.
     *
     * @param array<string, mixed> $record
     * @param array<int, string>   $optionalFields
     */
    private static function createFormRecordWithFallback(string $form, array $record, array $optionalFields): string
    {
        try {
            return self::createFormRecord($form, $record);
        } catch (RuntimeException $e) {
            $msg = $e->getMessage();
            $stripped = false;
            foreach ($optionalFields as $field) {
                if (isset($record[$field]) && stripos($msg, $field) !== false) {
                    unset($record[$field]);
                    $stripped = true;
                    Logger::warn("[ZohoCreator] {$form} rejected optional field '{$field}', retrying without it: {$msg}");
                }
            }
            if ($stripped) {
                return self::createFormRecord($form, $record);
            }
            throw $e;
        }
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
    public static function call(string $method, string $path, array $body = [], bool $retry = true): array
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
        } elseif ($method === 'PATCH' || $method === 'PUT' || $method === 'DELETE') {
            $opts[CURLOPT_CUSTOMREQUEST] = $method;
            if (!empty($body)) {
                $opts[CURLOPT_POSTFIELDS] = json_encode($body);
                $headers[]                = 'Content-Type: application/json';
                $opts[CURLOPT_HTTPHEADER] = $headers;
            }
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
