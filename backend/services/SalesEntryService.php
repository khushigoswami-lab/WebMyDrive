<?php
/**
 * SalesEntryService
 *
 * Portal Sales Entry records linked to Zoho Creator (when sync enabled).
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/helpers/ZohoFlowHelper.php';

class SalesEntryService
{
    public static function ensureTable(): void
    {
        Database::execute(
            'CREATE TABLE IF NOT EXISTS `SalesEntry` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `orderId` INT NOT NULL,
                `entryNumber` VARCHAR(100) NOT NULL,
                `creatorRecordId` VARCHAR(100) NULL,
                `status` VARCHAR(50) DEFAULT \'CREATED\',
                `amount` DECIMAL(12,2) NOT NULL,
                `details` TEXT NULL,
                `createdAt` DATETIME DEFAULT CURRENT_TIMESTAMP,
                `updatedAt` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY (`orderId`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
        );
    }

    public static function buildEntryNumber(int $orderId): string
    {
        return 'SE-WMD-' . str_pad((string) $orderId, 4, '0', STR_PAD_LEFT);
    }

    public static function buildSimulatedCreatorId(int $orderId): string
    {
        return 'ZC-' . str_pad((string) $orderId, 4, '0', STR_PAD_LEFT);
    }

    public static function isSimulatedCreatorId(?string $creatorRecordId): bool
    {
        if ($creatorRecordId === null || $creatorRecordId === '') {
            return true;
        }

        return (bool) preg_match('/^ZC-\d+$/', $creatorRecordId);
    }

    public static function resolveCreatorStatus(?string $creatorRecordId, ?string $salesEntryStatus): string
    {
        if ($salesEntryStatus === 'CREATOR_FAILED') {
            return 'failed';
        }
        if ($creatorRecordId === null || $creatorRecordId === '') {
            return 'pending';
        }
        if (self::isSimulatedCreatorId($creatorRecordId)) {
            return 'simulated';
        }

        return 'synced';
    }

    /**
     * @param array{
     *   planName?: string,
     *   customerEmail?: string,
     *   customerName?: string,
     *   paymentId?: string,
     *   amount?: float|int|string,
     *   channel?: string,
     *   companyName?: string,
     *   gstNumber?: string,
     *   discountPercent?: float|int|string,
     *   discountAmount?: float|int|string,
     *   planRate?: float|int|string,
     *   invoiceNumber?: string,
     *   booksInvoiceId?: string,
     * } $context
     * @return array<string, mixed>
     */
    public static function syncForOrder(int $orderId, array $context = [], bool $forceResync = false): array
    {
        self::ensureTable();

        $existing = Database::queryOne(
            'SELECT * FROM `SalesEntry` WHERE orderId = :oid',
            [':oid' => $orderId]
        );

        if ($existing && !self::isSimulatedCreatorId($existing['creatorRecordId'] ?? null) && !$forceResync) {
            return $existing;
        }

        $entryNumber = self::buildEntryNumber($orderId);
        $amount      = isset($context['amount']) ? (float) $context['amount'] : (float) ($existing['amount'] ?? 0);
        $details     = [
            'planName'        => (string) ($context['planName'] ?? ''),
            'customerEmail'   => (string) ($context['customerEmail'] ?? ''),
            'customerName'    => (string) ($context['customerName'] ?? ''),
            'customerPhone'   => (string) ($context['customerPhone'] ?? ''),
            'companyName'     => (string) ($context['companyName'] ?? ''),
            'gstNumber'       => (string) ($context['gstNumber'] ?? ''),
            'billingAddress'  => $context['billingAddress'] ?? [],
            'booksCustomerId' => (string) ($context['booksCustomerId'] ?? ''),
            'discountPercent' => $context['discountPercent'] ?? null,
            'discountAmount'  => $context['discountAmount'] ?? null,
            'planRate'          => $context['planRate'] ?? null,
            'paymentId'         => (string) ($context['paymentId'] ?? ''),
            'channel'           => (string) ($context['channel'] ?? 'Zoho Creator Sync'),
            'creatorCustomerId' => (string) ($context['creatorCustomerId'] ?? ''),
            'creatorCompanyId'  => (string) ($context['creatorCompanyId'] ?? ''),
        ];

        if ($existing && !empty($existing['details'])) {
            $stored = json_decode((string) $existing['details'], true);
            if (is_array($stored)) {
                foreach (['planName', 'customerEmail', 'customerName', 'customerPhone', 'companyName', 'gstNumber', 'booksCustomerId', 'paymentId', 'channel'] as $key) {
                    if (($details[$key] ?? '') === '' && !empty($stored[$key])) {
                        $details[$key] = (string) $stored[$key];
                    }
                }
                if (empty($details['billingAddress']) && !empty($stored['billingAddress'])) {
                    $details['billingAddress'] = $stored['billingAddress'];
                }
                foreach (['discountPercent', 'discountAmount', 'planRate'] as $numKey) {
                    if ($details[$numKey] === null && isset($stored[$numKey])) {
                        $details[$numKey] = $stored[$numKey];
                    }
                }
                if (!empty($stored['creatorCompanyId'])) {
                    $details['creatorCompanyId'] = (string) $stored['creatorCompanyId'];
                }
                if (!empty($stored['creatorCustomerId'])) {
                    $details['creatorCustomerId'] = (string) $stored['creatorCustomerId'];
                }
            }
        }

        if ($details['customerEmail'] !== '' || $details['customerName'] !== '') {
            $details['customerName'] = ZohoFlowHelper::formatCustomerName(
                (string) $details['customerName'],
                (string) $details['customerEmail']
            );
        }

        $discountPct = ZohoFlowHelper::normalizeDiscountPercent(
            $details['discountPercent'],
            (float) ($details['discountAmount'] ?? 0),
            (float) ($details['planRate'] ?? 0)
        );
        $details['discountPercent'] = $discountPct;

        $validGstin = ZohoFlowHelper::extractValidGstin((string) $details['gstNumber']);

        // Resolve/create Zoho Books contact first so Creator Customers gets Zoho_Books_Customer_ID
        if (
            $details['booksCustomerId'] === ''
            && defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED
            && class_exists('ZohoBooksService')
            && ($details['customerEmail'] !== '' || $details['customerName'] !== '')
        ) {
            try {
                $details['booksCustomerId'] = ZohoBooksService::ensureContact([
                    'customerName'   => $details['customerName'],
                    'customerEmail'  => $details['customerEmail'],
                    'customerPhone'  => $details['customerPhone'],
                    'companyName'    => $details['companyName'],
                    'gstNumber'      => $validGstin,
                    'billingAddress' => is_array($details['billingAddress']) ? $details['billingAddress'] : [],
                ]);
            } catch (Throwable $ce) {
                Logger::warn("[SalesEntry] Could not pre-resolve Zoho Books contact for orderId={$orderId}: " . $ce->getMessage());
            }
        }

        $creatorRecordId = null;
        $status          = 'CREATED';
        $syncedToCreator = false;

        if (ZohoCreatorService::isConfigured()) {
            try {
                $booksInvoiceId = (string) ($context['booksInvoiceId'] ?? '');
                $targetInvNo    = trim((string) ($context['invoiceNumber'] ?? ''));

                $inv = Database::queryOne(
                    'SELECT invoiceNumber FROM `invoices` WHERE orderId = :oid ORDER BY id DESC LIMIT 1',
                    [':oid' => $orderId]
                );
                if ($booksInvoiceId === '') {
                    $booksInvoiceId = (string) ($inv['invoiceNumber'] ?? '');
                }
                if ($targetInvNo === '' && !empty($inv['invoiceNumber']) && str_starts_with((string) $inv['invoiceNumber'], 'INV-')) {
                    $targetInvNo = (string) $inv['invoiceNumber'];
                }

                $result = ZohoCreatorService::createSalesEntryRecord([
                    'entry_number'           => $entryNumber,
                    'order_id'               => (string) $orderId,
                    'customer_name'          => $details['customerName'],
                    'customer_email'         => $details['customerEmail'],
                    'company_name'           => $details['companyName'],
                    'plan_name'              => $details['planName'],
                    'plan_rate'              => $details['planRate'] ?? 0,
                    'discount_percent'       => $discountPct,
                    'discount_amount'        => $details['discountAmount'] ?? 0,
                    'amount'                 => $amount,
                    'payment_reference'      => $details['paymentId'],
                    'gst_number'             => $validGstin,
                    'billing_address'        => $details['billingAddress'],
                    'zoho_books_customer_id' => $details['booksCustomerId'],
                    'invoice_number'         => $targetInvNo,
                    'books_invoice_id'       => $booksInvoiceId,
                    'creator_company_id'     => (string) ($details['creatorCompanyId'] ?? ''),
                    'creator_customer_id'    => (string) ($details['creatorCustomerId'] ?? ''),
                ]);
                $creatorRecordId = $result['recordId'];
                $syncedToCreator = true;
                $details['channel'] = 'Zoho Creator API';
                $details['creatorCompanyId'] = $result['companyId'];
                $details['creatorCustomerId'] = $result['customerId'];
                if (!empty($result['invoiceNo'])) {
                    $details['creatorInvoiceNo'] = (string) $result['invoiceNo'];
                    $entryNumber = (string) $result['invoiceNo'];
                }
                Logger::info("[SalesEntry] Creator record {$creatorRecordId} created for orderId={$orderId}");
            } catch (Throwable $e) {
                Logger::error("[SalesEntry] Zoho Creator sync failed for orderId={$orderId}: " . $e->getMessage());
                $details['creatorError'] = $e->getMessage();
                // Persist a failed row so Payment Audit can show status and block invoicing until retried.
                if (ZOHO_CREATOR_SYNC_ENABLED) {
                    $status = 'CREATOR_FAILED';
                    $creatorRecordId = null;
                }
            }
        } elseif (ZOHO_CREATOR_SYNC_ENABLED) {
            $status = 'CREATOR_FAILED';
            $details['creatorError'] = 'Zoho Creator sync is enabled but missing configuration (owner, app, form, or refresh token).';
            $creatorRecordId = null;
        }

        if (!$syncedToCreator && $status !== 'CREATOR_FAILED') {
            $creatorRecordId = self::buildSimulatedCreatorId($orderId);
            if (!empty($context['invoiceNumber'])) {
                $entryNumber = (string) $context['invoiceNumber'];
            }
            Logger::info("[SalesEntry] Local simulated sales entry {$entryNumber} for orderId={$orderId}");
        }

        $detailsJson = json_encode($details);

        if ($existing) {
            Database::execute(
                'UPDATE `SalesEntry`
                 SET entryNumber = :num,
                     creatorRecordId = :cid,
                     status = :st,
                     amount = :amt,
                     details = :det,
                     updatedAt = NOW()
                 WHERE orderId = :oid',
                [
                    ':oid' => $orderId,
                    ':num' => $entryNumber,
                    ':cid' => $creatorRecordId,
                    ':st'  => $status,
                    ':amt' => $amount,
                    ':det' => $detailsJson,
                ]
            );
        } else {
            Database::execute(
                'INSERT INTO `SalesEntry` (orderId, entryNumber, creatorRecordId, status, amount, details, createdAt, updatedAt)
                 VALUES (:oid, :num, :cid, :st, :amt, :det, NOW(), NOW())',
                [
                    ':oid' => $orderId,
                    ':num' => $entryNumber,
                    ':cid' => $creatorRecordId,
                    ':st'  => $status,
                    ':amt' => $amount,
                    ':det' => $detailsJson,
                ]
            );
        }

        $row = Database::queryOne('SELECT * FROM `SalesEntry` WHERE orderId = :oid', [':oid' => $orderId]);
        if (!$row) {
            throw new RuntimeException('Sales entry could not be loaded after sync.');
        }

        return $row;
    }

    /**
     * Back-link Zoho Books invoice ID and final INV-26-27-* number onto SalesEntry + Creator.
     */
    public static function linkBooksInvoice(int $orderId, string $invoiceNumber, string $booksInvoiceId): void
    {
        self::ensureTable();
        $row = Database::queryOne('SELECT * FROM `SalesEntry` WHERE orderId = :oid', [':oid' => $orderId]);
        if (!$row) {
            return;
        }

        $details = [];
        if (!empty($row['details'])) {
            $decoded = json_decode((string) $row['details'], true);
            if (is_array($decoded)) {
                $details = $decoded;
            }
        }

        $changedFields = [];
        if ($booksInvoiceId !== '') {
            $details['booksInvoiceId'] = $booksInvoiceId;
            $changedFields['Zoho_Books_Invoice_ID'] = $booksInvoiceId;
        }
        $nextEntryNumber = (string) ($row['entryNumber'] ?? '');
        if ($invoiceNumber !== '') {
            $details['invoiceNumber'] = $invoiceNumber;
            if ($nextEntryNumber !== $invoiceNumber) {
                $nextEntryNumber = $invoiceNumber;
                $changedFields['Invoice_No'] = $invoiceNumber;
            }
        }

        $creatorRecordId = (string) ($row['creatorRecordId'] ?? '');
        if ($changedFields !== [] && !self::isSimulatedCreatorId($creatorRecordId) && ZohoCreatorService::isConfigured()) {
            try {
                ZohoCreatorService::updateSalesEntryRecord($creatorRecordId, $changedFields);
                Logger::info("[SalesEntry] Back-linked Books invoice {$invoiceNumber} ({$booksInvoiceId}) to Creator {$creatorRecordId}");
            } catch (Throwable $e) {
                Logger::warn("[SalesEntry] Failed to back-link Books invoice to Creator {$creatorRecordId}: " . $e->getMessage());
            }
        }

        $nextStatus = ($row['status'] ?? '') === 'CREATOR_FAILED' ? 'CREATOR_FAILED' : 'INVOICED';
        Database::execute(
            'UPDATE `SalesEntry`
             SET entryNumber = :num,
                 status = :st,
                 details = :det,
                 updatedAt = NOW()
             WHERE orderId = :oid',
            [
                ':num' => $nextEntryNumber,
                ':st'  => $nextStatus,
                ':det' => json_encode($details),
                ':oid' => $orderId,
            ]
        );
    }
}
