<?php
/**
 * WhatsappAutomationService — Scheduler, idempotency, parameter mapping,
 * manual sending, retries, and webhook status updates for AiSensy WhatsApp.
 */

declare(strict_types=1);

class WhatsappAutomationService
{
    public const DEFAULT_TEMPLATE_NAME   = 'webmydrive_renewal_30_15_day_reminder_utility';
    public const DEFAULT_SUPPORT_DETAILS = '+91 9825027360';
    public const DEFAULT_REACTIVATION_FEE = 500.0;

    private static bool $tablesEnsured = false;

    public static function ensureTables(): void
    {
        if (self::$tablesEnsured) {
            return;
        }
        try {
            Database::execute(
                "CREATE TABLE IF NOT EXISTS `WhatsappSettings` (
                    `id`            INT AUTO_INCREMENT PRIMARY KEY,
                    `isEnabled`     TINYINT(1) NOT NULL DEFAULT 0,
                    `dryRun`        TINYINT(1) NOT NULL DEFAULT 1,
                    `campaignName`  VARCHAR(255) NOT NULL DEFAULT 'webmydrive_renewal_campaign',
                    `templateName`  VARCHAR(255) NOT NULL DEFAULT 'webmydrive_renewal_reminder',
                    `scheduleDays`  VARCHAR(255) NOT NULL DEFAULT '[30,15,7,3,-1]',
                    `dailySendTime` VARCHAR(10) NOT NULL DEFAULT '09:00',
                    `timezone`      VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
                    `updatedBy`     INT NULL,
                    `createdAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updatedAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            );
            Database::execute(
                "CREATE TABLE IF NOT EXISTS `WhatsappReminderSchedule` (
                    `id`               INT AUTO_INCREMENT PRIMARY KEY,
                    `userId`           INT NOT NULL,
                    `workspaceId`      INT NOT NULL,
                    `renewalCycleDate` DATE NOT NULL,
                    `daysBefore`       INT NOT NULL,
                    `status`           VARCHAR(32) NOT NULL DEFAULT 'PENDING',
                    `scheduledFor`     DATE NULL,
                    `sentAt`           DATETIME NULL,
                    `createdAt`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updatedAt`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY `uniq_cycle_reminder` (`workspaceId`, `renewalCycleDate`, `daysBefore`),
                    INDEX `idx_wrs_user` (`userId`),
                    INDEX `idx_wrs_status_sched` (`status`, `scheduledFor`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            );
            Database::execute(
                "CREATE TABLE IF NOT EXISTS `WhatsappMessageLog` (
                    `id`                INT AUTO_INCREMENT PRIMARY KEY,
                    `userId`            INT NOT NULL,
                    `workspaceId`       INT NULL,
                    `reminderId`        INT NULL,
                    `messageType`       VARCHAR(32) NOT NULL DEFAULT 'SCHEDULED_REMINDER',
                    `templateName`      VARCHAR(255) NOT NULL DEFAULT 'webmydrive_renewal_reminder',
                    `destination`       VARCHAR(32) NOT NULL,
                    `templateParams`    TEXT NULL,
                    `status`            VARCHAR(32) NOT NULL DEFAULT 'QUEUED',
                    `retryCount`        INT NOT NULL DEFAULT 0,
                    `apiResponse`       TEXT NULL,
                    `failureReason`     TEXT NULL,
                    `externalMessageId` VARCHAR(255) NULL,
                    `sentAt`            DATETIME NULL,
                    `createdAt`         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    INDEX `idx_wml_user` (`userId`),
                    INDEX `idx_wml_status` (`status`),
                    INDEX `idx_wml_ext` (`externalMessageId`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            );
            Database::execute(
                "CREATE TABLE IF NOT EXISTS `WhatsappSchedulerRun` (
                    `id`              INT AUTO_INCREMENT PRIMARY KEY,
                    `startedAt`       DATETIME NOT NULL,
                    `finishedAt`      DATETIME NULL,
                    `status`          VARCHAR(32) NOT NULL DEFAULT 'RUNNING',
                    `candidatesCount` INT NOT NULL DEFAULT 0,
                    `sentCount`       INT NOT NULL DEFAULT 0,
                    `dryRunCount`     INT NOT NULL DEFAULT 0,
                    `failedCount`     INT NOT NULL DEFAULT 0,
                    `skippedCount`    INT NOT NULL DEFAULT 0,
                    `errorSummary`    TEXT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            );
            $col = Database::queryOne("SHOW COLUMNS FROM `User` LIKE 'whatsappOptIn'");
            if (!$col) {
                Database::execute("ALTER TABLE `User` ADD COLUMN `whatsappOptIn` TINYINT(1) NOT NULL DEFAULT 1");
            }
        } catch (Throwable $e) {
            Logger::warn('[WhatsApp] ensureTables warning: ' . $e->getMessage());
        }
        self::$tablesEnsured = true;
    }

    private static function ensureTimezone(): void
    {
        date_default_timezone_set('Asia/Kolkata');
    }

    public static function getSupportDetails(): string
    {
        if (class_exists('ConfigService')) {
            $cfg = ConfigService::getConfig('WHATSAPP_SUPPORT_DETAILS', ['supportDetails' => self::DEFAULT_SUPPORT_DETAILS]);
            $val = trim((string) ($cfg['supportDetails'] ?? ''));
            if (strpos($val, 'https://webmydrive.com/support') !== false || $val === 'support@webmydrive.com & +91 9825027360') {
                ConfigService::setConfig('WHATSAPP_SUPPORT_DETAILS', ['supportDetails' => self::DEFAULT_SUPPORT_DETAILS]);
                return self::DEFAULT_SUPPORT_DETAILS;
            }
            if ($val !== '') {
                return $val;
            }
        }
        return self::DEFAULT_SUPPORT_DETAILS;
    }

    public static function getReactivationFee(): float
    {
        if (class_exists('ConfigService')) {
            $cfg = ConfigService::getConfig('WHATSAPP_REACTIVATION_FEE', ['reactivationFee' => self::DEFAULT_REACTIVATION_FEE]);
            $val = (float) ($cfg['reactivationFee'] ?? self::DEFAULT_REACTIVATION_FEE);
            if ($val >= 0) {
                return round($val, 2);
            }
        }
        return self::DEFAULT_REACTIVATION_FEE;
    }

    public static function getSettings(): array
    {
        self::ensureTimezone();
        self::ensureTables();
        $row = Database::queryOne('SELECT * FROM `WhatsappSettings` ORDER BY id ASC LIMIT 1');
        if (!$row) {
            Database::execute(
                'INSERT INTO `WhatsappSettings` (isEnabled, dryRun, campaignName, templateName, scheduleDays, dailySendTime, timezone)
                 VALUES (0, 1, :cn, :tn, :sd, :dst, :tz)',
                [
                    ':cn'  => AISENSY_CAMPAIGN_NAME,
                    ':tn'  => self::DEFAULT_TEMPLATE_NAME,
                    ':sd'  => '[30,15,7,3,-1]',
                    ':dst' => '09:00',
                    ':tz'  => 'Asia/Kolkata',
                ]
            );
            $row = Database::queryOne('SELECT * FROM `WhatsappSettings` ORDER BY id ASC LIMIT 1');
        }

        $scheduleDays = json_decode((string) ($row['scheduleDays'] ?? '[30,15,7,3,-1]'), true);
        if (!is_array($scheduleDays)) {
            $scheduleDays = [30, 15, 7, 3, -1];
        }
        $scheduleDays = array_values(array_unique(array_map('intval', $scheduleDays)));
        rsort($scheduleDays);
        if (($scheduleDays === [30, 15, 7, 3, 0] || $scheduleDays === [30, 15, 3, -1]) && !empty($row['id'])) {
            $scheduleDays = [30, 15, 7, 3, -1];
            Database::execute(
                'UPDATE `WhatsappSettings` SET scheduleDays = :sd WHERE id = :id',
                [':sd' => json_encode($scheduleDays), ':id' => (int) $row['id']]
            );
        }

        $envDryRun = defined('AISENSY_DRY_RUN') && AISENSY_DRY_RUN === true;
        $dbDryRun  = (bool) ($row['dryRun'] ?? true);

        return [
            'id'              => (int) ($row['id'] ?? 1),
            'isEnabled'       => (bool) ($row['isEnabled'] ?? false),
            'dryRun'          => $dbDryRun,
            'envDryRun'       => $envDryRun,
            'effectiveDryRun' => $envDryRun || $dbDryRun,
            'campaignName'    => (string) ($row['campaignName'] ?? AISENSY_CAMPAIGN_NAME),
            'templateName'    => (string) ($row['templateName'] ?? self::DEFAULT_TEMPLATE_NAME),
            'scheduleDays'    => $scheduleDays,
            'dailySendTime'   => (string) ($row['dailySendTime'] ?? '09:00'),
            'timezone'        => (string) ($row['timezone'] ?? 'Asia/Kolkata'),
            'supportDetails'  => self::getSupportDetails(),
            'reactivationFee' => self::getReactivationFee(),
            'updatedAt'       => $row['updatedAt'] ?? null,
        ];
    }

    public static function saveSettings(array $data, ?int $adminId = null): array
    {
        self::ensureTimezone();
        $current = self::getSettings();

        $isEnabled = isset($data['isEnabled']) ? ($data['isEnabled'] ? 1 : 0) : ($current['isEnabled'] ? 1 : 0);
        $dryRun    = isset($data['dryRun']) ? ($data['dryRun'] ? 1 : 0) : ($current['dryRun'] ? 1 : 0);

        $campaignName = trim((string) ($data['campaignName'] ?? $current['campaignName']));
        if ($campaignName === '') {
            $campaignName = (string) AISENSY_CAMPAIGN_NAME;
        }

        $templateName = trim((string) ($data['templateName'] ?? $current['templateName']));
        if ($templateName === '') {
            $templateName = self::DEFAULT_TEMPLATE_NAME;
        }

        $scheduleDays = $data['scheduleDays'] ?? $current['scheduleDays'];
        if (is_string($scheduleDays)) {
            $decoded = json_decode($scheduleDays, true);
            $scheduleDays = is_array($decoded)
                ? $decoded
                : array_filter(array_map('trim', explode(',', $scheduleDays)), static fn($v) => $v !== '');
        }
        $cleanDays = [];
        if (is_array($scheduleDays)) {
            foreach ($scheduleDays as $d) {
                if (is_numeric($d)) {
                    $val = (int) $d;
                    if ($val >= -30 && $val <= 365) {
                        $cleanDays[] = $val;
                    }
                }
            }
        }
        $cleanDays = array_values(array_unique($cleanDays));
        rsort($cleanDays);
        if (empty($cleanDays)) {
            $cleanDays = [30, 15, 7, 3, -1];
        }

        if (isset($data['supportDetails']) && class_exists('ConfigService')) {
            $sd = trim((string) $data['supportDetails']);
            ConfigService::setConfig('WHATSAPP_SUPPORT_DETAILS', [
                'supportDetails' => $sd !== '' ? $sd : self::DEFAULT_SUPPORT_DETAILS,
            ]);
        }
        if (isset($data['reactivationFee']) && is_numeric($data['reactivationFee']) && class_exists('ConfigService')) {
            $rf = max(0.0, round((float) $data['reactivationFee'], 2));
            ConfigService::setConfig('WHATSAPP_REACTIVATION_FEE', [
                'reactivationFee' => $rf,
            ]);
        }

        $dailySendTime = trim((string) ($data['dailySendTime'] ?? $current['dailySendTime']));
        if (!preg_match('/^\d{2}:\d{2}$/', $dailySendTime)) {
            $dailySendTime = '09:00';
        }

        Database::execute(
            'UPDATE `WhatsappSettings`
             SET isEnabled = :en, dryRun = :dr, campaignName = :cn, templateName = :tn,
                 scheduleDays = :sd, dailySendTime = :dst, timezone = :tz, updatedBy = :ub
             WHERE id = :id',
            [
                ':en'  => $isEnabled,
                ':dr'  => $dryRun,
                ':cn'  => $campaignName,
                ':tn'  => $templateName,
                ':sd'  => json_encode($cleanDays),
                ':dst' => $dailySendTime,
                ':tz'  => 'Asia/Kolkata',
                ':ub'  => $adminId,
                ':id'  => $current['id'],
            ]
        );

        return self::getSettings();
    }

    public static function formatStorageBytes(mixed $bytes): string
    {
        $b = (float) ($bytes ?? 0);
        if ($b <= 0) {
            return '0 GB';
        }
        $tb = 1024 * 1024 * 1024 * 1024;
        $gb = 1024 * 1024 * 1024;
        $mb = 1024 * 1024;

        if ($b >= $tb) {
            return round($b / $tb, 2) . ' TB';
        }
        if ($b >= $gb) {
            $val = round($b / $gb, 1);
            return ($val == (int) $val ? (string) (int) $val : (string) $val) . ' GB';
        }
        return max(1, (int) round($b / $mb)) . ' MB';
    }

    /**
     * Build ordered templateParams {{1}}..{{8}} from a User+Workspace+Plan row.
     *
     * @return string[]
     */
    public static function buildTemplateParams(array $row): array
    {
        self::ensureTimezone();

        $userId = (int) ($row['userId'] ?? $row['id'] ?? 0);
        $name   = trim((string) ($row['name'] ?? ''));
        if ($name === '') {
            $name = 'Valued Customer';
        }

        $rawPlanName = trim((string) ($row['planName'] ?? ''));
        if ($rawPlanName === '') {
            $rawPlanName = 'WebMyDrive Plan';
        }
        $planName = class_exists('ZohoFlowHelper')
            ? ZohoFlowHelper::formatPlanNameWithStorage($rawPlanName, (int) ($row['storageGB'] ?? 0))
            : $rawPlanName;

        $rawRenewal = (string) ($row['renewalDate'] ?? '');
        $renewalTs  = $rawRenewal !== '' ? strtotime($rawRenewal) : false;
        if ($renewalTs !== false) {
            $dtRenewal   = (new DateTimeImmutable('@' . $renewalTs))->setTimezone(new DateTimeZone('Asia/Kolkata'));
            $renewalFmt  = $dtRenewal->format('d M Y');
            $today       = new DateTimeImmutable('today', new DateTimeZone('Asia/Kolkata'));
            $cycleDay    = new DateTimeImmutable($dtRenewal->format('Y-m-d'), new DateTimeZone('Asia/Kolkata'));
            $daysLeft    = (int) $today->diff($cycleDay)->format('%r%a');
        } else {
            $renewalFmt = 'Upcoming';
            $daysLeft   = 0;
        }

        if ($daysLeft < 0) {
            $overdueDays = abs($daysLeft);
            $daysPhrase  = $overdueDays === 1 ? 'expired 1 day ago (T+1)' : "expired {$overdueDays} days ago";
        } elseif ($daysLeft === 0) {
            $daysPhrase = 'due today';
        } elseif ($daysLeft === 1) {
            $daysPhrase = '1 day away';
        } else {
            $daysPhrase = "{$daysLeft} days away";
        }

        $storageUsed = self::formatStorageBytes($row['storageUsed'] ?? 0);

        $storageGB = (int) ($row['storageGB'] ?? 0);
        if ($storageGB > 0) {
            $totalStorage = class_exists('ZohoFlowHelper')
                ? ZohoFlowHelper::formatStorageLabel($storageGB)
                : ($storageGB . ' GB');
        } elseif (!empty($row['storageLimit'])) {
            $totalStorage = self::formatStorageBytes($row['storageLimit']);
        } else {
            $totalStorage = '100 GB';
        }

        $email          = (string) ($row['email'] ?? '');
        $baseUrl        = (defined('SITE_URL') && SITE_URL !== '') ? rtrim(SITE_URL, '/') : 'https://webmydrive.com';
        if ($userId > 0 && class_exists('PublicShortLinkService')) {
            try {
                $renewUrl = PublicShortLinkService::buildShortUrl($userId, false, $baseUrl);
            } catch (Throwable $e) {
                $sig      = hash_hmac('sha256', "renew:{$userId}:{$email}", JWT_SECRET);
                $renewUrl = $baseUrl . '/renew?user=' . $userId . '&sig=' . $sig;
            }
        } else {
            $sig      = hash_hmac('sha256', "renew:{$userId}:{$email}", JWT_SECRET);
            $renewUrl = $baseUrl . '/renew?user=' . $userId . '&sig=' . $sig;
        }
        $supportDetails = self::getSupportDetails();

        $firstName = explode(' ', trim($name))[0] ?: $name;

        return [
            $firstName,                    // {{1}} firstName
            (string) max(0, $daysLeft),    // {{2}} daysLeft
            $email,                        // {{3}} email
            $planName,                     // {{4}} plan
            $storageUsed,                  // {{5}} storageUsed
            $totalStorage,                 // {{6}} storageLimit
            $daysPhrase,                   // {{7}} days
            $renewalFmt,                   // {{8}} renewalDate
            $renewUrl,                     // {{9}} renewLink
            $supportDetails,               // {{10}} supportDetails
        ];
    }

    public static function renderPreviewText(array $params): string
    {
        $p = array_pad(array_map('strval', $params), 10, '');
        return "Hi {$p[0]},\n\n"
            . "A friendly reminder that your WebMyDrive subscription is due for renewal in *{$p[1]} days*:\n\n"
            . "• Email ID: {$p[2]}\n"
            . "• Plan: *{$p[3]}*\n"
            . "• Current Storage (Including Shared Drives): {$p[4]} out of {$p[5]}\n"
            . "• Renewal: {$p[6]}\n"
            . "• Expiry Date: *{$p[7]}*\n\n"
            . "*Renew Online:* {$p[8]}\n\n"
            . "Need Help? Call / Whatsapp us on {$p[9]}";
    }

    /**
     * Cancel all PENDING scheduled reminders for a workspace when renewed or deactivated.
     */
    public static function cancelPendingForWorkspace(int $workspaceId): int
    {
        if ($workspaceId <= 0) {
            return 0;
        }
        try {
            return Database::execute(
                "UPDATE `WhatsappReminderSchedule`
                 SET status = 'CANCELLED', updatedAt = NOW()
                 WHERE workspaceId = :wid AND status = 'PENDING'",
                [':wid' => $workspaceId]
            );
        } catch (\Throwable $e) {
            // Do not break renewal flows if migration hasn't run yet
            Logger::warn('[WhatsApp] cancelPendingForWorkspace skipped: ' . $e->getMessage());
            return 0;
        }
    }

    /**
     * Fetch user + workspace + plan row for building template params.
     */
    public static function getWorkspaceContext(int $userId, ?int $workspaceId = null): ?array
    {
        $sql = "SELECT u.id AS userId, u.name, u.email, u.phone, u.recoveryPhone,
                       u.storageUsed, u.storageLimit, u.sharedDrivesCount,
                       COALESCE(u.whatsappOptIn, 1) AS whatsappOptIn,
                       u.isDisabled, u.deletedAt,
                       w.id AS workspaceId, w.status AS workspaceStatus, w.renewalDate, w.billingPeriod,
                       p.name AS planName, p.storageGB
                FROM `User` u
                LEFT JOIN `Workspace` w ON " . ($workspaceId ? 'w.id = :wid AND w.userId = u.id' : 'w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)') . "
                LEFT JOIN `Plan` p ON p.id = w.planId
                WHERE u.id = :uid
                LIMIT 1";

        $params = [':uid' => $userId];
        if ($workspaceId) {
            $params[':wid'] = $workspaceId;
        }

        return Database::queryOne($sql, $params);
    }

    /**
     * Send a manual or test WhatsApp reminder for a user/workspace.
     */
    public static function sendManualReminder(
        int $userId,
        ?int $workspaceId = null,
        string $messageType = 'MANUAL',
        ?string $overridePhone = null
    ): array {
        self::ensureTimezone();
        $ctx = self::getWorkspaceContext($userId, $workspaceId);
        if (!$ctx) {
            return ['success' => false, 'error' => 'Customer not found'];
        }

        $settings = self::getSettings();
        $rawPhone = $overridePhone !== null && trim($overridePhone) !== ''
            ? $overridePhone
            : (($ctx['phone'] ?? '') ?: ($ctx['recoveryPhone'] ?? ''));

        $destination = AiSensyService::normalizePhone($rawPhone);
        if ($destination === null) {
            self::insertMessageLog([
                'userId'         => $userId,
                'workspaceId'    => $ctx['workspaceId'] ? (int) $ctx['workspaceId'] : null,
                'reminderId'     => null,
                'messageType'    => $messageType,
                'templateName'   => $settings['templateName'],
                'destination'    => (string) ($rawPhone ?: 'MISSING'),
                'templateParams' => [],
                'status'         => 'FAILED',
                'retryCount'     => 0,
                'apiResponse'    => null,
                'failureReason'  => 'INVALID_PHONE',
                'externalId'     => null,
                'sentAt'         => null,
            ]);
            return ['success' => false, 'error' => 'Invalid or missing phone number (INVALID_PHONE)'];
        }

        $params = self::buildTemplateParams($ctx);
        $res    = AiSensyService::sendTemplateMessage(
            $destination,
            $params[0],
            $params,
            $settings['campaignName'],
            $settings['effectiveDryRun']
        );

        $logId = self::insertMessageLog([
            'userId'         => $userId,
            'workspaceId'    => $ctx['workspaceId'] ? (int) $ctx['workspaceId'] : null,
            'reminderId'     => null,
            'messageType'    => $messageType,
            'templateName'   => $settings['templateName'],
            'destination'    => $destination,
            'templateParams' => $params,
            'status'         => $res['status'],
            'retryCount'     => 0,
            'apiResponse'    => $res['response'],
            'failureReason'  => $res['error'],
            'externalId'     => $res['externalMessageId'],
            'sentAt'         => $res['success'] ? date('Y-m-d H:i:s') : null,
        ]);

        return [
            'success'     => $res['success'],
            'dryRun'      => $res['dryRun'],
            'status'      => $res['status'],
            'destination' => $destination,
            'logId'       => $logId,
            'params'      => $params,
            'preview'     => self::renderPreviewText($params),
            'error'       => $res['error'],
        ];
    }

    /**
     * Retry a previously failed WhatsappMessageLog entry.
     */
    public static function retryLog(int $logId): array
    {
        self::ensureTimezone();
        $log = Database::queryOne('SELECT * FROM `WhatsappMessageLog` WHERE id = :id', [':id' => $logId]);
        if (!$log) {
            return ['success' => false, 'error' => 'Message log not found'];
        }

        $destination = AiSensyService::normalizePhone((string) $log['destination']);
        if ($destination === null) {
            return ['success' => false, 'error' => 'Cannot retry: INVALID_PHONE'];
        }

        $params = json_decode((string) ($log['templateParams'] ?? '[]'), true);
        if (!is_array($params) || empty($params)) {
            $ctx = self::getWorkspaceContext((int) $log['userId'], $log['workspaceId'] ? (int) $log['workspaceId'] : null);
            if (!$ctx) {
                return ['success' => false, 'error' => 'Customer context no longer exists'];
            }
            $params = self::buildTemplateParams($ctx);
        }

        $settings = self::getSettings();
        $res = AiSensyService::sendTemplateMessage(
            $destination,
            (string) ($params[0] ?? 'Valued Customer'),
            $params,
            $settings['campaignName'],
            $settings['effectiveDryRun']
        );

        Database::execute(
            'UPDATE `WhatsappMessageLog`
             SET status = :st, retryCount = retryCount + 1, apiResponse = :resp,
                 failureReason = :err, externalMessageId = COALESCE(:ext, externalMessageId),
                 sentAt = IF(:ok = 1, NOW(), sentAt)
             WHERE id = :id',
            [
                ':st'   => $res['status'],
                ':resp' => json_encode($res['response']),
                ':err'  => $res['error'],
                ':ext'  => $res['externalMessageId'],
                ':ok'   => $res['success'] ? 1 : 0,
                ':id'   => $logId,
            ]
        );

        return [
            'success' => $res['success'],
            'status'  => $res['status'],
            'dryRun'  => $res['dryRun'],
            'error'   => $res['error'],
        ];
    }

    /**
     * Daily scheduler: scans ACTIVE workspaces and sends due reminders per scheduleDays.
     */
    public static function runDailyScheduler(bool $force = false): array
    {
        self::ensureTimezone();
        $settings = self::getSettings();

        if (!$settings['isEnabled'] && !$force) {
            return [
                'success' => true,
                'skipped' => true,
                'reason'  => 'WhatsApp automation is disabled in settings',
            ];
        }

        $runId = Database::insert(
            "INSERT INTO `WhatsappSchedulerRun` (startedAt, status) VALUES (NOW(), 'RUNNING')",
            []
        );

        $candidatesCount = 0;
        $sentCount       = 0;
        $dryRunCount     = 0;
        $failedCount     = 0;
        $skippedCount    = 0;
        $errors          = [];

        try {
            $rows = Database::query(
                "SELECT w.id AS workspaceId, w.userId, w.renewalDate, w.status AS workspaceStatus,
                        u.name, u.email, u.phone, u.recoveryPhone,
                        u.storageUsed, u.storageLimit, u.sharedDrivesCount,
                        p.name AS planName, p.storageGB
                 FROM `Workspace` w
                 INNER JOIN `User` u ON u.id = w.userId
                 LEFT JOIN `Plan` p ON p.id = w.planId
                 WHERE w.status = 'ACTIVE'
                   AND w.renewalDate IS NOT NULL
                   AND u.deletedAt IS NULL
                   AND u.isDisabled = 0
                   AND COALESCE(u.whatsappOptIn, 1) = 1
                 ORDER BY w.renewalDate ASC"
            );

            $today       = new DateTimeImmutable('today', new DateTimeZone('Asia/Kolkata'));
            $todayStr    = $today->format('Y-m-d');
            $scheduleSet = $settings['scheduleDays'];

            foreach ($rows as $row) {
                try {
                    $cycleDateStr = substr((string) $row['renewalDate'], 0, 10);
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $cycleDateStr)) {
                        continue;
                    }
                    $cycleDate = new DateTimeImmutable($cycleDateStr, new DateTimeZone('Asia/Kolkata'));
                    $daysDiff  = (int) $today->diff($cycleDate)->format('%r%a');

                    if (!in_array($daysDiff, $scheduleSet, true)) {
                        continue;
                    }

                    $candidatesCount++;
                    $userId      = (int) $row['userId'];
                    $workspaceId = (int) $row['workspaceId'];

                    // Idempotency check
                    $existing = Database::queryOne(
                        'SELECT id, status FROM `WhatsappReminderSchedule`
                         WHERE workspaceId = :wid AND renewalCycleDate = :rcd AND daysBefore = :db',
                        [':wid' => $workspaceId, ':rcd' => $cycleDateStr, ':db' => $daysDiff]
                    );

                    if ($existing && in_array($existing['status'], ['SENT', 'CANCELLED', 'SKIPPED'], true)) {
                        $skippedCount++;
                        continue;
                    }

                    if ($existing) {
                        $reminderId = (int) $existing['id'];
                    } else {
                        $reminderId = Database::insert(
                            "INSERT INTO `WhatsappReminderSchedule`
                             (userId, workspaceId, renewalCycleDate, daysBefore, status, scheduledFor)
                             VALUES (:uid, :wid, :rcd, :db, 'PENDING', :sf)",
                            [
                                ':uid' => $userId,
                                ':wid' => $workspaceId,
                                ':rcd' => $cycleDateStr,
                                ':db'  => $daysDiff,
                                ':sf'  => $todayStr,
                            ]
                        );
                    }

                    $rawPhone    = ($row['phone'] ?? '') ?: ($row['recoveryPhone'] ?? '');
                    $destination = AiSensyService::normalizePhone($rawPhone);

                    if ($destination === null) {
                        $skippedCount++;
                        Database::execute(
                            "UPDATE `WhatsappReminderSchedule` SET status = 'SKIPPED', updatedAt = NOW() WHERE id = :id",
                            [':id' => $reminderId]
                        );
                        self::insertMessageLog([
                            'userId'         => $userId,
                            'workspaceId'    => $workspaceId,
                            'reminderId'     => $reminderId,
                            'messageType'    => 'SCHEDULED_REMINDER',
                            'templateName'   => $settings['templateName'],
                            'destination'    => (string) ($rawPhone ?: 'MISSING'),
                            'templateParams' => [],
                            'status'         => 'FAILED',
                            'retryCount'     => 0,
                            'apiResponse'    => null,
                            'failureReason'  => 'INVALID_PHONE',
                            'externalId'     => null,
                            'sentAt'         => null,
                        ]);
                        continue;
                    }

                    $params      = self::buildTemplateParams($row);
                    $maxRetries  = 3;
                    $attempt     = 0;
                    $res         = null;

                    while ($attempt < $maxRetries) {
                        $res = AiSensyService::sendTemplateMessage(
                            $destination,
                            $params[0],
                            $params,
                            $settings['campaignName'],
                            $settings['effectiveDryRun']
                        );
                        if ($res['success']) {
                            break;
                        }
                        $code = (int) ($res['httpCode'] ?? 0);
                        $isTransient = ($code === 0 || $code === 429 || $code >= 500);
                        if (!$isTransient) {
                            break;
                        }
                        $attempt++;
                        if ($attempt < $maxRetries) {
                            usleep(300000);
                        }
                    }

                    $logId = self::insertMessageLog([
                        'userId'         => $userId,
                        'workspaceId'    => $workspaceId,
                        'reminderId'     => $reminderId,
                        'messageType'    => 'SCHEDULED_REMINDER',
                        'templateName'   => $settings['templateName'],
                        'destination'    => $destination,
                        'templateParams' => $params,
                        'status'         => $res['status'],
                        'retryCount'     => $attempt,
                        'apiResponse'    => $res['response'],
                        'failureReason'  => $res['error'],
                        'externalId'     => $res['externalMessageId'],
                        'sentAt'         => $res['success'] ? date('Y-m-d H:i:s') : null,
                    ]);

                    if ($res['success']) {
                        Database::execute(
                            "UPDATE `WhatsappReminderSchedule` SET status = 'SENT', sentAt = NOW(), updatedAt = NOW() WHERE id = :id",
                            [':id' => $reminderId]
                        );
                        if ($res['dryRun']) {
                            $dryRunCount++;
                        } else {
                            $sentCount++;
                        }
                    } else {
                        $failedCount++;
                        Database::execute(
                            "UPDATE `WhatsappReminderSchedule` SET status = 'FAILED', updatedAt = NOW() WHERE id = :id",
                            [':id' => $reminderId]
                        );
                    }
                } catch (\Throwable $rowEx) {
                    $failedCount++;
                    $errors[] = 'Workspace #' . ($row['workspaceId'] ?? '?') . ': ' . $rowEx->getMessage();
                    Logger::error('[WhatsApp Scheduler] Row error: ' . $rowEx->getMessage());
                }
            }

            Database::execute(
                "UPDATE `WhatsappSchedulerRun`
                 SET finishedAt = NOW(), status = 'COMPLETED',
                     candidatesCount = :cc, sentCount = :sc, dryRunCount = :dc,
                     failedCount = :fc, skippedCount = :sk, errorSummary = :es
                 WHERE id = :id",
                [
                    ':cc' => $candidatesCount,
                    ':sc' => $sentCount,
                    ':dc' => $dryRunCount,
                    ':fc' => $failedCount,
                    ':sk' => $skippedCount,
                    ':es' => empty($errors) ? null : implode("\n", array_slice($errors, 0, 20)),
                    ':id' => $runId,
                ]
            );
        } catch (\Throwable $e) {
            Database::execute(
                "UPDATE `WhatsappSchedulerRun`
                 SET finishedAt = NOW(), status = 'FAILED', errorSummary = :es
                 WHERE id = :id",
                [':es' => $e->getMessage(), ':id' => $runId]
            );
            throw $e;
        }

        return [
            'success'         => true,
            'runId'           => $runId,
            'dryRun'          => $settings['effectiveDryRun'],
            'candidatesCount' => $candidatesCount,
            'sentCount'       => $sentCount,
            'dryRunCount'     => $dryRunCount,
            'failedCount'     => $failedCount,
            'skippedCount'    => $skippedCount,
        ];
    }

    /**
     * Handle incoming AiSensy delivery/read webhook events (PRO plan).
     */
    public static function handleWebhook(array $payload): array
    {
        $externalId = (string) ($payload['messageId'] ?? $payload['submitted_message_id'] ?? $payload['id'] ?? '');
        $rawStatus  = strtoupper((string) ($payload['status'] ?? $payload['event'] ?? ''));

        if ($externalId === '' || $rawStatus === '') {
            return ['updated' => false, 'reason' => 'Missing external message ID or status'];
        }

        $mappedStatus = match (true) {
            str_contains($rawStatus, 'READ')      => 'READ',
            str_contains($rawStatus, 'DELIVER')   => 'DELIVERED',
            str_contains($rawStatus, 'FAIL')      => 'FAILED',
            default                               => null,
        };

        if ($mappedStatus === null) {
            return ['updated' => false, 'reason' => "Ignored status: {$rawStatus}"];
        }

        $affected = Database::execute(
            'UPDATE `WhatsappMessageLog`
             SET status = :st, failureReason = COALESCE(:err, failureReason)
             WHERE externalMessageId = :ext',
            [
                ':st'  => $mappedStatus,
                ':err' => $mappedStatus === 'FAILED' ? (string) ($payload['reason'] ?? $payload['error'] ?? 'Webhook failure') : null,
                ':ext' => $externalId,
            ]
        );

        return ['updated' => $affected > 0, 'status' => $mappedStatus, 'affected' => $affected];
    }

    public static function getDashboardStats(): array
    {
        self::ensureTimezone();
        self::ensureTables();

        $totalCustomers = (int) (Database::queryOne(
            "SELECT COUNT(DISTINCT w.userId) AS cnt
             FROM `Workspace` w
             INNER JOIN `User` u ON u.id = w.userId
             WHERE w.status = 'ACTIVE' AND u.deletedAt IS NULL AND u.isDisabled = 0"
        )['cnt'] ?? 0);

        $upcomingRenewals = (int) (Database::queryOne(
            "SELECT COUNT(*) AS cnt
             FROM `Workspace` w
             INNER JOIN `User` u ON u.id = w.userId
             WHERE w.status = 'ACTIVE'
               AND u.deletedAt IS NULL AND u.isDisabled = 0
               AND w.renewalDate IS NOT NULL
               AND DATE(w.renewalDate) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)"
        )['cnt'] ?? 0);

        $logStats = Database::queryOne(
            "SELECT
                SUM(CASE WHEN status IN ('ACCEPTED','DELIVERED','READ') THEN 1 ELSE 0 END) AS sent,
                SUM(CASE WHEN status = 'DRY_RUN' THEN 1 ELSE 0 END) AS dryRun,
                SUM(CASE WHEN status IN ('DELIVERED','READ') THEN 1 ELSE 0 END) AS delivered,
                SUM(CASE WHEN status = 'READ' THEN 1 ELSE 0 END) AS readCount,
                SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed
             FROM `WhatsappMessageLog`"
        ) ?: [];

        $pending = (int) (Database::queryOne(
            "SELECT COUNT(*) AS cnt FROM `WhatsappReminderSchedule` WHERE status = 'PENDING'"
        )['cnt'] ?? 0);

        $lastRun = Database::queryOne(
            'SELECT * FROM `WhatsappSchedulerRun` ORDER BY id DESC LIMIT 1'
        );

        return [
            'totalCustomers'   => $totalCustomers,
            'upcomingRenewals' => $upcomingRenewals,
            'sent'             => (int) ($logStats['sent'] ?? 0),
            'dryRun'           => (int) ($logStats['dryRun'] ?? 0),
            'delivered'        => (int) ($logStats['delivered'] ?? 0),
            'read'             => (int) ($logStats['readCount'] ?? 0),
            'failed'           => (int) ($logStats['failed'] ?? 0),
            'pending'          => $pending,
            'lastRun'          => $lastRun,
        ];
    }

    private static function insertMessageLog(array $data): int
    {
        return Database::insert(
            'INSERT INTO `WhatsappMessageLog`
             (userId, workspaceId, reminderId, messageType, templateName, destination,
              templateParams, status, retryCount, apiResponse, failureReason, externalMessageId, sentAt)
             VALUES (:uid, :wid, :rid, :mt, :tn, :dest, :tp, :st, :rc, :resp, :fr, :ext, :sa)',
            [
                ':uid'  => $data['userId'],
                ':wid'  => $data['workspaceId'],
                ':rid'  => $data['reminderId'],
                ':mt'   => $data['messageType'],
                ':tn'   => $data['templateName'],
                ':dest' => $data['destination'],
                ':tp'   => json_encode($data['templateParams']),
                ':st'   => $data['status'],
                ':rc'   => $data['retryCount'],
                ':resp' => $data['apiResponse'] !== null ? json_encode($data['apiResponse']) : null,
                ':fr'   => $data['failureReason'],
                ':ext'  => $data['externalId'],
                ':sa'   => $data['sentAt'],
            ]
        );
    }
}
