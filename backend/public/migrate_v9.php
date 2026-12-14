<?php
/**
 * Database Migration v9 — AiSensy WhatsApp Renewal Automation
 *
 * Usage:
 *   CLI:  php backend/public/migrate_v9.php
 *   HTTP: GET /backend/public/migrate_v9.php (with X-Cron-Token or Authorization: Bearer <INTERNAL_CRON_TOKEN>)
 */

declare(strict_types=1);

define('BASE_PATH', dirname(__DIR__));

require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';

if (php_sapi_name() !== 'cli') {
    header('Content-Type: application/json; charset=utf-8');
    $token = INTERNAL_CRON_TOKEN;
    if (!$token) {
        http_response_code(503);
        echo json_encode(['error' => 'INTERNAL_CRON_TOKEN not configured']);
        exit;
    }
    $provided = $_SERVER['HTTP_X_CRON_TOKEN'] ?? '';
    if (!$provided) {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        $provided = str_starts_with($header, 'Bearer ') ? substr($header, 7) : '';
    }
    if (!hash_equals($token, $provided)) {
        http_response_code(401);
        echo json_encode(['error' => 'Unauthorized']);
        exit;
    }
}

$results = [];

$createTable = function (string $name, string $ddl) use (&$results): void {
    try {
        Database::execute($ddl, []);
        $results["table.$name"] = 'ready';
    } catch (Throwable $e) {
        $results["table.$name"] = 'ERROR: ' . $e->getMessage();
    }
};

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

$createTable('WhatsappSettings', "
    CREATE TABLE IF NOT EXISTS `WhatsappSettings` (
        `id`            INT AUTO_INCREMENT PRIMARY KEY,
        `isEnabled`     TINYINT(1) NOT NULL DEFAULT 0,
        `dryRun`        TINYINT(1) NOT NULL DEFAULT 1,
        `campaignName`  VARCHAR(255) NOT NULL DEFAULT 'webmydrive_renewal_campaign',
        `templateName`  VARCHAR(255) NOT NULL DEFAULT 'webmydrive_renewal_reminder',
        `scheduleDays`  VARCHAR(255) NOT NULL DEFAULT '[30,15,7,3,0]',
        `dailySendTime` VARCHAR(10) NOT NULL DEFAULT '09:00',
        `timezone`      VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
        `updatedBy`     INT NULL,
        `createdAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `updatedAt`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

$createTable('WhatsappReminderSchedule', "
    CREATE TABLE IF NOT EXISTS `WhatsappReminderSchedule` (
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
        INDEX `idx_wrs_status_sched` (`status`, `scheduledFor`),
        CONSTRAINT `fk_wrs_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE,
        CONSTRAINT `fk_wrs_ws` FOREIGN KEY (`workspaceId`) REFERENCES `Workspace`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

$createTable('WhatsappMessageLog', "
    CREATE TABLE IF NOT EXISTS `WhatsappMessageLog` (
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
        INDEX `idx_wml_ext` (`externalMessageId`),
        CONSTRAINT `fk_wml_user` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

$createTable('WhatsappSchedulerRun', "
    CREATE TABLE IF NOT EXISTS `WhatsappSchedulerRun` (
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

$addCol('User', 'whatsappOptIn', 'TINYINT(1) NOT NULL DEFAULT 1');

// Seed default WhatsappSettings row if empty
try {
    $countRow = Database::queryOne('SELECT COUNT(*) AS cnt FROM `WhatsappSettings`');
    if (!$countRow || (int)$countRow['cnt'] === 0) {
        Database::execute(
            'INSERT INTO `WhatsappSettings` (isEnabled, dryRun, campaignName, templateName, scheduleDays, dailySendTime, timezone)
             VALUES (0, 1, :cn, :tn, :sd, :dst, :tz)',
            [
                ':cn'  => AISENSY_CAMPAIGN_NAME,
                ':tn'  => 'webmydrive_renewal_reminder',
                ':sd'  => '[30,15,7,3,0]',
                ':dst' => '09:00',
                ':tz'  => 'Asia/Kolkata',
            ]
        );
        $results['seed.WhatsappSettings'] = 'inserted default row';
    } else {
        $results['seed.WhatsappSettings'] = 'already exists';
    }
} catch (Throwable $e) {
    $results['seed.WhatsappSettings'] = 'ERROR: ' . $e->getMessage();
}

echo json_encode(['success' => true, 'results' => $results], JSON_PRETTY_PRINT) . "\n";
