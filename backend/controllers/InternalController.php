<?php
/**
 * InternalController — Protected endpoints for internal automation.
 *
 * Authentication: Authorization: Bearer <INTERNAL_CRON_TOKEN>
 * Called daily by GitHub Actions (not exposed in public JWT auth flow).
 *
 * Routes:
 *   POST /api/internal/run-renewals  — daily renewal processor
 */

declare(strict_types=1);

class InternalController
{
    private function authenticate(): void
    {
        $token = INTERNAL_CRON_TOKEN;
        if (!$token) {
            http_response_code(503);
            echo json_encode(['error' => 'INTERNAL_CRON_TOKEN not configured on server']);
            exit;
        }

        // Accept token via X-Cron-Token header (avoids ModSecurity Bearer rules)
        // or Authorization: Bearer as fallback
        $provided = $_SERVER['HTTP_X_CRON_TOKEN'] ?? '';
        if (!$provided) {
            $header   = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            $provided = str_starts_with($header, 'Bearer ') ? substr($header, 7) : '';
        }

        if (!hash_equals($token, $provided)) {
            Logger::warn('[Internal] Unauthorized renewal attempt from ' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
            http_response_code(401);
            echo json_encode(['error' => 'Unauthorized']);
            exit;
        }
    }

    public function runMigration(Request $req): void
    {
        $this->authenticate();

        $results = [];

        // ── Helper: add column if missing ─────────────────────────────────────
        $addCol = function (string $table, string $col, string $definition) use (&$results): void {
            $exists = Database::queryOne(
                "SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE()
                    AND TABLE_NAME   = :tbl
                    AND COLUMN_NAME  = :col",
                [':tbl' => $table, ':col' => $col]
            );
            $key = "$table.$col";
            if ($exists && (int)$exists['cnt'] > 0) {
                $results[$key] = 'already exists';
            } else {
                try {
                    Database::execute("ALTER TABLE `$table` ADD COLUMN `$col` $definition", []);
                    $results[$key] = 'added';
                } catch (Throwable $e) {
                    $results[$key] = 'ERROR: ' . $e->getMessage();
                }
            }
        };

        // ── Helper: create table if missing ───────────────────────────────────
        $createTable = function (string $name, string $ddl) use (&$results): void {
            try {
                Database::execute($ddl, []);
                $results["table.$name"] = 'ready';
            } catch (Throwable $e) {
                $results["table.$name"] = 'ERROR: ' . $e->getMessage();
            }
        };

        // ── v2: Workspace auto-renewal columns ────────────────────────────────
        $addCol('Workspace', 'billingPeriod', "VARCHAR(20) NOT NULL DEFAULT 'yearly'");
        $addCol('Workspace', 'autoRenew',     'TINYINT(1) NOT NULL DEFAULT 0');
        $addCol('Workspace', 'mandateId',     'VARCHAR(255) NULL');
        $addCol('Workspace', 'graceExpiry',   'DATETIME NULL');

        // ── v3: User referral code changes ────────────────────────────────────
        $addCol('User', 'referralCodeChanges', 'INT NOT NULL DEFAULT 0');

        // ── v4: Wallet credits & per-plan referral discounts ──────────────────

        // Workspace
        $addCol('Workspace', 'discount_percent', 'DECIMAL(5,2) NOT NULL DEFAULT 0');
        $addCol('Workspace', 'referred_by',      'INT NULL');
        $addCol('Workspace', 'nextPlanId',        'INT NULL');
        $addCol('Workspace', 'baseAmountPaid',    'DECIMAL(12,2) NULL');

        // Plan
        $addCol('Plan', 'priceINR',        'DECIMAL(12,2) NULL');
        $addCol('Plan', 'priceMonthlyINR', 'DECIMAL(12,2) NULL');
        $addCol('Plan', 'priceYearlyINR',  'DECIMAL(12,2) NULL');
        $addCol('Plan', 'monthlyPrice',    'DECIMAL(12,2) NULL');
        $addCol('Plan', 'yearlyPrice',     'DECIMAL(12,2) NULL');
        $addCol('Plan', 'storageGB',       'INT NULL');
        $addCol('Plan', 'hasOverride',     'TINYINT NOT NULL DEFAULT 0');
        $addCol('Plan', 'googleOrgUnit',   'VARCHAR(255) NULL');
        $addCol('Plan', 'sortOrder',       'INT NOT NULL DEFAULT 0');

        // Order
        $addCol('Order', 'orderType',      "VARCHAR(50) NOT NULL DEFAULT 'NEW'");
        $addCol('Order', 'baseAmount',     'DECIMAL(12,2) NULL');
        $addCol('Order', 'gstAmount',      'DECIMAL(12,2) NULL');
        $addCol('Order', 'discountAmount', 'DECIMAL(12,2) NULL');
        $addCol('Order', 'fromPlanId',     'INT NULL');
        $addCol('Order', 'promoCode',      'VARCHAR(100) NULL');

        // ReferralLog
        $addCol('ReferralLog', 'referralYear',      'INT NOT NULL DEFAULT 1');
        $addCol('ReferralLog', 'referrer_credited', 'TINYINT(1) NOT NULL DEFAULT 1');
        $addCol('ReferralLog', 'commissionEarned',  'DECIMAL(12,2) NOT NULL DEFAULT 0');

        // PendingCheckout — create if missing, else add promoCode column
        $checkoutExists = Database::queryOne(
            "SELECT COUNT(*) AS cnt FROM information_schema.TABLES
              WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'PendingCheckout'"
        );
        if (!(int)($checkoutExists['cnt'] ?? 0)) {
            $createTable('PendingCheckout', "
                CREATE TABLE IF NOT EXISTS `PendingCheckout` (
                  id               INT AUTO_INCREMENT PRIMARY KEY,
                  referenceNumber  VARCHAR(100) NOT NULL UNIQUE,
                  planId           INT,
                  amount           DECIMAL(12,2) NOT NULL,
                  billingPeriod    VARCHAR(20) NOT NULL DEFAULT 'yearly',
                  customerEmail    VARCHAR(255) NOT NULL,
                  customerName     VARCHAR(255),
                  customerPhone    VARCHAR(50),
                  checkoutMeta     TEXT,
                  promoCode        VARCHAR(100) NULL,
                  status           VARCHAR(50) NOT NULL DEFAULT 'PENDING',
                  zohoPaymentId    VARCHAR(255),
                  createdUserId    INT NULL,
                  createdAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  updatedAt        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            ");
        } else {
            $addCol('PendingCheckout', 'promoCode',     'VARCHAR(100) NULL');
            $addCol('PendingCheckout', 'zohoPaymentId', 'VARCHAR(255) NULL');
            $addCol('PendingCheckout', 'createdUserId', 'INT NULL');
        }

        // WalletTransaction table
        $createTable('WalletTransaction', "
            CREATE TABLE IF NOT EXISTS `WalletTransaction` (
              id          INT AUTO_INCREMENT PRIMARY KEY,
              userId      INT NOT NULL,
              amount      DECIMAL(12,2) NOT NULL,
              type        VARCHAR(20) NOT NULL,
              source      VARCHAR(30) NOT NULL DEFAULT 'ADMIN',
              description TEXT,
              orderId     INT NULL,
              expires_at  DATETIME NULL,
              createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              INDEX idx_wt_user (userId),
              INDEX idx_wt_expires (expires_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        // Voucher table
        $createTable('Voucher', "
            CREATE TABLE IF NOT EXISTS `Voucher` (
              id          INT AUTO_INCREMENT PRIMARY KEY,
              code        VARCHAR(50) NOT NULL UNIQUE,
              value       DECIMAL(12,2) NOT NULL,
              created_by  INT NOT NULL,
              used_by     INT NULL,
              used_at     DATETIME NULL,
              expires_at  DATETIME NULL,
              status      VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
              description TEXT,
              createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              INDEX idx_voucher_code   (code),
              INDEX idx_voucher_status (status)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        // ── v5: Distributor bank details ──────────────────────────────────────
        $addCol('DistributorApplication', 'bankAccountHolder', 'VARCHAR(255) NULL');
        $addCol('DistributorApplication', 'bankName',          'VARCHAR(255) NULL');
        $addCol('DistributorApplication', 'bankAccountNumber', 'VARCHAR(50)  NULL');
        $addCol('DistributorApplication', 'bankIfscCode',      'VARCHAR(11)  NULL');
        $addCol('DistributorApplication', 'bankAccountType',   "VARCHAR(20)  NULL DEFAULT 'SAVINGS'");
        $addCol('DistributorApplication', 'upiId',             'VARCHAR(100) NULL');

        $addCol('Distributor', 'bankAccountHolder', 'VARCHAR(255) NULL');
        $addCol('Distributor', 'bankName',          'VARCHAR(255) NULL');
        $addCol('Distributor', 'bankAccountNumber', 'VARCHAR(50)  NULL');
        $addCol('Distributor', 'bankIfscCode',      'VARCHAR(11)  NULL');
        $addCol('Distributor', 'bankAccountType',   "VARCHAR(20)  NULL DEFAULT 'SAVINGS'");
        $addCol('Distributor', 'upiId',             'VARCHAR(100) NULL');

        // ── v6: Distributor KYC + link + payout tracking ──────────────────────
        $addCol('Distributor', 'linkedUserId', 'INT NULL');
        $addCol('Distributor', 'entityType',   'VARCHAR(50) NULL');
        $addCol('Distributor', 'panNumber',    'VARCHAR(20) NULL');
        $addCol('Distributor', 'gstin',        'VARCHAR(20) NULL');

        $addCol('DistributorApplication', 'entityType',  'VARCHAR(50)  NULL');
        $addCol('DistributorApplication', 'gstin',       'VARCHAR(20)  NULL');
        $addCol('DistributorApplication', 'gstFilePath', 'VARCHAR(500) NULL');

        $addCol('DistributorWalletTx', 'invoicePath', 'VARCHAR(500) NULL');
        $addCol('DistributorWalletTx', 'utrNumber',   'VARCHAR(100) NULL');
        $addCol('DistributorWalletTx', 'adminNote',   'TEXT NULL');

        // ── v7: AuditLog + UserSession (required by RateLimiter + AuthController) ─
        $createTable('AuditLog', "
            CREATE TABLE IF NOT EXISTS `AuditLog` (
              id        INT AUTO_INCREMENT PRIMARY KEY,
              action    VARCHAR(100) NOT NULL,
              userId    INT NULL,
              ip        VARCHAR(50)  NULL,
              details   TEXT         NULL,
              createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              INDEX idx_al_ip_action (ip, action, createdAt),
              INDEX idx_al_userId    (userId),
              INDEX idx_al_action    (action)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        $createTable('UserSession', "
            CREATE TABLE IF NOT EXISTS `UserSession` (
              id          INT AUTO_INCREMENT PRIMARY KEY,
              userId      INT NOT NULL,
              ipAddress   VARCHAR(50)  NULL,
              userAgent   VARCHAR(500) NULL,
              createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              INDEX idx_us_userId (userId)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");

        // ── v8: Soft-delete columns on User ──────────────────────────────────
        $addCol('User', 'deletedAt',            'DATETIME NULL DEFAULT NULL');
        $addCol('User', 'scheduledGwsDeleteAt', 'DATETIME NULL DEFAULT NULL');

        // ── v9: Historical invoice attachment system ──────────────────────────
        $createTable('invoices', "
            CREATE TABLE IF NOT EXISTS `invoices` (
                `id`            INT AUTO_INCREMENT PRIMARY KEY,
                `userId`        INT NOT NULL,
                `orderId`       INT NULL,
                `invoiceNumber` VARCHAR(100) NOT NULL,
                `invoiceDate`   DATE NOT NULL,
                `dueDate`       DATE NULL,
                `paymentDate`   DATE NULL,
                `expiryDate`    DATE NULL,
                `renewalDate`   DATE NULL,
                `planName`      VARCHAR(255) NULL,
                `itemDetails`   TEXT NULL,
                `baseAmount`    DECIMAL(12,2) NULL,
                `gstAmount`     DECIMAL(12,2) NULL,
                `totalAmount`   DECIMAL(12,2) NULL,
                `currency`      VARCHAR(10) NOT NULL DEFAULT 'INR',
                `status`        VARCHAR(20) NOT NULL DEFAULT 'PAID',
                `pdfPath`       VARCHAR(500) NULL,
                `source`        VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
                `notes`         TEXT NULL,
                `createdBy`     INT NULL,
                `createdAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `updatedAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                CONSTRAINT fk_invoices_user FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // ── v10: Shared drives storage tracking columns ───────────────────────
        $createTable('shared_drives', "
            CREATE TABLE IF NOT EXISTS `shared_drives` (
                `id`                 VARCHAR(64)     NOT NULL PRIMARY KEY,
                `name`               VARCHAR(255)    NOT NULL,
                `creator_email`      VARCHAR(255)    DEFAULT NULL,
                `domain`             VARCHAR(255)    DEFAULT NULL,
                `member_count`       INT UNSIGNED    NOT NULL DEFAULT 0,
                `members_json`       MEDIUMTEXT      DEFAULT NULL,
                `storage_mb`         BIGINT UNSIGNED NOT NULL DEFAULT 0,
                `storage_bytes`      BIGINT UNSIGNED NOT NULL DEFAULT 0,
                `status`             VARCHAR(32)     DEFAULT 'active',
                `storage_checked_at` DATETIME        DEFAULT NULL,
                `created_at`         DATETIME        DEFAULT NULL,
                `last_synced_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
        $addCol('shared_drives', 'storage_bytes',      'BIGINT UNSIGNED NOT NULL DEFAULT 0');
        $addCol('shared_drives', 'status',             "VARCHAR(32) DEFAULT 'active'");
        $addCol('shared_drives', 'storage_checked_at', 'DATETIME DEFAULT NULL');

        Logger::info('[Internal/Migration] v4 completed: ' . json_encode($results));
        http_response_code(200);
        header('Content-Type: application/json');
        echo json_encode(['success' => true, 'results' => $results]);
        exit;
    }

    public function runRenewals(Request $req): void
    {
        $this->authenticate();

        $now      = date('Y-m-d H:i:s');
        $today    = date('Y-m-d');
        $in7days  = date('Y-m-d H:i:s', strtotime('+7 days'));
        $in30days = date('Y-m-d H:i:s', strtotime('+30 days'));

        $stats = ['charged' => 0, 'failed' => 0, 'suspended' => 0, 'reminders_30' => 0, 'reminders_7' => 0];

        Logger::info('[Internal/Renewals] Started at ' . $now);

        if ($today <= '2026-12-30') {
            $stats['paused'] = true;
            Logger::info('[Internal/Renewals] Automated renewals and reminder emails are paused until after 2026-12-30.');
        } else {

        // ── 1. Auto-renew: charge mandates due within 7 days ─────────────────
        $autoRenewDue = Database::query(
            'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice,
                    p.monthlyPrice, p.priceQuarterlyINR, p.id AS planId
               FROM `Workspace` w
               JOIN `User`      u ON u.id = w.userId
               JOIN `Plan`      p ON p.id = w.planId
              WHERE w.autoRenew   = 1
                AND w.mandateId   IS NOT NULL
                AND w.mandateId   NOT LIKE \'SESSION:%\'
                AND w.status      = \'ACTIVE\'
                AND w.renewalDate > \'2026-12-30 23:59:59\'
                AND w.renewalDate <= :in7
                AND (w.graceExpiry IS NULL OR w.graceExpiry > :now)
                AND u.deletedAt IS NULL
                AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
            [':in7' => $in7days, ':now' => $now]
        );

        Logger::info('[Internal/Renewals] Auto-renew candidates: ' . count($autoRenewDue));

        foreach ($autoRenewDue as $ws) {
            $userId        = (int) $ws['userId'];
            $workspaceId   = (int) $ws['id'];
            $mandateId     = $ws['mandateId'];
            $billingPeriod = strtolower((string) ($ws['billingPeriod'] ?? 'yearly'));

            if ($billingPeriod === 'monthly') {
                $amount = (float) ($ws['monthlyPrice'] ?? round((float) $ws['planPrice'] / 12, 2));
                $periodExpr = '+1 month';
            } elseif ($billingPeriod === 'quarterly') {
                $monthly = (float) ($ws['monthlyPrice'] ?? round((float) $ws['planPrice'] / 12, 2));
                $amount = (float) ($ws['priceQuarterlyINR'] ?? round($monthly * 3 * 0.9, 2));
                $periodExpr = '+3 months';
            } else {
                $amount = (float) $ws['planPrice'];
                $periodExpr = '+1 year';
            }

            $referenceNumber = 'WMD-RNW-' . strtoupper(bin2hex(random_bytes(4)));
            $description     = "WebMyDrive renewal — {$ws['planName']}";

            Logger::info("[Internal/Renewals] Charging mandate for workspace={$workspaceId} user={$userId} amount={$amount}");

            $result = ZohoMandateService::chargeMandate($mandateId, $amount, $referenceNumber, $description);

            if ($result['success']) {
                $newRenewal  = date('Y-m-d H:i:s', strtotime($periodExpr, strtotime($ws['renewalDate'])));

                Database::execute(
                    'UPDATE `Workspace` SET renewalDate=:rd, graceExpiry=NULL, updatedAt=:now WHERE id=:id',
                    [':rd' => $newRenewal, ':now' => $now, ':id' => $workspaceId]
                );

                $baseAmt = round($amount / 1.18, 2);
                $gstAmt  = round($amount - $baseAmt, 2);
                $orderId = Database::insert(
                    'INSERT INTO `Order`
                     (userId, planId, amount, baseAmount, gstAmount, currency, status,
                      orderType, billingPeriod, gatewayTxId, paymentId, createdAt, updatedAt)
                     VALUES (:uid, :pid, :amt, :base, :gst, \'INR\', \'PAID\',
                     \'RENEWAL\', :bp, :ref, :pid2, :now1, :now2)',
                    [
                        ':uid'  => $userId,
                        ':pid'  => $ws['planId'],
                        ':amt'  => $amount,
                        ':base' => $baseAmt,
                        ':gst'  => $gstAmt,
                        ':bp'   => $billingPeriod,
                        ':ref'  => $referenceNumber,
                        ':pid2' => $result['payment_id'],
                        ':now1' => $now,
                        ':now2' => $now,
                    ]
                );

                try {
                    $rnwInvoiceResult = ZohoBooksService::createAndSendInvoice([
                        'planName'        => $ws['planName'],
                        'username'        => explode('@', $ws['email'])[0],
                        'customerName'    => $ws['name'],
                        'customerEmail'   => $ws['email'],
                        'customerPhone'   => '',
                        'companyName'     => '',
                        'gstNumber'       => '',
                        'billingAddress'  => [],
                        'billingPeriod'   => $billingPeriod,
                        'activationDate'  => $today,
                        'renewalDate'     => $newRenewal,
                        'baseAmount'      => $amount,
                        'invoiceNumber'   => ZohoBooksService::allocateNextInvNumber(),
                        'allowAutoNumber' => true,
                        'referenceNumber' => $referenceNumber,
                        'paymentId'       => $result['payment_id'] ?? $referenceNumber,
                        'markPaid'        => true,
                        'orderId'         => $orderId,
                    ]);
                    $rnwInvNumber = $rnwInvoiceResult['invoice_number'] ?? '';
                    if ($rnwInvNumber) {
                        $rnwBaseNet = round($amount / 1.18, 2);
                        $rnwGst     = round($amount - $rnwBaseNet, 2);
                        $rnwDisc    = ZohoFlowHelper::resolveInvoiceDiscountFields(
                            (string) $ws['planName'],
                            $rnwBaseNet,
                            null,
                            0.0,
                            0.0,
                            $billingPeriod
                        );
                        $rnwPayNote = 'Payment ID: ' . ($result['payment_id'] ?? $referenceNumber);
                        Database::insert(
                            "INSERT INTO `invoices`
                             (userId, orderId, invoiceNumber, invoiceDate, renewalDate,
                              planName, baseAmount, gstAmount, totalAmount,
                              discountPercent, rate, discountAmount, taxRate,
                              currency, status, source, notes, createdAt, updatedAt)
                             VALUES
                             (:uid, :oid, :num, :idate, :rdate,
                              :plan, :base, :gst, :total,
                              :dp, :rate, :da, 18.0,
                              'INR', 'PAID', 'SYSTEM', :notes, :now1, :now2)",
                            [
                                ':uid'   => (int) $ws['userId'],
                                ':oid'   => $orderId,
                                ':num'   => $rnwInvNumber,
                                ':idate' => $today,
                                ':rdate' => date('Y-m-d', strtotime($newRenewal)),
                                ':plan'  => $ws['planName'],
                                ':base'  => $rnwBaseNet,
                                ':gst'   => $rnwGst,
                                ':total' => $amount,
                                ':dp'    => $rnwDisc['discountPercent'],
                                ':rate'  => $rnwDisc['rate'],
                                ':da'    => $rnwDisc['discountAmount'],
                                ':notes' => $rnwPayNote,
                                ':now1'  => $now,
                                ':now2'  => $now,
                            ]
                        );
                        Logger::info("[Internal/Renewals] Invoice {$rnwInvNumber} stored locally for orderId={$orderId}");
                    }
                } catch (Throwable $ie) {
                    Logger::error("[Internal/Renewals] Invoice failed workspace={$workspaceId}: " . $ie->getMessage());
                }

                $subject = "Your WebMyDrive subscription has been renewed";
                $body    = "Hi {$ws['name']},\n\nYour WebMyDrive subscription ({$ws['planName']}) has been automatically renewed.\n"
                         . "Amount charged: ₹" . number_format($amount, 2) . "\n"
                         . "Next renewal: " . date('d M Y', strtotime($newRenewal)) . "\n\n"
                         . "Your invoice has been emailed separately.\n\nThank you,\nWebMyDrive Team";
                @mail($ws['email'], $subject, $body, "From: noreply@webmydrive.com");

                Logger::info("[Internal/Renewals] Renewed workspace={$workspaceId} new_renewal={$newRenewal} orderId={$orderId}");
                $stats['charged']++;

            } else {
                // Charge failed — give 3-day internal grace period before suspension (do not mention grace period in email)
                $graceExpiry = date('Y-m-d H:i:s', strtotime('+3 days'));
                Database::execute(
                    'UPDATE `Workspace` SET graceExpiry=:ge, updatedAt=:now WHERE id=:id',
                    [':ge' => $graceExpiry, ':now' => $now, ':id' => $workspaceId]
                );

                $manualLink = SITE_URL . '/user/renew';
                $subject    = "Urgent: Action Required — Your WebMyDrive Subscription Has Expired";
                $body       = "Hi {$ws['name']},\n\nYour WebMyDrive subscription ({$ws['planName']}) has expired. Please renew your subscription immediately to prevent interruption of your Google Workspace storage service and suspension of your account.\n\n"
                            . "Renew your plan now (instant renewal):\n{$manualLink}\n\n"
                            . "If you have already renewed or need assistance, please contact our support team at support@edgecom.co.in.\n\nThank you,\nWebMyDrive Support Team";
                @mail($ws['email'], $subject, $body, "From: noreply@webmydrive.com");

                Logger::error("[Internal/Renewals] Charge failed workspace={$workspaceId}: " . $result['message']);
                $stats['failed']++;
            }
        }

        // ── 1b. Expired manual/active accounts reminder (day 1 overdue) ──────
        // NOTE: Automatic suspension is permanently disabled in renewal automation.
        // Accounts are notified but NEVER automatically suspended.
        $expiredAccounts = Database::query(
            'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice, p.priceYearlyINR, p.priceINR
               FROM `Workspace` w
               JOIN `User` u ON u.id = w.userId
               JOIN `Plan` p ON p.id = w.planId
              WHERE w.status = \'ACTIVE\'
                AND w.renewalDate > \'2026-12-30 23:59:59\'
                AND w.renewalDate <= :now
                AND u.deletedAt IS NULL
                AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
            [':now' => $now]
        );
        foreach ($expiredAccounts as $ewg) {
            $daysOverdue = (int) floor((time() - strtotime($ewg['renewalDate'])) / 86400);
            if ($daysOverdue !== 1) {
                continue;
            }
            $toEmail = SalesEntryService::resolveBillingEmail([
                $ewg['recoveryEmail'] ?? '',
                $ewg['email'] ?? '',
            ]);
            $manualLink = SITE_URL . '/user/renew';
            $amount = (float) (($ewg['priceYearlyINR'] ?? 0) ?: ($ewg['priceINR'] ?? 0) ?: ($ewg['planPrice'] ?? 0));
            if ($toEmail !== '' && class_exists('EmailService')) {
                EmailService::sendRenewalPaymentEmail($toEmail, [
                    'customerName'  => $ewg['name'] ?: 'Customer',
                    'planName'      => $ewg['planName'] ?: 'Cloud Storage',
                    'amount'        => $amount,
                    'paymentLink'   => $manualLink,
                    'paymentStatus' => 'PENDING',
                    'dueDate'       => substr((string) $ewg['renewalDate'], 0, 10),
                ]);
            }
            Logger::info("[Internal/Renewals] Sent urgent renewal reminder for workspace={$ewg['id']}");
        }

        // ── 2. Automatic suspension DISABLED ──────────────────────────────────
        // Per requirement: Renewal automation MUST NOT automatically suspend accounts or Google Workspace.
        // All suspensions must be manually reviewed and initiated by an administrator.
        Logger::info('[Internal/Renewals] Automatic suspension in renewal automation is permanently disabled.');

        // ── 3. Reminder emails for manual-renew users ─────────────────────────
        $manual30 = Database::query(
            'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice, p.priceYearlyINR, p.priceINR
               FROM `Workspace` w
               JOIN `User` u ON u.id = w.userId
               JOIN `Plan` p ON p.id = w.planId
              WHERE w.autoRenew = 0
                AND w.status    = \'ACTIVE\'
                AND w.renewalDate > \'2026-12-30 23:59:59\'
                AND w.renewalDate BETWEEN :now AND :in30
                AND u.deletedAt IS NULL
                AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
            [':now' => $now, ':in30' => $in30days]
        );

        foreach ($manual30 as $ws) {
            $daysLeft = (int) ceil((strtotime($ws['renewalDate']) - time()) / 86400);
            if ($daysLeft === 30) {
                $toEmail = SalesEntryService::resolveBillingEmail([
                    $ws['recoveryEmail'] ?? '',
                    $ws['email'] ?? '',
                ]);
                $renewLink = SITE_URL . '/user/plans';
                $amount = (float) (($ws['priceYearlyINR'] ?? 0) ?: ($ws['priceINR'] ?? 0) ?: ($ws['planPrice'] ?? 0));
                if ($toEmail !== '' && class_exists('EmailService')) {
                    EmailService::sendRenewalPaymentEmail($toEmail, [
                        'customerName'  => $ws['name'] ?: 'Customer',
                        'planName'      => $ws['planName'] ?: 'Cloud Storage',
                        'amount'        => $amount,
                        'paymentLink'   => $renewLink,
                        'paymentStatus' => 'PENDING',
                        'dueDate'       => substr((string) $ws['renewalDate'], 0, 10),
                    ]);
                    $stats['reminders_30']++;
                }
            }
        }

        $manual7 = Database::query(
            'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice, p.priceYearlyINR, p.priceINR
               FROM `Workspace` w
               JOIN `User` u ON u.id = w.userId
               JOIN `Plan` p ON p.id = w.planId
              WHERE w.autoRenew = 0
                AND w.status    = \'ACTIVE\'
                AND w.renewalDate > \'2026-12-30 23:59:59\'
                AND w.renewalDate BETWEEN :now AND :in7
                AND u.deletedAt IS NULL
                AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
            [':now' => $now, ':in7' => $in7days]
        );

        foreach ($manual7 as $ws) {
            $daysLeft = (int) ceil((strtotime($ws['renewalDate']) - time()) / 86400);
            if ($daysLeft !== 7 && $daysLeft !== 1) {
                continue;
            }
            $toEmail = SalesEntryService::resolveBillingEmail([
                $ws['recoveryEmail'] ?? '',
                $ws['email'] ?? '',
            ]);
            $renewLink = SITE_URL . '/user/plans';
            $amount = (float) (($ws['priceYearlyINR'] ?? 0) ?: ($ws['priceINR'] ?? 0) ?: ($ws['planPrice'] ?? 0));
            if ($toEmail !== '' && class_exists('EmailService')) {
                EmailService::sendRenewalPaymentEmail($toEmail, [
                    'customerName'  => $ws['name'] ?: 'Customer',
                    'planName'      => $ws['planName'] ?: 'Cloud Storage',
                    'amount'        => $amount,
                    'paymentLink'   => $renewLink,
                    'paymentStatus' => 'PENDING',
                    'dueDate'       => substr((string) $ws['renewalDate'], 0, 10),
                ]);
                $stats['reminders_7']++;
            }
        }

        } // end if ($today > '2026-12-30')

        // ── Phase 4: Hard-delete GWS accounts past their scheduled date ─────
        $pendingGwsDelete = Database::query(
            'SELECT id, email FROM `User`
             WHERE isDisabled = 1
               AND scheduledGwsDeleteAt IS NOT NULL
               AND scheduledGwsDeleteAt <= :now',
            [':now' => $now]
        );
        $stats['gws_hard_deleted'] = 0;
        foreach ($pendingGwsDelete as $u) {
            GoogleWorkspaceService::deleteUser($u['email']);
            Database::execute(
                'UPDATE `User` SET scheduledGwsDeleteAt = NULL WHERE id = :id',
                [':id' => $u['id']]
            );
            AuditService::log('[Cron] GWS_HARD_DELETE', null, 'cron', ['email' => $u['email']]);
            $stats['gws_hard_deleted']++;
        }

        Logger::info('[Internal/Renewals] Completed. Stats: ' . json_encode($stats));

        http_response_code(200);
        header('Content-Type: application/json');
        echo json_encode(['success' => true, 'stats' => $stats, 'ran_at' => $now]);
        exit;
    }
}
