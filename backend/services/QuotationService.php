<?php
/**
 * QuotationService
 *
 * Auto-quotations for (a) upcoming renewals and (b) pending (gap) years.
 *
 * Flow:
 *   cron → create quote (PENDING_APPROVAL) → email admins → admin clicks Approve
 *        → invoice created (status PENDING, with payment link) → customer emailed
 *        → customer pays from the portal (Zoho Payments) → webhook marks invoice PAID.
 *
 * No invoice exists until an admin approves.
 */

declare(strict_types=1);

class QuotationService
{
    private static bool $schemaChecked = false;

    public const STATUS_PENDING  = 'PENDING_APPROVAL';
    public const STATUS_APPROVED = 'APPROVED';
    public const STATUS_REJECTED = 'REJECTED';

    public const KIND_RENEWAL = 'RENEWAL';
    public const KIND_GAP     = 'PENDING_YEAR';

    /** Earliest year considered for pending-year (gap) detection. */
    private const GAP_FROM_YEAR = 2020;

    public static function ensureSchema(): void
    {
        if (self::$schemaChecked) {
            return;
        }
        self::$schemaChecked = true;

        Database::execute("
            CREATE TABLE IF NOT EXISTS `quotations` (
                `id`           INT AUTO_INCREMENT PRIMARY KEY,
                `quoteNumber`  VARCHAR(50)  NOT NULL,
                `userId`       INT NOT NULL,
                `kind`         VARCHAR(20)  NOT NULL,
                `periodYear`   INT NULL,
                `renewalDate`  DATE NULL,
                `planName`     VARCHAR(255) NULL,
                `baseAmount`   DECIMAL(12,2) NOT NULL DEFAULT 0,
                `gstPercent`   DECIMAL(5,2)  NOT NULL DEFAULT 18,
                `gstAmount`    DECIMAL(12,2) NOT NULL DEFAULT 0,
                `totalAmount`  DECIMAL(12,2) NOT NULL DEFAULT 0,
                `status`       VARCHAR(20)  NOT NULL DEFAULT 'PENDING_APPROVAL',
                `invoiceId`    INT NULL,
                `approvedBy`   INT NULL,
                `approvedAt`   DATETIME NULL,
                `notifiedAt`   DATETIME NULL,
                `createdAt`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY `uq_quote_slot` (`userId`, `kind`, `periodYear`, `renewalDate`),
                KEY `idx_quote_status` (`status`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        // Zoho-style line-item details on quotes (copied from the customer's last recorded invoice)
        $qCols = [
            'quantity' => 'DECIMAL(10,2) NULL', 'rate' => 'DECIMAL(12,2) NULL',
            'discountPercent' => 'DECIMAL(5,2) NULL', 'discountAmount' => 'DECIMAL(12,2) NULL',
            'taxRate' => 'DECIMAL(5,2) NULL', 'invoiceMode' => "VARCHAR(16) NOT NULL DEFAULT 'combined'",
        ];
        foreach ($qCols as $n => $def) {
            if (!Database::queryOne("SHOW COLUMNS FROM `quotations` LIKE '{$n}'")) {
                Database::execute("ALTER TABLE `quotations` ADD COLUMN `{$n}` {$def}");
            }
        }
        $iCols = $qCols + ['discountAmount' => 'DECIMAL(12,2) NULL', 'originalTotalAmount' => 'DECIMAL(12,2) NULL'];
        unset($iCols['discountPercent']); // already exists on invoices
        foreach ($iCols as $n => $def) {
            if (!Database::queryOne("SHOW COLUMNS FROM `invoices` LIKE '{$n}'")) {
                Database::execute("ALTER TABLE `invoices` ADD COLUMN `{$n}` {$def}");
            }
        }

        Database::execute("
            CREATE TABLE IF NOT EXISTS `quotation_items` (
                `id`              INT AUTO_INCREMENT PRIMARY KEY,
                `quotationId`     INT NOT NULL,
                `periodYear`      INT NULL,
                `planName`        VARCHAR(255) NULL,
                `activationDate`  DATE NULL,
                `renewalDate`     DATE NULL,
                `description`     VARCHAR(255) NULL,
                `quantity`        DECIMAL(10,2) NULL,
                `rate`            DECIMAL(12,2) NULL,
                `discountPercent` DECIMAL(5,2) NULL,
                `discountAmount`  DECIMAL(12,2) NULL,
                `baseAmount`      DECIMAL(12,2) NOT NULL DEFAULT 0,
                `gstPercent`      DECIMAL(5,2) NOT NULL DEFAULT 18,
                `gstAmount`       DECIMAL(12,2) NOT NULL DEFAULT 0,
                `totalAmount`     DECIMAL(12,2) NOT NULL DEFAULT 0,
                KEY `idx_qi_quote` (`quotationId`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        if (!Database::queryOne("SHOW COLUMNS FROM `quotation_items` LIKE 'planName'")) {
            Database::execute("ALTER TABLE `quotation_items` ADD COLUMN `planName` VARCHAR(255) NULL AFTER `periodYear`");
        }
        if (!Database::queryOne("SHOW COLUMNS FROM `quotation_items` LIKE 'activationDate'")) {
            Database::execute("ALTER TABLE `quotation_items` ADD COLUMN `activationDate` DATE NULL AFTER `planName`");
        }
        if (!Database::queryOne("SHOW COLUMNS FROM `quotation_items` LIKE 'renewalDate'")) {
            Database::execute("ALTER TABLE `quotation_items` ADD COLUMN `renewalDate` DATE NULL AFTER `activationDate`");
        }
        $pyCol = Database::queryOne("SHOW COLUMNS FROM `quotation_items` LIKE 'periodYear'");
        if ($pyCol && strtoupper((string) ($pyCol['Null'] ?? 'YES')) !== 'YES') {
            Database::execute("ALTER TABLE `quotation_items` MODIFY COLUMN `periodYear` INT NULL");
        }

        $addedFollowupCol = false;
        foreach ([
            'token' => 'VARCHAR(64) NULL',
            'acceptedAt' => 'DATETIME NULL',
            'expiresAt' => 'DATETIME NULL',
            'paymentsSessionId' => 'VARCHAR(128) NULL',
            'payRef' => 'VARCHAR(64) NULL',
            'followupCount' => 'INT NOT NULL DEFAULT 0',
            'lastFollowedUpAt' => 'DATETIME NULL',
            'billingDetails' => 'TEXT NULL',
        ] as $n => $def) {
            if (!Database::queryOne("SHOW COLUMNS FROM `quotations` LIKE '{$n}'")) {
                Database::execute("ALTER TABLE `quotations` ADD COLUMN `{$n}` {$def}");
                if ($n === 'followupCount') {
                    $addedFollowupCol = true;
                }
            }
        }

        if (Database::queryOne("SHOW TABLES LIKE 'UserFollowupNote'")) {
            if (!Database::queryOne("SHOW COLUMNS FROM `UserFollowupNote` LIKE 'quotationId'")) {
                Database::execute("ALTER TABLE `UserFollowupNote` ADD COLUMN `quotationId` INT NULL AFTER `followupId`, ADD INDEX `idx_ufn_quotationId` (`quotationId`)");
            }
        }

        // One-time migration: unlock previously expired unpaid quotations
        $hasAdminConfig = (bool) Database::queryOne("SHOW TABLES LIKE 'AdminConfig'");
        $alreadyUnlocked = $hasAdminConfig
            ? (bool) Database::queryOne("SELECT `key` FROM `AdminConfig` WHERE `key` = 'quotations_expiry_unlocked_v1'")
            : !$addedFollowupCol;
        if (!$alreadyUnlocked) {
            Database::execute(
                "UPDATE `quotations` SET expiresAt = NULL
                  WHERE status IN ('PENDING_APPROVAL','PENDING_ADMIN','APPROVED','ACCEPTED','SENT')
                    AND expiresAt IS NOT NULL AND expiresAt < NOW()"
            );
            if ($hasAdminConfig) {
                Database::execute(
                    "INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES ('quotations_expiry_unlocked_v1', '1', NOW())
                     ON DUPLICATE KEY UPDATE value = '1', updatedAt = NOW()"
                );
            }
        }

        // One-time migration: clear legacy PENDING_APPROVAL quotes so years return to GAP (no Approve step)
        $pendingCleared = $hasAdminConfig
            ? (bool) Database::queryOne("SELECT `key` FROM `AdminConfig` WHERE `key` = 'quotations_pending_cleared_v1'")
            : false;
        if (!$pendingCleared) {
            Database::execute(
                "UPDATE `quotations` SET status = 'REJECTED' WHERE status = 'PENDING_APPROVAL'"
            );
            if ($hasAdminConfig) {
                Database::execute(
                    "INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES ('quotations_pending_cleared_v1', '1', NOW())
                     ON DUPLICATE KEY UPDATE value = '1', updatedAt = NOW()"
                );
            }
        }

        foreach (Database::query("SELECT id FROM `quotations` WHERE token IS NULL OR token = ''") as $r) {
            Database::execute('UPDATE `quotations` SET token = :t WHERE id = :id', [':t' => bin2hex(random_bytes(16)), ':id' => (int) $r['id']]);
        }

        foreach (Database::query('SELECT q.* FROM `quotations` q LEFT JOIN `quotation_items` i ON i.quotationId = q.id WHERE i.id IS NULL') as $q) {
            self::insertItem((int) $q['id'], $q['periodYear'] !== null ? (int) $q['periodYear'] : null,
                self::itemDescription($q['kind'], $q['periodYear'], $q['renewalDate']), [
                    'quantity' => $q['quantity'] ?? 1, 'rate' => $q['rate'], 'discountPercent' => $q['discountPercent'],
                    'discountAmount' => $q['discountAmount'], 'baseAmount' => (float) $q['baseAmount'],
                    'gstPercent' => (float) $q['gstPercent'], 'gstAmount' => (float) $q['gstAmount'], 'totalAmount' => (float) $q['totalAmount'],
                ], $q['planName'] ?? null);
        }

        $col = Database::queryOne("SHOW COLUMNS FROM `invoices` LIKE 'payRef'");
        if (!$col) {
            Database::execute("ALTER TABLE `invoices` ADD COLUMN `payRef` VARCHAR(64) NULL");
        }
        $col = Database::queryOne("SHOW COLUMNS FROM `invoices` LIKE 'quotationId'");
        if (!$col) {
            Database::execute("ALTER TABLE `invoices` ADD COLUMN `quotationId` INT NULL");
        }
    }

    // ── Payment link ──────────────────────────────────────────────────────────

    private static function siteBase(): string
    {
        return defined('SITE_URL') ? rtrim((string) SITE_URL, '/') : 'https://webmydrive.com';
    }

    /** Public quote page: the customer reviews the quotation and clicks Accept. No login needed. */
    public static function quoteLink(string $token): string
    {
        return self::siteBase() . '/quote/' . $token;
    }

    /** Public payment page (UPI QR / cards) for an accepted quotation. No login needed. */
    public static function paymentLink(string $token): string
    {
        return self::siteBase() . '/pay/' . $token;
    }

    // ── Creation ──────────────────────────────────────────────────────────────

    /**
     * Quote for workspaces renewing within $withinDays that are NOT auto-charged by mandate.
     * @return int[] ids of newly created quotes
     */
    public static function createRenewalQuotes(int $withinDays = 30): array
    {
        self::ensureSchema();
        $limit = date('Y-m-d', strtotime("+{$withinDays} days"));
        $today = date('Y-m-d');

        $rows = Database::query(
            'SELECT w.userId, w.renewalDate, w.billingPeriod, w.autoRenew, w.mandateId,
                    p.name AS planName, p.price AS planPrice
               FROM "Workspace" w
               JOIN "User" u ON u.id = w.userId
               JOIN "Plan" p ON p.id = w.planId
              WHERE w.status = \'ACTIVE\'
                AND w.renewalDate IS NOT NULL
                AND DATE(w.renewalDate) BETWEEN :today AND :lim
                AND u.deletedAt IS NULL',
            [':today' => $today, ':lim' => $limit]
        );

        $created = [];
        foreach ($rows as $r) {
            // Auto-renew users with a live mandate are charged by the existing cron.
            if ((int) $r['autoRenew'] === 1 && !empty($r['mandateId']) && strpos((string) $r['mandateId'], 'SESSION:') !== 0) {
                continue;
            }
            if (strtolower((string) ($r['billingPeriod'] ?? 'yearly')) !== 'yearly' || (float) $r['planPrice'] <= 0) {
                continue;
            }
            $total = (float) $r['planPrice'];
            $id = self::insertQuote(
                (int) $r['userId'], self::KIND_RENEWAL, null,
                substr((string) $r['renewalDate'], 0, 10),
                (string) $r['planName'], round($total / 1.18, 2), 18.0
            );
            if ($id) {
                $created[] = $id;
            }
        }
        return $created;
    }

    /**
     * Quote for every uncovered (gap) year of active customers who already have invoices.
     * @return int[] ids of newly created quotes
     */
    public static function createGapQuotes(): array
    {
        self::ensureSchema();
        $currentYear = (int) date('Y');

        $users = Database::query(
            "SELECT u.id AS userId, MAX(i.invoiceDate) AS lastInv
               FROM `User` u
               JOIN `invoices` i ON i.userId = u.id
              WHERE u.deletedAt IS NULL
                AND COALESCE(u.isDisabled, 0) = 0
                AND UPPER(u.role) = 'USER'
                AND UPPER(COALESCE(i.status,'')) NOT IN ('CANCELLED','VOID','REFUNDED','FAILED','PENDING')
              GROUP BY u.id"
        );

        $created = [];
        foreach ($users as $u) {
            $uid = (int) $u['userId'];
            $invoices = Database::query(
                "SELECT invoiceDate, renewalDate, expiryDate, baseAmount, totalAmount
                   FROM `invoices`
                  WHERE userId = :u
                    AND UPPER(COALESCE(status,'')) NOT IN ('CANCELLED','VOID','REFUNDED','FAILED','PENDING')
                  ORDER BY invoiceDate ASC, id ASC",
                [':u' => $uid]
            );
            if (empty($invoices)) {
                continue;
            }

            $covered = [];
            $minYear = $currentYear;
            $lastBase = 0.0;
            foreach ($invoices as $inv) {
                $dYr = (int) substr((string) $inv['invoiceDate'], 0, 4);
                $rStr = (string) ($inv['renewalDate'] ?: ($inv['expiryDate'] ?? ''));
                $rYr = $rStr !== '' ? (int) substr($rStr, 0, 4) : 0;
                if ($dYr > 0) {
                    $minYear = min($minYear, $dYr);
                }
                // Cycle years paid: invoice year .. renewalYear-1 (or just invoice year without renewal)
                $to = ($rYr > $dYr) ? $rYr - 1 : $dYr;
                for ($y = max(1, $dYr); $y <= $to; $y++) {
                    $covered[$y] = true;
                }
                $b = (float) ($inv['baseAmount'] ?? 0);
                if ($b <= 0 && (float) ($inv['totalAmount'] ?? 0) > 0) {
                    $b = round((float) $inv['totalAmount'] / 1.18, 2);
                }
                if ($b > 0) {
                    $lastBase = $b;
                }
            }

            // Only past years are "pending"; the current year is handled by renewal quotes.
            $ws = Database::queryOne(
                'SELECT p.name AS planName, p.price AS planPrice FROM "Workspace" w JOIN "Plan" p ON p.id = w.planId WHERE w.userId = :u ORDER BY w.id DESC LIMIT 1',
                [':u' => $uid]
            );
            $base = $lastBase > 0 ? $lastBase : round(((float) ($ws['planPrice'] ?? 0)) / 1.18, 2);
            if ($base <= 0) {
                continue;
            }
            $planName = (string) ($ws['planName'] ?? 'Cloud Storage');

            for ($y = max(self::GAP_FROM_YEAR, $minYear); $y < $currentYear; $y++) {
                if (isset($covered[$y])) {
                    continue;
                }
                $id = self::insertQuote($uid, self::KIND_GAP, $y, null, $planName, $base, 18.0);
                if ($id) {
                    $created[] = $id;
                }
            }
        }
        return $created;
    }

    /** Run $fn while holding a MySQL named lock so number allocation + insert is atomic across requests. */
    private static function withLock(string $name, callable $fn)
    {
        $row = Database::queryOne('SELECT GET_LOCK(:n, 15) AS got', [':n' => $name]);
        if ((int) ($row['got'] ?? 0) !== 1) {
            throw new RuntimeException('Could not obtain number-series lock, please retry');
        }
        try {
            return $fn();
        } finally {
            Database::queryOne('SELECT RELEASE_LOCK(:n) AS r', [':n' => $name]);
        }
    }

    /**
     * Zoho Books style quote series: QT-<FY>-<6 digit seq> (Indian FY Apr–Mar), e.g. QT-26-27-000012.
     * Strictly sequential per financial year: next = highest existing + 1. Numbers are never reused
     * (rejected quotes keep theirs). Call only while holding the 'wmd_quote_series' lock.
     */
    private static function nextQuoteNumber(): string
    {
        $y = (int) date('Y');
        $start = ((int) date('n') >= 4) ? $y : $y - 1;
        $prefix = sprintf('QT-%02d-%02d-', $start % 100, ($start + 1) % 100);
        $max = 0;
        foreach (Database::query('SELECT quoteNumber FROM `quotations` WHERE quoteNumber LIKE :p', [':p' => $prefix . '%']) as $r) {
            if (preg_match('/^' . preg_quote($prefix, '/') . '(\d+)$/', (string) $r['quoteNumber'], $m)) {
                $max = max($max, (int) $m[1]);
            }
        }
        return $prefix . str_pad((string) ($max + 1), 6, '0', STR_PAD_LEFT);
    }

    /**
     * Resolve the MM-DD anchor from a user's last invoiceDate / renewalDate or Workspace.renewalDate.
     *
     * @param array<string,mixed>|null $lastInvoice
     */
    public static function resolveAnchorMonthDay(int $userId, ?array $lastInvoice = null): string
    {
        if ($lastInvoice === null) {
            $lastInvoice = Database::queryOne(
                "SELECT invoiceDate, renewalDate FROM `invoices`
                  WHERE userId = :u AND COALESCE(totalAmount,0) > 0
                    AND UPPER(COALESCE(status,'')) NOT IN ('CANCELLED','VOID','REFUNDED','FAILED','PENDING')
                  ORDER BY invoiceDate DESC, id DESC LIMIT 1",
                [':u' => $userId]
            );
        }
        $candidates = [
            $lastInvoice['invoiceDate'] ?? null,
            $lastInvoice['renewalDate'] ?? null,
        ];
        foreach ($candidates as $d) {
            if ($d && preg_match('/^\d{4}-(\d{2}-\d{2})/', (string) $d, $m)) {
                return $m[1];
            }
        }
        $ws = Database::queryOne(
            'SELECT renewalDate FROM "Workspace" WHERE userId = :u AND renewalDate IS NOT NULL ORDER BY id DESC LIMIT 1',
            [':u' => $userId]
        );
        if (!empty($ws['renewalDate']) && preg_match('/^\d{4}-(\d{2}-\d{2})/', (string) $ws['renewalDate'], $m)) {
            return $m[1];
        }
        return date('m-d');
    }

    /**
     * Build startDate, renewalDate, and human-readable label for a gap year using the invoice MM-DD anchor.
     *
     * @return array{startDate:string,renewalDate:string,label:string}
     */
    private static function formatGapPeriod(int $year, string $anchorMd): array
    {
        $clamp = static function (int $y, string $md): string {
            if ($md === '02-29' && !checkdate(2, 29, $y)) {
                return sprintf('%04d-02-28', $y);
            }
            return sprintf('%04d-%s', $y, $md);
        };
        $startDate = $clamp($year, $anchorMd);
        $renewalDate = $clamp($year + 1, $anchorMd);
        $startLabel = date('d M Y', strtotime($startDate));
        $endLabel = date('d M Y', strtotime($renewalDate));
        return [
            'startDate'   => $startDate,
            'renewalDate' => $renewalDate,
            'label'       => "{$startLabel} - {$endLabel}",
        ];
    }

    private static function formatGapDescription(string $email, ?int $periodYear, string $anchorMd, string $fallbackPlan = ''): string
    {
        if ($periodYear !== null) {
            $period = self::formatGapPeriod($periodYear, $anchorMd);
            return $email !== '' ? "{$email} · {$period['label']}" : $period['label'];
        }
        return $email !== '' ? $email : $fallbackPlan;
    }

    private static function itemDescription(string $kind, $year, $renewalDate): string
    {
        if ($kind === self::KIND_GAP && $year) {
            $md = ($renewalDate && preg_match('/^\d{4}-(\d{2}-\d{2})/', (string) $renewalDate, $m)) ? $m[1] : date('m-d');
            return self::formatGapPeriod((int) $year, $md)['label'];
        }
        return 'Renewal' . ($renewalDate ? ' due ' . substr((string) $renewalDate, 0, 10) : '');
    }

    /**
     * Resolve canonical billing email for a user: prefer recoveryEmail over @webmydrive.com workspace email.
     *
     * @param array<string,mixed> $user
     */
    public static function canonicalBillingEmail(array $user): string
    {
        $rec = trim((string) ($user['recoveryEmail'] ?? ''));
        if ($rec !== '' && filter_var($rec, FILTER_VALIDATE_EMAIL)) {
            return $rec;
        }
        $disp = trim((string) ($user['displayEmail'] ?? ''));
        if ($disp !== '' && filter_var($disp, FILTER_VALIDATE_EMAIL) && !str_ends_with(strtolower($disp), '@webmydrive.com')) {
            return $disp;
        }
        $email = trim((string) ($user['email'] ?? ''));
        if ($email !== '') {
            return $email;
        }
        return $disp;
    }

    /**
     * Resolve an optional expiry timestamp (Y-m-d H:i:s) from expiresAt or expiresInHours.
     * Returns null (never expires) when omitted or explicitly null.
     *
     * @param array<string,mixed>|null $opts
     * @throws RuntimeException
     */
    public static function resolveExpiresAt(?array $opts): ?string
    {
        if (!$opts) {
            return null;
        }
        if (isset($opts['expiresAt']) && trim((string) $opts['expiresAt']) !== '') {
            $ts = strtotime((string) $opts['expiresAt']);
            if ($ts === false) {
                throw new RuntimeException('Invalid expiresAt datetime');
            }
            return date('Y-m-d H:i:s', $ts);
        }
        if (isset($opts['expiresInHours']) && $opts['expiresInHours'] !== '' && $opts['expiresInHours'] !== null) {
            $h = (float) $opts['expiresInHours'];
            if ($h <= 0) {
                throw new RuntimeException('expiresInHours must be greater than 0');
            }
            return date('Y-m-d H:i:s', time() + (int) round($h * 3600));
        }
        return null;
    }

    private static function normalizeDateYmd(mixed $raw): ?string
    {
        $s = trim((string) ($raw ?? ''));
        if ($s === '') {
            return null;
        }
        if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $s, $m) === 1) {
            $parts = explode('-', $m[1]);
            if (checkdate((int) $parts[1], (int) $parts[2], (int) $parts[0])) {
                return $m[1];
            }
        }
        $ts = strtotime($s);
        return $ts !== false ? date('Y-m-d', $ts) : null;
    }

    /** @param array<string,mixed> $v */
    private static function insertItem(int $quoteId, ?int $year, string $desc, array $v, ?string $planName = null): void
    {
        Database::insert(
            'INSERT INTO `quotation_items`
               (quotationId, periodYear, planName, activationDate, renewalDate, description, quantity, rate, discountPercent, discountAmount, baseAmount, gstPercent, gstAmount, totalAmount)
             VALUES (:q, :y, :pn, :ad, :rd, :d, :qty, :r, :dp, :da, :b, :gp, :ga, :t)',
            [
                ':q' => $quoteId, ':y' => $year, ':pn' => $planName,
                ':ad' => $v['activationDate'] ?? null, ':rd' => $v['renewalDate'] ?? null,
                ':d' => $desc, ':qty' => $v['quantity'] ?? 1, ':r' => $v['rate'] ?? null,
                ':dp' => $v['discountPercent'] ?? null, ':da' => $v['discountAmount'] ?? null,
                ':b' => $v['baseAmount'], ':gp' => $v['gstPercent'], ':ga' => $v['gstAmount'], ':t' => $v['totalAmount'],
            ]
        );
    }

    /** @return array<int,array<string,mixed>> */
    public static function items(int $quoteId): array
    {
        return Database::query('SELECT * FROM `quotation_items` WHERE quotationId = :q ORDER BY periodYear ASC, id ASC', [':q' => $quoteId]);
    }

    /**
     * Preview what a gap quotation will look like for a user + years before creating it.
     * Detects suspiciously low / 99%-promo last invoices so the admin can adjust rate/discount.
     *
     * @param int[] $years
     * @return array<string,mixed>
     * @throws RuntimeException
     */
    public static function previewGapQuote(int $userId, array $years): array
    {
        self::ensureSchema();
        $years = array_values(array_unique(array_map('intval', $years)));
        sort($years);
        if ($userId <= 0 || empty($years)) {
            throw new RuntimeException('Select a customer and at least one year');
        }
        $u = Database::queryOne('SELECT id, name, companyName, email, displayEmail, recoveryEmail FROM `User` WHERE id = :id AND deletedAt IS NULL', [':id' => $userId]);
        if (!$u) {
            throw new RuntimeException('Customer not found');
        }

        $last = Database::queryOne(
            "SELECT * FROM `invoices`
              WHERE userId = :u AND COALESCE(totalAmount,0) > 0
                AND UPPER(COALESCE(status,'')) NOT IN ('CANCELLED','VOID','REFUNDED','FAILED','PENDING')
              ORDER BY invoiceDate DESC, id DESC LIMIT 1",
            [':u' => $userId]
        );
        $ws = Database::queryOne(
            'SELECT p.name AS planName, p.storageGB, p.price AS planPrice, p.priceYearlyINR, p.priceINR
               FROM "Workspace" w JOIN "Plan" p ON p.id = w.planId
              WHERE w.userId = :u ORDER BY w.id DESC LIMIT 1',
            [':u' => $userId]
        );

        $wsPrice = (float) (($ws['priceYearlyINR'] ?? 0) ?: ($ws['priceINR'] ?? 0) ?: ($ws['planPrice'] ?? 0));
        $wsPlan  = ZohoFlowHelper::formatPlanNameWithStorage((string) ($ws['planName'] ?? 'Cloud Storage'), (int) ($ws['storageGB'] ?? 0));

        if ($last) {
            $base    = (float) ($last['baseAmount'] ?? 0);
            $gst     = (float) ($last['gstAmount'] ?? 0);
            $total   = (float) $last['totalAmount'];
            if ($base <= 0) {
                $base = round($total / 1.18, 2);
                $gst  = round($total - $base, 2);
            }
            $discPct = (float) ($last['discountPercent'] ?? 0);
            $rate    = (float) ($last['rate'] ?? 0);
            if ($rate <= 0) {
                $rate = ($discPct > 0 && $discPct < 100) ? round($base / (1 - $discPct / 100), 2) : $base;
            }
            $gstPct  = (float) ($last['taxRate'] ?? 0) ?: ($base > 0 ? round($gst / $base * 100, 2) : 18.0);
            $plan    = ZohoFlowHelper::formatPlanNameWithStorage((string) ($last['planName'] ?: $wsPlan));
        } else {
            // Customers who have never had an invoice are priced at ₹3,000 or ₹4,500 total (incl. 18% GST).
            $total   = (abs(round($wsPrice, 2) - 4500.0) < 0.01) ? 4500.0 : 3000.0;
            $base    = round($total / 1.18, 2);
            $gst     = round($total - $base, 2);
            $rate    = $base;
            $discPct = 0.0;
            $gstPct  = 18.0;
            $plan    = $wsPlan;
        }

        $isPromoSuspicious = ($discPct >= 80) || ($total > 0 && $total < 500);
        $anchorMd = self::resolveAnchorMonthDay($userId, $last ?: []);

        $zohoIds = class_exists('SalesEntryService') ? SalesEntryService::resolveUserZohoIds($userId) : [];
        $booksCustomerId = trim((string) ($zohoIds['zohoBooksCustomerId'] ?? ''));
        $linkedZohoContact = ($booksCustomerId !== '' && class_exists('ZohoBooksService'))
            ? ZohoBooksService::findContactDetails(['booksCustomerId' => $booksCustomerId])
            : null;

        return [
            'userId'             => $userId,
            'customer'           => (string) ($u['companyName'] ?: ($u['name'] ?: $u['email'])),
            'email'              => self::canonicalBillingEmail($u),
            'anchorMonthDay'     => $anchorMd,
            'zohoBooksCustomerId' => $booksCustomerId ?: null,
            'linkedZohoContact'  => $linkedZohoContact,
            'years'              => $years,
            'planName' => $plan,
            'rate'     => round($rate, 2),
            'discountPercent' => round($discPct, 2),
            'gstPercent'      => round($gstPct, 2),
            'baseAmount'      => round($base, 2),
            'gstAmount'       => round($gst, 2),
            'totalAmount'     => round($total, 2),
            'isPromoSuspicious' => $isPromoSuspicious,
            'lastInvoice' => $last ? [
                'invoiceNumber'   => $last['invoiceNumber'],
                'invoiceDate'     => $last['invoiceDate'],
                'renewalDate'     => $last['renewalDate'] ?? null,
                'planName'        => $last['planName'] ?: $wsPlan,
                'baseAmount'      => $last['baseAmount'] ?? null,
                'gstAmount'       => $last['gstAmount'] ?? null,
                'totalAmount'     => $last['totalAmount'],
                'discountPercent' => $last['discountPercent'] ?? 0,
            ] : null,
        ];
    }

    /**
     * Create ONE quotation covering one or MORE pending years for a customer (one line per year).
     * When $autoApprove is true (streamlined 1-click flow), immediately marks APPROVED with 24h expiry.
     *
     * @param int[] $years
     * @param array<string,mixed>|null $overrides optional { planName, rate, discountPercent, gstPercent }
     * @param array<int,array<string,mixed>>|null $items optional manual line items
     * @param array<string,mixed>|null $expiry optional { expiresInHours?: number|null, expiresAt?: string|null }
     * @return array<string,mixed> the quote row (with `items` + `paymentLink` when approved)
     * @throws RuntimeException
     */
    public static function createGapQuote(
        int $userId,
        array $years,
        ?array $overrides = null,
        bool $autoApprove = false,
        int $adminId = 0,
        ?array $items = null,
        ?array $expiry = null,
        string $invoiceMode = 'combined'
    ): array {
        self::ensureSchema();
        $invoiceMode = ($invoiceMode === 'separate') ? 'separate' : 'combined';
        $years = array_values(array_unique(array_map('intval', $years)));
        sort($years);
        if ($userId <= 0) {
            throw new RuntimeException('Select a customer');
        }
        $u = Database::queryOne('SELECT id FROM `User` WHERE id = :id AND deletedAt IS NULL', [':id' => $userId]);
        if (!$u) {
            throw new RuntimeException('Customer not found');
        }

        $hasExplicitExpiry = (is_array($expiry) && (array_key_exists('expiresInHours', $expiry) || array_key_exists('expiresAt', $expiry)))
            || (is_array($overrides) && (array_key_exists('expiresInHours', $overrides) || array_key_exists('expiresAt', $overrides)));
        $defaultExpiresAt = static function (): string {
            $now = time();
            $y = (int) date('Y', $now);
            $m = (int) date('n', $now);
            $d = (int) date('j', $now);
            if ($d > 30) {
                $m++;
                if ($m > 12) {
                    $m = 1;
                    $y++;
                }
            }
            $lastDay = (int) date('t', mktime(0, 0, 0, $m, 1, $y));
            return sprintf('%04d-%02d-%02d 23:59:59', $y, $m, min(30, $lastDay));
        };
        $expiresAt = $autoApprove
            ? self::resolveExpiresAt($hasExplicitExpiry ? ($expiry ?? $overrides) : ['expiresAt' => $defaultExpiresAt()])
            : null;
        $status    = $autoApprove ? self::STATUS_APPROVED : self::STATUS_PENDING;
        $tok       = bin2hex(random_bytes(16));

        // Manual line-items path
        if (is_array($items) && !empty($items)) {
            if (count($items) > 50) {
                throw new RuntimeException('Too many line items');
            }
            $defaultPlan = trim((string) ($overrides['planName'] ?? '')) ?: 'Cloud Storage';
            $normalizedItems = [];
            $itemYears = [];
            $sumBase = 0.0;
            $sumGst = 0.0;
            $sumTot = 0.0;
            $sumDisc = 0.0;
            $email = self::canonicalBillingEmail($u);
            $wsAccountEmail = trim((string) ($u['email'] ?? '')) ?: $email;
            $anchorMd = self::resolveAnchorMonthDay($userId);

            foreach ($items as $it) {
                if (!is_array($it)) {
                    throw new RuntimeException('Invalid line item');
                }
                $itemPlan = ZohoFlowHelper::formatPlanNameWithStorage(trim((string) ($it['planName'] ?? '')) ?: $defaultPlan);
                $rawYear = $it['periodYear'] ?? null;
                $py = ($rawYear !== null && $rawYear !== '') ? (int) $rawYear : null;
                if ($py !== null) {
                    if ($py < self::GAP_FROM_YEAR || $py > (int) date('Y')) {
                        throw new RuntimeException("Invalid year {$py}");
                    }
                    $paid = Database::queryOne(
                        "SELECT id FROM `invoices` WHERE userId = :u AND invoiceNumber != '' AND UPPER(COALESCE(status,'')) = 'PAID'
                           AND COALESCE(YEAR(renewalDate) - 1, YEAR(invoiceDate)) = :y LIMIT 1",
                        [':u' => $userId, ':y' => $py]
                    );
                    if ($paid) {
                        throw new RuntimeException("A paid invoice already covers {$py}");
                    }
                    $dup = Database::queryOne(
                        "SELECT q.quoteNumber FROM `quotation_items` i JOIN `quotations` q ON q.id = i.quotationId
                          WHERE q.userId = :u AND i.periodYear = :y AND q.kind = 'PENDING_YEAR' AND q.status NOT IN ('REJECTED', 'PENDING_APPROVAL') LIMIT 1",
                        [':u' => $userId, ':y' => $py]
                    );
                    if ($dup) {
                        throw new RuntimeException("{$py} is already on quotation {$dup['quoteNumber']}");
                    }
                    $itemYears[] = $py;
                }

                $actDate = self::normalizeDateYmd($it['activationDate'] ?? null);
                $rnwDate = self::normalizeDateYmd($it['renewalDate'] ?? null);
                if ($actDate !== null && $rnwDate !== null && $rnwDate < $actDate) {
                    throw new RuntimeException('Next Renewal Date cannot be before Activation Date');
                }

                $desc = trim((string) ($it['description'] ?? ''));
                if ($desc === '') {
                    if ($actDate !== null && $rnwDate !== null) {
                        $rangeLabel = date('d M Y', strtotime($actDate)) . ' - ' . date('d M Y', strtotime($rnwDate));
                        $desc = $wsAccountEmail !== '' ? "{$wsAccountEmail} · {$rangeLabel}" : $rangeLabel;
                    } else {
                        $desc = self::formatGapDescription($wsAccountEmail, $py, $anchorMd, $itemPlan);
                    }
                }
                $qty = (isset($it['quantity']) && $it['quantity'] !== '' && $it['quantity'] !== null)
                    ? max(0.01, (float) $it['quantity'])
                    : 1.0;
                $rate = max(0.0, (float) ($it['rate'] ?? 0));
                $lineSubtotal = round($rate * $qty, 2);

                $hasDiscAmt = isset($it['discountAmount']) && $it['discountAmount'] !== '' && $it['discountAmount'] !== null;
                $hasDiscPct = isset($it['discountPercent']) && $it['discountPercent'] !== '' && $it['discountPercent'] !== null && (float) $it['discountPercent'] > 0;
                if ($hasDiscAmt && !$hasDiscPct) {
                    $discAmt = round(min($lineSubtotal, max(0.0, (float) $it['discountAmount'])), 2);
                    $discPct = $lineSubtotal > 0 ? round(($discAmt / $lineSubtotal) * 100, 2) : 0.0;
                } else {
                    $discPct = max(0.0, min(100.0, (float) ($it['discountPercent'] ?? 0)));
                    $discAmt = round($lineSubtotal * $discPct / 100, 2);
                }

                $gstPct = (isset($it['gstPercent']) && $it['gstPercent'] !== '' && $it['gstPercent'] !== null)
                    ? max(0.0, min(100.0, (float) $it['gstPercent']))
                    : 18.0;
                $base = round(max(0.0, $lineSubtotal - $discAmt), 2);
                $gst  = round($base * $gstPct / 100, 2);
                $tot  = round($base + $gst, 2);

                $sumBase += $base;
                $sumGst  += $gst;
                $sumTot  += $tot;
                $sumDisc += $discAmt;

                $normalizedItems[] = [
                    'periodYear'      => $py,
                    'planName'        => $itemPlan,
                    'activationDate'  => $actDate,
                    'renewalDate'     => $rnwDate,
                    'description'     => $desc,
                    'quantity'        => $qty,
                    'rate'            => $rate,
                    'discountPercent' => $discPct,
                    'discountAmount'  => $discAmt,
                    'baseAmount'      => $base,
                    'gstPercent'      => $gstPct,
                    'gstAmount'       => $gst,
                    'totalAmount'     => $tot,
                ];
            }

            if ($sumTot <= 0) {
                throw new RuntimeException('Total amount must be greater than 0');
            }

            $headerPlan = $normalizedItems[0]['planName'] ?? $defaultPlan;
            $headerGstPct = $normalizedItems[0]['gstPercent'] ?? 18.0;
            $headerPeriodYear = !empty($itemYears) ? min($itemYears) : null;
            $singleItem = count($normalizedItems) === 1;

            $quoteId = (int) self::withLock('wmd_quote_series', static function () use (
                $userId, $headerPeriodYear, $headerPlan, $sumBase, $headerGstPct, $sumGst, $sumTot, $sumDisc,
                $normalizedItems, $singleItem, $status, $tok, $autoApprove, $adminId, $expiresAt, $invoiceMode
            ): int {
                return Database::insert(
                    'INSERT INTO `quotations`
                       (quoteNumber, token, userId, kind, periodYear, planName, baseAmount, gstPercent, gstAmount, totalAmount, status,
                        quantity, rate, discountPercent, discountAmount, taxRate, invoiceMode, approvedBy, approvedAt, expiresAt)
                     VALUES (:qn, :tok, :u, \'PENDING_YEAR\', :py, :pn, :b, :gp, :ga, :t, :st, :qty, :r, :dp, :da, :tr, :im, :ab, :aa, :ea)',
                    [
                        ':qn'  => self::nextQuoteNumber(),
                        ':tok' => $tok,
                        ':u'   => $userId,
                        ':py'  => $headerPeriodYear,
                        ':pn'  => $headerPlan,
                        ':b'   => round($sumBase, 2),
                        ':gp'  => $headerGstPct,
                        ':ga'  => round($sumGst, 2),
                        ':t'   => round($sumTot, 2),
                        ':st'  => $status,
                        ':qty' => count($normalizedItems),
                        ':r'   => $singleItem ? $normalizedItems[0]['rate'] : null,
                        ':dp'  => $singleItem ? $normalizedItems[0]['discountPercent'] : null,
                        ':da'  => $sumDisc > 0 ? round($sumDisc, 2) : null,
                        ':tr'  => $headerGstPct,
                        ':im'  => $invoiceMode,
                        ':ab'  => $autoApprove && $adminId > 0 ? $adminId : null,
                        ':aa'  => $autoApprove ? date('Y-m-d H:i:s') : null,
                        ':ea'  => $expiresAt,
                    ]
                );
            });

            foreach ($normalizedItems as $ni) {
                self::insertItem($quoteId, $ni['periodYear'], $ni['description'], $ni, $ni['planName']);
            }
            $row = Database::queryOne('SELECT * FROM `quotations` WHERE id = :id', [':id' => $quoteId]) ?? [];
            $row['items'] = self::items($quoteId);
            if ($autoApprove) {
                $row['paymentLink'] = self::paymentLink($tok);
                $row['quoteLink']   = self::quoteLink($tok);
            }
            return $row;
        }

        if (empty($years)) {
            throw new RuntimeException('Select a customer and at least one year');
        }
        if (count($years) > 15) {
            throw new RuntimeException('Too many years selected');
        }
        foreach ($years as $y) {
            if ($y < self::GAP_FROM_YEAR || $y > (int) date('Y')) {
                throw new RuntimeException("Invalid year {$y}");
            }
        }

        foreach ($years as $y) {
            $paid = Database::queryOne(
                "SELECT id FROM `invoices` WHERE userId = :u AND invoiceNumber != '' AND UPPER(COALESCE(status,'')) = 'PAID'
                   AND COALESCE(YEAR(renewalDate) - 1, YEAR(invoiceDate)) = :y LIMIT 1",
                [':u' => $userId, ':y' => $y]
            );
            if ($paid) {
                throw new RuntimeException("A paid invoice already covers {$y}");
            }
            $dup = Database::queryOne(
                "SELECT q.quoteNumber FROM `quotation_items` i JOIN `quotations` q ON q.id = i.quotationId
                  WHERE q.userId = :u AND i.periodYear = :y AND q.kind = 'PENDING_YEAR' AND q.status != 'REJECTED' LIMIT 1",
                [':u' => $userId, ':y' => $y]
            );
            if ($dup) {
                throw new RuntimeException("{$y} is already on quotation {$dup['quoteNumber']}");
            }
        }

        $preview = self::previewGapQuote($userId, $years);
        $hasOverrides = is_array($overrides) && (
            array_key_exists('rate', $overrides) ||
            array_key_exists('discountPercent', $overrides) ||
            array_key_exists('gstPercent', $overrides) ||
            array_key_exists('planName', $overrides)
        );

        if ($hasOverrides) {
            $plan    = trim((string) ($overrides['planName'] ?? $preview['planName'])) ?: $preview['planName'];
            $rate    = max(0.0, (float) ($overrides['rate'] ?? $preview['rate']));
            $discPct = max(0.0, min(100.0, (float) ($overrides['discountPercent'] ?? $preview['discountPercent'])));
            $gstPct  = max(0.0, min(100.0, (float) ($overrides['gstPercent'] ?? $preview['gstPercent'])));
            $discAmt = round($rate * $discPct / 100, 2);
            $base    = round($rate - $discAmt, 2);
            $gst     = round($base * $gstPct / 100, 2);
            $total   = round($base + $gst, 2);
            if ($total <= 0) {
                throw new RuntimeException('Total amount must be greater than 0');
            }
        } else {
            $plan    = $preview['planName'];
            $rate    = $preview['rate'];
            $discPct = $preview['discountPercent'];
            $discAmt = round($rate * $discPct / 100, 2);
            $base    = $preview['baseAmount'];
            $gstPct  = $preview['gstPercent'];
            $gst     = $preview['gstAmount'];
            $total   = $preview['totalAmount'];
        }

        $n = count($years);
        $sumBase = round($base * $n, 2);
        $sumGst  = round($gst * $n, 2);
        $sumTot  = round($total * $n, 2);

        $quoteId = (int) self::withLock('wmd_quote_series', static function () use (
            $userId, $years, $plan, $sumBase, $gstPct, $sumGst, $sumTot, $rate, $discPct, $status, $tok, $autoApprove, $adminId, $expiresAt
        ): int {
            $id = Database::insert(
                'INSERT INTO `quotations`
                   (quoteNumber, token, userId, kind, periodYear, planName, baseAmount, gstPercent, gstAmount, totalAmount, status,
                    quantity, rate, discountPercent, discountAmount, taxRate, approvedBy, approvedAt, expiresAt)
                 VALUES (:qn, :tok, :u, \'PENDING_YEAR\', :py, :pn, :b, :gp, :ga, :t, :st, :qty, :r, :dp, :da, :tr, :ab, :aa, :ea)',
                [
                    ':qn'  => self::nextQuoteNumber(), ':tok' => $tok, ':u' => $userId, ':py' => min($years),
                    ':pn'  => $plan, ':b' => $sumBase, ':gp' => $gstPct, ':ga' => $sumGst, ':t' => $sumTot,
                    ':st'  => $status, ':qty' => count($years), ':r' => $rate, ':dp' => $discPct,
                    ':da'  => null, ':tr' => $gstPct,
                    ':ab'  => $autoApprove && $adminId > 0 ? $adminId : null,
                    ':aa'  => $autoApprove ? date('Y-m-d H:i:s') : null,
                    ':ea'  => $expiresAt,
                ]
            );
            return $id;
        });

        foreach ($years as $y) {
            self::insertItem($quoteId, $y, "Renewal for year {$y}", [
                'quantity' => 1, 'rate' => $rate,
                'discountPercent' => $discPct, 'discountAmount' => $discAmt,
                'baseAmount' => $base, 'gstPercent' => $gstPct, 'gstAmount' => $gst, 'totalAmount' => $total,
            ], $plan);
        }
        $row = Database::queryOne('SELECT * FROM `quotations` WHERE id = :id', [':id' => $quoteId]) ?? [];
        $row['items'] = self::items($quoteId);
        if ($autoApprove) {
            $row['paymentLink'] = self::paymentLink($tok);
            $row['quoteLink']   = self::quoteLink($tok);
        }
        return $row;
    }

    private static function insertQuote(
        int $userId, string $kind, ?int $periodYear, ?string $renewalDate,
        string $planName, float $base, float $gstPct
    ): ?int {
        // Dedupe (MySQL unique keys ignore NULLs, so check manually too)
        $exists = Database::queryOne(
            'SELECT id FROM `quotations`
              WHERE userId = :u AND kind = :k
                AND COALESCE(periodYear, 0) = :py AND COALESCE(renewalDate, \'\') = :rd
                AND status != \'REJECTED\'
              LIMIT 1',
            [':u' => $userId, ':k' => $kind, ':py' => $periodYear ?? 0, ':rd' => $renewalDate ?? '']
        );
        if ($exists) {
            return null;
        }

        $gst   = round($base * $gstPct / 100, 2);
        $total = round($base + $gst, 2);
        return (int) self::withLock('wmd_quote_series', static function () use (
            $userId, $kind, $periodYear, $renewalDate, $planName, $base, $gstPct, $gst, $total
        ): int {
            return Database::insert(
                'INSERT INTO `quotations`
                   (quoteNumber, token, userId, kind, periodYear, renewalDate, planName, baseAmount, gstPercent, gstAmount, totalAmount, status)
                 VALUES (:qn, :tok, :u, :k, :py, :rd, :pn, :b, :gp, :ga, :t, :s)',
                [
                    ':tok' => bin2hex(random_bytes(16)),
                    ':qn' => self::nextQuoteNumber(), ':u' => $userId, ':k' => $kind, ':py' => $periodYear, ':rd' => $renewalDate,
                    ':pn' => $planName, ':b' => $base, ':gp' => $gstPct, ':ga' => $gst, ':t' => $total,
                    ':s'  => self::STATUS_PENDING,
                ]
            );
        });
    }

    // ── Admin notification ────────────────────────────────────────────────────

    /** Admins who may manage invoices (full/limited) — all SUPERADMINs always. */
    public static function approverEmails(): array
    {
        $emails = [];
        try {
            $rows = Database::query(
                "SELECT id, email, UPPER(role) AS role FROM `User`
                  WHERE UPPER(role) IN ('SUPERADMIN','ADMIN') AND (isDisabled = 0 OR isDisabled IS NULL) AND deletedAt IS NULL"
            );
            foreach ($rows as $r) {
                $role = (string) $r['role'];
                $ok = $role === 'SUPERADMIN';
                if (!$ok) {
                    $perms = ConfigService::getEffectiveRolePermissions((int) $r['id'], $role);
                    $ok = in_array(strtolower((string) ($perms['invoices'] ?? 'none')), ['full', 'limited'], true);
                }
                $e = strtolower(trim((string) $r['email']));
                if ($ok && filter_var($e, FILTER_VALIDATE_EMAIL)) {
                    $emails[] = $e;
                }
            }
        } catch (Throwable $e) {
            Logger::warn('[Quotation] approver lookup failed: ' . $e->getMessage());
        }
        if (empty($emails)) {
            $emails = EmailService::getPayoutAdminNotificationEmails();
        }
        return array_values(array_unique($emails));
    }

    /** One digest email covering the given quote ids. */
    public static function notifyAdmins(array $quoteIds): void
    {
        if (empty($quoteIds)) {
            return;
        }
        $in = implode(',', array_map('intval', $quoteIds));
        $rows = Database::query(
            "SELECT q.*, u.name, u.email FROM `quotations` q JOIN `User` u ON u.id = q.userId WHERE q.id IN ($in) ORDER BY q.kind, q.id"
        );
        if (empty($rows)) {
            return;
        }

        $site = defined('SITE_URL') ? rtrim((string) SITE_URL, '/') : 'https://webmydrive.com';
        $link = $site . '/admin/quotations';
        $lines = [];
        $html = '<p>The following auto-generated quotations are waiting for your approval. '
              . 'No invoice is created until you approve.</p>'
              . '<table cellpadding="6" cellspacing="0" border="1" style="border-collapse:collapse;font-size:13px">'
              . '<tr><th>Quote</th><th>Customer</th><th>Type</th><th>Period</th><th align="right">Total (INR)</th></tr>';
        foreach (array_slice($rows, 0, 100) as $q) {
            $period = $q['kind'] === self::KIND_GAP ? 'Year ' . $q['periodYear'] : 'Renewal ' . substr((string) $q['renewalDate'], 0, 10);
            $html .= '<tr><td>' . htmlspecialchars((string) $q['quoteNumber']) . '</td><td>'
                  . htmlspecialchars((string) ($q['name'] ?: $q['email'])) . '</td><td>'
                  . ($q['kind'] === self::KIND_GAP ? 'Pending year' : 'Renewal') . '</td><td>'
                  . htmlspecialchars($period) . '</td><td align="right">' . number_format((float) $q['totalAmount'], 2) . '</td></tr>';
            $lines[] = "{$q['quoteNumber']} | " . ($q['name'] ?: $q['email']) . " | {$period} | INR " . number_format((float) $q['totalAmount'], 2);
        }
        if (count($rows) > 100) {
            $html .= '<tr><td colspan="5">… and ' . (count($rows) - 100) . ' more</td></tr>';
        }
        $html .= '</table><p><a href="' . htmlspecialchars($link) . '" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Review &amp; Approve Quotations</a></p>';
        $plain = "Quotations awaiting approval (" . count($rows) . "):\n" . implode("\n", $lines) . "\n\nReview & approve: $link\n";

        $subject = 'Action needed: ' . count($rows) . ' quotation(s) awaiting approval';
        foreach (self::approverEmails() as $to) {
            try {
                EmailService::send($to, $subject, $html, $plain);
            } catch (Throwable $e) {
                Logger::warn("[Quotation] admin email to {$to} failed: " . $e->getMessage());
            }
        }
        Database::execute("UPDATE `quotations` SET notifiedAt = NOW() WHERE id IN ($in)");
    }

    // ── Approval (no invoice yet — follows the app's existing "invoice after payment" pipeline) ──

    /**
     * Admin approves the quote. NO invoice and NO invoice number are created here: like every other
     * payment in the app, the invoice is generated only once the payment succeeds (see finalizePaid).
     * No email is sent; the admin shares the link and the customer also sees it in the portal.
     *
     * The links expire 24 hours after approval (use resend() to issue fresh ones).
     * @param array<string,mixed>|null $expiry optional { expiresInHours?: number|null, expiresAt?: string|null }
     * @return array{quoteNumber:string,quoteLink:string,paymentLink:string,expiresAt:?string}
     * @throws RuntimeException
     */
    public static function approve(int $quoteId, int $adminId, ?array $expiry = null): array
    {
        self::ensureSchema();
        $q = Database::queryOne('SELECT * FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        if (!$q) {
            throw new RuntimeException('Quotation not found');
        }
        $expiresAt = self::resolveExpiresAt($expiry);
        $claimed = Database::execute(
            "UPDATE `quotations` SET status = 'APPROVED', approvedBy = :a, approvedAt = NOW(),
                    expiresAt = :ea WHERE id = :id AND status = 'PENDING_APPROVAL'",
            [':a' => $adminId, ':ea' => $expiresAt, ':id' => $quoteId]
        );
        if (!$claimed) {
            throw new RuntimeException('Quotation is already ' . strtolower((string) $q['status']));
        }
        $tok = (string) ($q['token'] ?? '');
        $exp = Database::queryOne('SELECT expiresAt FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        return [
            'quoteNumber' => (string) $q['quoteNumber'], 'quoteLink' => self::quoteLink($tok),
            'paymentLink' => self::paymentLink($tok), 'expiresAt' => $exp['expiresAt'] ?? null,
        ];
    }

    /**
     * Issue fresh links (new token, optional expiry; default never expires) for an unpaid, approved quotation.
     *
     * @param array<string,mixed>|null $expiry
     */
    public static function resend(int $quoteId, ?array $expiry = null): array
    {
        self::ensureSchema();
        $tok = bin2hex(random_bytes(16));
        $expiresAt = self::resolveExpiresAt($expiry);
        $ok = Database::execute(
            "UPDATE `quotations` SET token = :t, expiresAt = :ea
              WHERE id = :id AND status IN ('APPROVED','ACCEPTED')",
            [':t' => $tok, ':ea' => $expiresAt, ':id' => $quoteId]
        );
        if (!$ok) {
            throw new RuntimeException('Only approved, unpaid quotations can get a new link');
        }
        $row = Database::queryOne('SELECT status, expiresAt FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        return [
            'quoteLink' => self::quoteLink($tok), 'paymentLink' => self::paymentLink($tok),
            'status' => $row['status'] ?? null, 'expiresAt' => $row['expiresAt'] ?? null,
        ];
    }

    /**
     * Update expiry on an existing quotation.
     *
     * @param array<string,mixed>|null $expiry
     * @return array{id:int,expiresAt:?string}
     */
    public static function updateExpiry(int $quoteId, ?array $expiry = null): array
    {
        self::ensureSchema();
        $q = Database::queryOne('SELECT id, status FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        if (!$q) {
            throw new RuntimeException('Quotation not found');
        }
        if (in_array((string) $q['status'], ['PAID', 'REJECTED'], true)) {
            throw new RuntimeException('Cannot update expiry for a ' . strtolower((string) $q['status']) . ' quotation');
        }
        $expiresAt = self::resolveExpiresAt($expiry);
        Database::execute('UPDATE `quotations` SET expiresAt = :ea WHERE id = :id', [
            ':ea' => $expiresAt,
            ':id' => $quoteId,
        ]);
        return ['id' => $quoteId, 'expiresAt' => $expiresAt];
    }

    /**
     * Log a follow-up for a quotation (increments followupCount, sets lastFollowedUpAt, inserts UserFollowupNote).
     *
     * @return array{id:int,followupCount:int,lastFollowedUpAt:?string}
     */
    public static function logFollowup(
        int $quoteId,
        string $channel,
        string $message = '',
        int $adminId = 0,
        string $adminName = 'Admin'
    ): array {
        self::ensureSchema();
        $q = Database::queryOne('SELECT id, userId, quoteNumber FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        if (!$q) {
            throw new RuntimeException('Quotation not found');
        }
        Database::execute(
            'UPDATE `quotations` SET followupCount = COALESCE(followupCount, 0) + 1, lastFollowedUpAt = NOW() WHERE id = :id',
            [':id' => $quoteId]
        );
        if (Database::queryOne("SHOW TABLES LIKE 'UserFollowupNote'")) {
            $noteText = $message !== ''
                ? $message
                : ('Follow-up sent via ' . strtoupper($channel) . ' for quotation ' . $q['quoteNumber']);
            Database::insert(
                'INSERT INTO `UserFollowupNote` (followupId, quotationId, userId, adminId, adminName, note, status, contactMethod, createdAt)
                 VALUES (NULL, :qid, :uid, :aid, :an, :note, :st, :cm, NOW())',
                [
                    ':qid'  => $quoteId,
                    ':uid'  => (int) $q['userId'],
                    ':aid'  => $adminId ?: null,
                    ':an'   => $adminName,
                    ':note' => $noteText,
                    ':st'   => 'QUOTATION_FOLLOWUP',
                    ':cm'   => $channel,
                ]
            );
        }
        $row = Database::queryOne('SELECT followupCount, lastFollowedUpAt FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        return [
            'id'               => $quoteId,
            'followupCount'    => (int) ($row['followupCount'] ?? 0),
            'lastFollowedUpAt' => $row['lastFollowedUpAt'] ?? null,
        ];
    }

    /**
     * Send the branded WebMyDrive renewal payment email for an unpaid quotation.
     */
    public static function sendPaymentLinkEmail(int $quoteId, bool $isPreviouslyGenerated = false): bool
    {
        self::ensureSchema();
        $q = Database::queryOne('SELECT * FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        if (!$q) {
            throw new RuntimeException('Quotation not found');
        }
        if (strtoupper((string) ($q['status'] ?? '')) === 'PAID') {
            return false;
        }
        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => (int) $q['userId']]) ?: [];
        $toEmail = self::canonicalBillingEmail($user);
        if ($toEmail === '') {
            return false;
        }
        $customerName = trim((string) (($user['companyName'] ?? '') ?: ($user['name'] ?? '') ?: $toEmail));
        $planName = trim((string) ($q['planName'] ?? '')) ?: 'Cloud Storage';
        $dueDate = !empty($q['renewalDate']) ? substr((string) $q['renewalDate'], 0, 10) : null;
        if (!$dueDate && !empty($q['periodYear'])) {
            $anchorMd = self::resolveAnchorMonthDay((int) $q['userId']);
            $dueDate = ((int) $q['periodYear']) . '-' . $anchorMd;
        }
        return EmailService::sendRenewalPaymentEmail($toEmail, [
            'customerName'          => $customerName,
            'planName'              => $planName,
            'amount'                => (float) ($q['totalAmount'] ?? 0),
            'paymentLink'           => self::paymentLink((string) $q['token']),
            'paymentStatus'         => (string) ($q['status'] ?? 'PENDING'),
            'dueDate'               => $dueDate,
            'isPreviouslyGenerated' => $isPreviouslyGenerated,
        ]);
    }

    /** Customer accepts the approved quotation via the public link. Idempotent. */
    public static function accept(string $token): ?array
    {
        self::ensureSchema();
        if (!preg_match('/^[a-f0-9]{32}$/', $token)) {
            return null;
        }
        Database::execute(
            "UPDATE `quotations` SET status = 'ACCEPTED', acceptedAt = NOW() WHERE token = :t AND status = 'APPROVED'",
            [':t' => $token]
        );
        return Database::queryOne('SELECT * FROM `quotations` WHERE token = :t', [':t' => $token]);
    }

    public static function reject(int $quoteId, int $adminId): void
    {
        self::ensureSchema();
        $ok = Database::execute(
            "UPDATE `quotations` SET status = 'REJECTED', approvedBy = :a, approvedAt = NOW() WHERE id = :id AND status IN ('PENDING_APPROVAL', 'PENDING_ADMIN', 'APPROVED', 'ACCEPTED', 'SENT')",
            [':a' => $adminId, ':id' => $quoteId]
        );
        if (!$ok) {
            throw new RuntimeException('Quotation not found or already processed');
        }
    }

    // ── Payment completion → existing Order → SalesEntry (Creator) → Zoho Books → invoices pipeline ──

    /**
     * Runs once per approved quote when payment is confirmed (Zoho webhook, or admin "record payment").
     * Mirrors PaymentController::handleRenewalPaymentSucceeded:
     *   Order(PAID) → next INV-* number → SalesEntry/Creator → Zoho Books invoice → `invoices` row (PAID, SYSTEM).
     * Idempotent: only the first caller wins the APPROVED → PAID claim.
     */
    public static function finalizePaid(int $quoteId, string $paymentId): ?array
    {
        self::ensureSchema();
        $q = Database::queryOne('SELECT * FROM `quotations` WHERE id = :id', [':id' => $quoteId]);
        if (!$q) {
            return null;
        }
        $claimed = Database::execute(
            "UPDATE `quotations` SET status = 'PAID' WHERE id = :id AND status IN ('APPROVED','ACCEPTED')",
            [':id' => $quoteId]
        );
        if (!$claimed) {
            return null; // already processed (or not approved)
        }

        $userId = (int) $q['userId'];
        $now = date('Y-m-d H:i:s');
        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]) ?: [];
        $ws = Database::queryOne('SELECT planId FROM "Workspace" WHERE userId = :u ORDER BY id DESC LIMIT 1', [':u' => $userId]);
        $planId = (int) ($ws['planId'] ?? 0);
        $items = self::items($quoteId);
        if (empty($items)) {
            Database::execute("UPDATE `quotations` SET status = :s WHERE id = :id", [':s' => $q['status'], ':id' => $quoteId]);
            throw new RuntimeException('Quotation has no line items');
        }

        $total = (float) $q['totalAmount'];
        $base  = (float) $q['baseAmount'];
        $gst   = (float) $q['gstAmount'];
        $reference = 'WMD-QPAY-' . $quoteId;
        $planName = ZohoFlowHelper::formatPlanNameWithStorage((string) ($q['planName'] ?: 'Cloud Storage'));

        $anchorMd = self::resolveAnchorMonthDay($userId);
        // Renewal date each line buys (null for standalone manual items with no periodYear and no explicit renewalDate)
        $renewalFor = static function (array $it) use ($q, $anchorMd): ?string {
            if (!empty($it['renewalDate'])) {
                return substr((string) $it['renewalDate'], 0, 10);
            }
            if ($q['kind'] === self::KIND_RENEWAL && !empty($q['renewalDate'])) {
                return date('Y-m-d', strtotime('+1 year', strtotime((string) $q['renewalDate'])));
            }
            if ($it['periodYear'] === null || $it['periodYear'] === '') {
                return null;
            }
            return self::formatGapPeriod((int) $it['periodYear'], $anchorMd)['renewalDate'];
        };
        $lastRenewal = null;
        foreach ($items as $it) {
            $r = $renewalFor($it);
            if ($r !== null) {
                $lastRenewal = $r;
            }
        }

        try {
            // 1. Order (PAID) — one order for the whole quotation
            $orderId = Database::insert(
                'INSERT INTO `Order` (userId, planId, amount, baseAmount, gstAmount, currency, status, orderType, billingPeriod,
                                      gatewayTxId, paymentId, createdAt, updatedAt)
                 VALUES (:u, :p, :amt, :b, :g, \'INR\', \'PAID\', :ot, \'yearly\', :ref, :pid, :n1, :n2)',
                [
                    ':u' => $userId, ':p' => $planId ?: null, ':amt' => $total, ':b' => $base, ':g' => $gst,
                    ':ot' => $q['kind'] === self::KIND_RENEWAL ? 'RENEWAL' : 'RENEWAL_ARREARS',
                    ':ref' => $reference, ':pid' => $paymentId, ':n1' => $now, ':n2' => $now,
                ]
            );
        } catch (Throwable $e) {
            Database::execute("UPDATE `quotations` SET status = :s WHERE id = :id", [':s' => $q['status'], ':id' => $quoteId]);
            Logger::error('[Quotation] Order insert failed, rolled back claim: ' . $e->getMessage());
            throw new RuntimeException('Could not record the order: ' . $e->getMessage());
        }

        $savedBd = !empty($q['billingDetails']) ? (json_decode((string) $q['billingDetails'], true) ?: []) : [];
        if (!is_array($savedBd)) {
            $savedBd = [];
        }
        $hasCustomBilling = !empty($savedBd['name']) || !empty($savedBd['companyName']) || !empty($savedBd['gstNumber']);

        $email = (!empty($savedBd['email']) && filter_var((string) $savedBd['email'], FILTER_VALIDATE_EMAIL))
            ? trim((string) $savedBd['email'])
            : self::canonicalBillingEmail($user);
        $custName = ZohoFlowHelper::resolveCustomerName(
            [
                (string) ($savedBd['name'] ?? ''),
                (string) ($savedBd['companyName'] ?? ''),
                (string) ($user['name'] ?? ''),
                (string) ($user['companyName'] ?? ''),
            ],
            $email
        );
        // Pull company/GST/billing address from latest completed checkout if available (same as onboarding)
        $lastCheckout = Database::queryOne(
            "SELECT customerPhone, checkoutMeta FROM `PendingCheckout` WHERE createdUserId = :u ORDER BY id DESC LIMIT 1",
            [':u' => $userId]
        );
        $coMeta = !empty($lastCheckout['checkoutMeta']) ? (json_decode((string) $lastCheckout['checkoutMeta'], true) ?: []) : [];
        $companyName = $hasCustomBilling
            ? trim((string) ($savedBd['companyName'] ?? ''))
            : (string) (($user['companyName'] ?? '') ?: ($coMeta['companyName'] ?? ''));
        $gstNumber = trim((string) (($savedBd['gstNumber'] ?? '') ?: ($coMeta['gstNumber'] ?? '')));
        $savedAddrHasAny = !empty($savedBd['address']) || !empty($savedBd['city']) || !empty($savedBd['state']) || !empty($savedBd['zipCode']);
        $billingAddr = $savedAddrHasAny
            ? [
                'address' => trim((string) ($savedBd['address'] ?? '')),
                'city'    => trim((string) ($savedBd['city'] ?? '')),
                'state'   => trim((string) ($savedBd['state'] ?? '')),
                'zipCode' => trim((string) ($savedBd['zipCode'] ?? '')),
                'country' => trim((string) ($savedBd['country'] ?? 'India')) ?: 'India',
            ]
            : (is_array($coMeta['billingAddress'] ?? null) ? $coMeta['billingAddress'] : []);
        $custPhone   = trim((string) (($savedBd['phone'] ?? '') ?: ($user['phone'] ?? '') ?: ($lastCheckout['customerPhone'] ?? '')));

        $first = $items[0];
        $rate0 = (float) ($first['rate'] ?? 0) ?: (float) $first['baseAmount'];

        // Zoho line items: one per line, matching standard Zoho Books invoice description (Username, Activation Date, Renewal Type, Next Renewal Date)
        $booksItems = [];
        $wsUsername = (string) (($user['email'] ?? '') ?: $email);
        foreach ($items as $it) {
            $itemPlan = ZohoFlowHelper::formatPlanNameWithStorage(trim((string) ($it['planName'] ?? '')) ?: $planName);
            $r = (float) ($it['rate'] ?? 0) ?: (float) $it['baseAmount'];
            $dp = (float) ($it['discountPercent'] ?? 0);
            $da = ($it['discountAmount'] !== null && $it['discountAmount'] !== '') ? (float) $it['discountAmount'] : round($r * $dp / 100, 2);
            $rDate = $renewalFor($it);
            $actDate = !empty($it['activationDate'])
                ? substr((string) $it['activationDate'], 0, 10)
                : (($it['periodYear'] !== null && $it['periodYear'] !== '')
                    ? self::formatGapPeriod((int) $it['periodYear'], $anchorMd)['startDate']
                    : date('Y-m-d', strtotime($now)));
            $lines = [
                'Username: ' . $wsUsername,
                'Activation Date: ' . date('d-M-Y', strtotime($actDate)),
                'Renewal Type: Yearly',
            ];
            if ($rDate !== null) {
                $lines[] = 'Next Renewal Date: ' . date('d-M-Y', strtotime($rDate));
            }
            $customDesc = trim((string) ($it['description'] ?? ''));
            if ($customDesc !== '' && stripos($customDesc, $wsUsername) === false && stripos($customDesc, $email) === false) {
                $lines[] = $customDesc;
            }
            $desc = implode("\n", $lines);
            $booksItems[] = [
                'planName' => $itemPlan, 'description' => $desc,
                'planRate' => $r, 'quantity' => (float) ($it['quantity'] ?? 1) ?: 1,
                'discountPercent' => $dp / 100, 'discountAmount' => $da,
            ];
        }

        // 2–5 under one lock so the INV-* series is never duplicated
        $invoiceNo = '';
        $firstInvoiceId = 0;
        self::withLock('wmd_invoice_series', function () use (
            &$invoiceNo, &$firstInvoiceId, $q, $items, $orderId, $userId, $user, $email, $custName, $planName, $booksItems,
            $rate0, $total, $reference, $paymentId, $renewalFor, $lastRenewal, $now, $quoteId
        ): void {
            $invoiceNo = ZohoBooksService::allocateNextInvNumber();

            // SalesEntry → Zoho Creator
            $salesEntry = null;
            try {
                $salesEntry = SalesEntryService::syncForOrder($orderId, [
                    'planName' => $planName, 'customerEmail' => $email, 'customerName' => $custName,
                    'customerPhone' => $custPhone, 'companyName' => $companyName,
                    'gstNumber' => $gstNumber, 'billingAddress' => $billingAddr,
                    'planRate' => $rate0, 'discountPercent' => (float) ($items[0]['discountPercent'] ?? 0) / 100,
                    'discountAmount' => (float) ($items[0]['discountAmount'] ?? 0),
                    'invoiceNumber' => $invoiceNo, 'paymentId' => $reference, 'amount' => $total,
                ]);
                if (!empty($salesEntry['entryNumber']) && str_starts_with((string) $salesEntry['entryNumber'], 'INV-')) {
                    $invoiceNo = (string) $salesEntry['entryNumber'];
                }
            } catch (Throwable $e) {
                Logger::error("[Quotation] SalesEntry failed for order {$orderId}: " . $e->getMessage());
            }

            // Zoho Books invoice (same guards as the renewal pipeline)
            $isSeparate = (($q['invoiceMode'] ?? 'combined') === 'separate') && count($items) > 1;
            $booksReady = false;
            $booksCustomerId = '';
            if (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED) {
                $creatorRequired = defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED;
                $booksReady = is_array($salesEntry)
                    && ($salesEntry['status'] ?? '') !== 'CREATOR_FAILED'
                    && (!$creatorRequired || !SalesEntryService::isSimulatedCreatorId($salesEntry['creatorRecordId'] ?? null));
                if ($booksReady) {
                    $seDetails = !empty($salesEntry['details']) ? (json_decode((string) $salesEntry['details'], true) ?: []) : [];
                    $booksCustomerId = $hasCustomBilling ? '' : (string) ($seDetails['booksCustomerId'] ?? '');
                } else {
                    Logger::error("[Quotation] Zoho Books skipped for order {$orderId}: SalesEntry not ready");
                }
            }

            if ($isSeparate) {
                $createdInvNos = [];
                $firstBooksInvId = '';
                $baseInvNo = $invoiceNo;
                foreach ($items as $idx => $it) {
                    $itemPlan = ZohoFlowHelper::formatPlanNameWithStorage(trim((string) ($it['planName'] ?? '')) ?: $planName);
                    $itemRate = (float) ($it['rate'] ?? 0) ?: (float) $it['baseAmount'];
                    $itemActivation = !empty($it['activationDate'])
                        ? substr((string) $it['activationDate'], 0, 10)
                        : $now;
                    $itemRenewal = $renewalFor($it);
                    $itemInvNo = $baseInvNo !== '' ? ($baseInvNo . '-' . ($idx + 1)) : ('WMD-Q-' . $quoteId . '-' . ($idx + 1));
                    $itemBooksInvId = '';
                    if ($booksReady) {
                        try {
                            $res = ZohoBooksService::createAndSendInvoice([
                                'planName' => $itemPlan, 'username' => (string) ($user['email'] ?? ''),
                                'customerName' => $custName, 'customerEmail' => $email,
                                'customerPhone' => $custPhone, 'companyName' => $companyName,
                                'gstNumber' => $gstNumber, 'billingAddress' => $billingAddr,
                                'booksCustomerId' => $booksCustomerId,
                                'billingPeriod' => 'yearly', 'activationDate' => $itemActivation, 'renewalDate' => $itemRenewal,
                                'planRate' => $itemRate, 'baseAmount' => (float) $it['totalAmount'],
                                'items' => [$booksItems[$idx]],
                                'invoiceNumber' => $itemInvNo, 'referenceNumber' => $reference . '-' . ($idx + 1), 'orderId' => $orderId,
                                'dueDate' => date('Y-m-d'), 'markPaid' => true, 'paymentId' => $paymentId,
                                'customBilling' => $hasCustomBilling,
                            ]);
                            if (!empty($res['invoice_number'])) {
                                $itemInvNo = (string) $res['invoice_number'];
                            }
                            $itemBooksInvId = (string) ($res['invoice_id'] ?? '');
                        } catch (Throwable $e) {
                            Logger::error("[Quotation] Zoho Books separate invoice failed for order {$orderId} item {$idx}: " . $e->getMessage());
                        }
                    }
                    $discFields = ZohoFlowHelper::resolveInvoiceDiscountFields(
                        $itemPlan,
                        (float) $it['baseAmount'],
                        $it['discountPercent'] ?? null,
                        (float) ($it['discountAmount'] ?? 0),
                        (float) ($it['rate'] ?? 0),
                        'yearly'
                    );
                    $rid = Database::insert(
                        "INSERT INTO `invoices`
                           (userId, orderId, invoiceNumber, invoiceDate, paymentDate, renewalDate, planName, itemDetails,
                            baseAmount, gstAmount, totalAmount, discountPercent, quantity, rate, discountAmount, taxRate,
                            currency, status, source, notes, quotationId, createdAt, updatedAt)
                         VALUES (:u, :o, :n, :idate, :pdate, :rdate, :plan, :it,
                                 :b, :g, :t, :dp, :qty, :rate, :da, :tr,
                                 'INR', 'PAID', 'SYSTEM', :notes, :qid, :n1, :n2)",
                        [
                            ':u' => $userId, ':o' => $orderId, ':n' => $itemInvNo,
                            ':idate' => date('Y-m-d'), ':pdate' => date('Y-m-d'), ':rdate' => $itemRenewal,
                            ':plan' => $itemPlan, ':it' => (string) $it['description'],
                            ':b' => $it['baseAmount'], ':g' => $it['gstAmount'], ':t' => $it['totalAmount'],
                            ':dp' => $discFields['discountPercent'], ':qty' => $it['quantity'] ?? null, ':rate' => $discFields['rate'],
                            ':da' => $discFields['discountAmount'], ':tr' => $it['gstPercent'] ?? null,
                            ':notes' => 'Quotation ' . $q['quoteNumber'] . ($paymentId !== '' ? ' | Payment ' . $paymentId : ''),
                            ':qid' => $quoteId, ':n1' => $now, ':n2' => $now,
                        ]
                    );
                    if ($firstInvoiceId === 0) {
                        $firstInvoiceId = $rid;
                    }
                    if ($firstBooksInvId === '' && $itemBooksInvId !== '') {
                        $firstBooksInvId = $itemBooksInvId;
                    }
                    $createdInvNos[] = $itemInvNo;
                }
                $invoiceNo = implode(', ', $createdInvNos);
                if ($invoiceNo !== '') {
                    SalesEntryService::linkBooksInvoice($orderId, $invoiceNo, $firstBooksInvId);
                }
            } else {
                $booksInvId = '';
                if ($booksReady) {
                    try {
                        $res = ZohoBooksService::createAndSendInvoice([
                            'planName' => $planName, 'username' => (string) ($user['email'] ?? ''),
                            'customerName' => $custName, 'customerEmail' => $email,
                            'customerPhone' => $custPhone, 'companyName' => $companyName,
                            'gstNumber' => $gstNumber, 'billingAddress' => $billingAddr,
                            'booksCustomerId' => $booksCustomerId,
                            'billingPeriod' => 'yearly', 'activationDate' => $now, 'renewalDate' => $lastRenewal,
                            'planRate' => $rate0, 'baseAmount' => $total, 'items' => $booksItems,
                            'invoiceNumber' => $invoiceNo, 'referenceNumber' => $reference, 'orderId' => $orderId,
                            'dueDate' => date('Y-m-d'), 'markPaid' => true, 'paymentId' => $paymentId,
                            'customBilling' => $hasCustomBilling,
                        ]);
                        if (!empty($res['invoice_number'])) {
                            $invoiceNo = (string) $res['invoice_number'];
                        }
                        $booksInvId = (string) ($res['invoice_id'] ?? '');
                    } catch (Throwable $e) {
                        Logger::error("[Quotation] Zoho Books invoice failed for order {$orderId}: " . $e->getMessage());
                    }
                }

                // Record in `invoices` like the existing pipeline (PAID / SYSTEM). One row per year line, all under the
                // SAME invoice number and told apart by renewalDate — the same convention the CSV import already uses.
                foreach ($items as $it) {
                    $itemPlan = ZohoFlowHelper::formatPlanNameWithStorage(trim((string) ($it['planName'] ?? '')) ?: $planName);
                    $discFields = ZohoFlowHelper::resolveInvoiceDiscountFields(
                        $itemPlan,
                        (float) $it['baseAmount'],
                        $it['discountPercent'] ?? null,
                        (float) ($it['discountAmount'] ?? 0),
                        (float) ($it['rate'] ?? 0),
                        'yearly'
                    );
                    $rid = Database::insert(
                        "INSERT INTO `invoices`
                           (userId, orderId, invoiceNumber, invoiceDate, paymentDate, renewalDate, planName, itemDetails,
                            baseAmount, gstAmount, totalAmount, discountPercent, quantity, rate, discountAmount, taxRate,
                            currency, status, source, notes, quotationId, createdAt, updatedAt)
                         VALUES (:u, :o, :n, :idate, :pdate, :rdate, :plan, :it,
                                 :b, :g, :t, :dp, :qty, :rate, :da, :tr,
                                 'INR', 'PAID', 'SYSTEM', :notes, :qid, :n1, :n2)",
                        [
                            ':u' => $userId, ':o' => $orderId, ':n' => $invoiceNo,
                            ':idate' => date('Y-m-d'), ':pdate' => date('Y-m-d'), ':rdate' => $renewalFor($it),
                            ':plan' => $itemPlan, ':it' => (string) $it['description'],
                            ':b' => $it['baseAmount'], ':g' => $it['gstAmount'], ':t' => $it['totalAmount'],
                            ':dp' => $discFields['discountPercent'], ':qty' => $it['quantity'] ?? null, ':rate' => $discFields['rate'],
                            ':da' => $discFields['discountAmount'], ':tr' => $it['gstPercent'] ?? null,
                            ':notes' => 'Quotation ' . $q['quoteNumber'] . ($paymentId !== '' ? ' | Payment ' . $paymentId : ''),
                            ':qid' => $quoteId, ':n1' => $now, ':n2' => $now,
                        ]
                    );
                    if ($firstInvoiceId === 0) {
                        $firstInvoiceId = $rid;
                    }
                }
                if ($invoiceNo !== '') {
                    SalesEntryService::linkBooksInvoice($orderId, $invoiceNo, $booksInvId);
                }
            }
        });

        Database::execute('UPDATE `quotations` SET invoiceId = :i WHERE id = :id', [':i' => $firstInvoiceId, ':id' => $quoteId]);

        if ($q['kind'] === self::KIND_RENEWAL && $lastRenewal !== null) {
            CsvHelper::syncWorkspaceRenewalFromInvoices($userId, null, $lastRenewal);
        }
        AuditService::log('QUOTATION_PAID', $userId, null, ['quote' => $q['quoteNumber'], 'invoice' => $invoiceNo, 'orderId' => $orderId, 'years' => count($items)]);

        self::emailInvoiceToCustomer($email, (string) ($user['name'] ?? ''), $invoiceNo, $total, $items);
        return ['invoiceId' => $firstInvoiceId, 'invoiceNumber' => $invoiceNo, 'orderId' => $orderId];
    }

    /**
     * Fetch the real GST Invoice PDF binary for a PAID quotation (Zoho Books first, local PDF fallback).
     * @return array{invoiceNumber:string,pdf:string}|null
     */
    public static function getPaidInvoicePdf(string $token): ?array
    {
        self::ensureSchema();
        if (!preg_match('/^[a-f0-9]{32}$/', $token)) {
            return null;
        }
        $q = Database::queryOne(
            "SELECT q.*, u.name AS userName, u.email AS userEmail, u.displayEmail, u.recoveryEmail, u.companyName
               FROM `quotations` q JOIN `User` u ON u.id = q.userId
              WHERE q.token = :t AND q.status = 'PAID'",
            [':t' => $token]
        );
        if (!$q || empty($q['invoiceId'])) {
            return null;
        }
        $inv = Database::queryOne('SELECT * FROM `invoices` WHERE id = :id', [':id' => (int) $q['invoiceId']]);
        if (!$inv || empty($inv['invoiceNumber'])) {
            return null;
        }
        $invNo = (string) $inv['invoiceNumber'];
        $pdf = null;
        try {
            $pdf = ZohoBooksService::getPdfByInvoiceNumber($invNo);
        } catch (Throwable $e) {
            Logger::warn('[Quotation] Zoho PDF fetch failed, using local fallback: ' . $e->getMessage());
        }
        if (!$pdf && defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED) {
            try {
                $pdf = self::syncMissingPaidZohoInvoice($q, $inv);
            } catch (Throwable $e) {
                Logger::warn('[Quotation] Zoho invoice auto-sync failed: ' . $e->getMessage());
            }
        }
        if (!$pdf) {
            $pdf = InvoicePdfGenerator::generate([
                'invoiceNumber' => $invNo,
                'invoiceDate'   => date('d M Y', strtotime((string) ($inv['invoiceDate'] ?? 'now'))),
                'orderId'       => (int) ($inv['orderId'] ?? 0),
                'customerName'  => (string) ($q['userName'] ?: $q['userEmail']),
                'customerEmail' => self::canonicalBillingEmail([
                    'email' => $q['userEmail'] ?? '',
                    'displayEmail' => $q['displayEmail'] ?? '',
                    'recoveryEmail' => $q['recoveryEmail'] ?? '',
                ]),
                'companyName'   => (string) ($q['companyName'] ?? ''),
                'planName'      => (string) ($q['planName'] ?? 'Cloud Storage'),
                'baseAmount'    => (float) $q['baseAmount'],
                'gstAmount'     => (float) $q['gstAmount'],
                'totalAmount'   => (float) $q['totalAmount'],
            ]);
        }
        return ['invoiceNumber' => $invNo, 'pdf' => $pdf];
    }

    /**
     * Create & mark-paid a missing Zoho Books invoice for an already-PAID quotation (e.g. after a transient Zoho Books error).
     */
    private static function syncMissingPaidZohoInvoice(array $q, array $inv): ?string
    {
        $quoteId = (int) ($q['id'] ?? 0);
        $userId  = (int) ($q['userId'] ?? 0);
        $orderId = (int) ($inv['orderId'] ?? 0);
        $invNo   = (string) ($inv['invoiceNumber'] ?? '');
        if ($quoteId <= 0 || $userId <= 0 || $orderId <= 0 || $invNo === '' || !str_starts_with($invNo, 'INV-')) {
            return null;
        }
        $items = self::items($quoteId);
        if (empty($items)) {
            return null;
        }
        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]) ?: [];
        $order = Database::queryOne('SELECT paymentId, gatewayTxId FROM `Order` WHERE id = :id', [':id' => $orderId]) ?: [];
        $paymentId = (string) ($order['paymentId'] ?? '');
        $reference = (string) (($order['gatewayTxId'] ?? '') ?: ('WMD-QPAY-' . $quoteId));

        $savedBd = !empty($q['billingDetails']) ? (json_decode((string) $q['billingDetails'], true) ?: []) : [];
        if (!is_array($savedBd)) {
            $savedBd = [];
        }
        $hasCustomBilling = !empty($savedBd['name']) || !empty($savedBd['companyName']) || !empty($savedBd['gstNumber']);
        $email = (!empty($savedBd['email']) && filter_var((string) $savedBd['email'], FILTER_VALIDATE_EMAIL))
            ? trim((string) $savedBd['email'])
            : self::canonicalBillingEmail($user);
        $custName = ZohoFlowHelper::resolveCustomerName(
            [
                (string) ($savedBd['name'] ?? ''),
                (string) ($savedBd['companyName'] ?? ''),
                (string) ($user['name'] ?? ''),
                (string) ($user['companyName'] ?? ''),
            ],
            $email
        );
        $companyName = $hasCustomBilling
            ? trim((string) ($savedBd['companyName'] ?? ''))
            : (string) ($user['companyName'] ?? '');
        $gstNumber = trim((string) ($savedBd['gstNumber'] ?? ''));
        $savedAddrHasAny = !empty($savedBd['address']) || !empty($savedBd['city']) || !empty($savedBd['state']) || !empty($savedBd['zipCode']);
        $billingAddr = $savedAddrHasAny ? [
            'address' => trim((string) ($savedBd['address'] ?? '')),
            'city'    => trim((string) ($savedBd['city'] ?? '')),
            'state'   => trim((string) ($savedBd['state'] ?? '')),
            'zipCode' => trim((string) ($savedBd['zipCode'] ?? '')),
            'country' => trim((string) ($savedBd['country'] ?? 'India')) ?: 'India',
        ] : [];
        $custPhone = trim((string) (($savedBd['phone'] ?? '') ?: ($user['phone'] ?? '')));

        $anchorMd = self::resolveAnchorMonthDay($userId);
        $wsUsername = (string) (($user['email'] ?? '') ?: $email);
        $booksItems = [];
        $lastRenewal = null;
        foreach ($items as $it) {
            $r = (float) ($it['rate'] ?? 0) ?: (float) $it['baseAmount'];
            $dp = (float) ($it['discountPercent'] ?? 0);
            $da = ($it['discountAmount'] !== null && $it['discountAmount'] !== '') ? (float) $it['discountAmount'] : round($r * $dp / 100, 2);
            $rDate = !empty($it['renewalDate'])
                ? substr((string) $it['renewalDate'], 0, 10)
                : (($q['kind'] === self::KIND_RENEWAL && !empty($q['renewalDate']))
                    ? date('Y-m-d', strtotime('+1 year', strtotime((string) $q['renewalDate'])))
                    : (($it['periodYear'] !== null && $it['periodYear'] !== '') ? self::formatGapPeriod((int) $it['periodYear'], $anchorMd)['renewalDate'] : null));
            if ($rDate !== null) {
                $lastRenewal = $rDate;
            }
            $startStr = !empty($it['activationDate'])
                ? substr((string) $it['activationDate'], 0, 10)
                : (($it['periodYear'] !== null && $it['periodYear'] !== '') ? self::formatGapPeriod((int) $it['periodYear'], $anchorMd)['startDate'] : date('Y-m-d'));
            $endStr   = $rDate ?: date('Y-m-d', strtotime('+1 year'));
            $itPlanDisplay = ZohoFlowHelper::formatPlanNameWithStorage(trim((string) ($it['planName'] ?? '')) ?: (string) ($q['planName'] ?? 'Cloud Storage'));
            $booksItems[] = [
                'planName' => $itPlanDisplay,
                'description' => "Username: {$wsUsername}\nActivation Date: " . date('d-M-Y', strtotime($startStr))
                    . "\nRenewal Type: Yearly\nNext Renewal Date: " . date('d-M-Y', strtotime($endStr)),
                'planRate' => $r,
                'quantity' => (float) ($it['quantity'] ?? 1) ?: 1,
                'discountPercent' => $dp / 100,
                'discountAmount' => $da,
            ];
        }

        $res = ZohoBooksService::createAndSendInvoice([
            'planName' => ZohoFlowHelper::formatPlanNameWithStorage((string) ($q['planName'] ?? 'Cloud Storage')),
            'username' => $wsUsername,
            'customerName' => $custName,
            'customerEmail' => $email,
            'customerPhone' => $custPhone,
            'companyName' => $companyName,
            'gstNumber' => $gstNumber,
            'billingAddress' => $billingAddr,
            'booksCustomerId' => '',
            'billingPeriod' => 'yearly',
            'activationDate' => (string) ($inv['invoiceDate'] ?? date('Y-m-d')),
            'renewalDate' => $lastRenewal,
            'planRate' => (float) ($items[0]['rate'] ?? 0) ?: (float) ($items[0]['baseAmount'] ?? 0),
            'baseAmount' => (float) $q['totalAmount'],
            'items' => $booksItems,
            'invoiceNumber' => $invNo,
            'referenceNumber' => $reference,
            'orderId' => $orderId,
            'dueDate' => (string) ($inv['invoiceDate'] ?? date('Y-m-d')),
            'markPaid' => true,
            'paymentId' => $paymentId,
            'customBilling' => true,
        ]);
        $booksInvId = (string) ($res['invoice_id'] ?? '');
        if ($booksInvId !== '') {
            SalesEntryService::linkBooksInvoice($orderId, $invNo, $booksInvId);
            return ZohoBooksService::getPdfByInvoiceId($booksInvId);
        }
        return null;
    }

    /** After payment the customer is told their invoice is ready (also downloadable in the portal). */
    private static function emailInvoiceToCustomer(string $to, string $name, string $invoiceNo, float $total, array $items): void
    {
        try {
            if ($to === '') {
                return;
            }
            $site = self::siteBase();
            $years = implode(', ', array_filter(array_map(static fn($i) => $i['periodYear'], $items)));
            $totalFmt = number_format($total, 2);
            $subject = "Payment received — Invoice {$invoiceNo}";
            $html = '<p>Hi ' . htmlspecialchars($name ?: 'there') . ',</p>'
                  . "<p>Thank you — we received your payment of <b>INR {$totalFmt}</b>"
                  . ($years !== '' ? ' for ' . htmlspecialchars($years) : '') . '.</p>'
                  . '<p>Your GST invoice <b>' . htmlspecialchars($invoiceNo) . '</b> is ready. Download it anytime from '
                  . '<a href="' . htmlspecialchars($site . '/user/billing') . '">your WebMyDrive billing page</a>.</p><p>Team WebMyDrive</p>';
            $plain = "Hi {$name},\n\nWe received your payment of INR {$totalFmt}.\nInvoice {$invoiceNo} is ready: {$site}/user/billing\n\nTeam WebMyDrive";
            EmailService::send($to, $subject, $html, $plain);
        } catch (Throwable $e) {
            Logger::warn('[Quotation] invoice email failed: ' . $e->getMessage());
        }
    }
}
