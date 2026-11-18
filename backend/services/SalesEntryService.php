<?php
/**
 * SalesEntryService
 *
 * Portal Sales Entry records linked to Zoho Creator (when sync enabled).
 */

declare(strict_types=1);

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
     *   gstNumber?: string,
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
            'planName'      => $context['planName'] ?? '',
            'customerEmail' => $context['customerEmail'] ?? '',
            'customerName'  => $context['customerName'] ?? '',
            'paymentId'     => $context['paymentId'] ?? '',
            'channel'       => $context['channel'] ?? 'Zoho Creator Sync',
        ];

        if ($existing && !empty($existing['details'])) {
            $stored = json_decode((string) $existing['details'], true);
            if (is_array($stored)) {
                foreach (['planName', 'customerEmail', 'customerName', 'paymentId', 'channel'] as $key) {
                    if (($details[$key] ?? '') === '' && !empty($stored[$key])) {
                        $details[$key] = (string) $stored[$key];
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

        $creatorRecordId = null;
        $status          = 'CREATED';
        $syncedToCreator = false;

        if (ZohoCreatorService::isConfigured()) {
            try {
                $booksInvoiceId = (string) ($context['booksInvoiceId'] ?? '');
                if ($booksInvoiceId === '') {
                    $inv = Database::queryOne(
                        'SELECT invoiceNumber FROM `invoices` WHERE orderId = :oid ORDER BY id DESC LIMIT 1',
                        [':oid' => $orderId]
                    );
                    $booksInvoiceId = (string) ($inv['invoiceNumber'] ?? '');
                }

                $result = ZohoCreatorService::createSalesEntryRecord([
                    'entry_number'         => $entryNumber,
                    'order_id'             => (string) $orderId,
                    'customer_name'        => $details['customerName'],
                    'customer_email'       => $details['customerEmail'],
                    'plan_name'            => $details['planName'],
                    'amount'               => $amount,
                    'payment_reference'    => $details['paymentId'],
                    'gst_number'           => (string) ($context['gstNumber'] ?? ''),
                    'books_invoice_id'     => $booksInvoiceId,
                    'creator_company_id'   => (string) ($details['creatorCompanyId'] ?? ''),
                    'creator_customer_id'  => (string) ($details['creatorCustomerId'] ?? ''),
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
                // Persist a failed row so Payment Audit can show status and admin retry can run.
                // Do not throw here — webhook must still proceed to Zoho Books invoicing.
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
}
