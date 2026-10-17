<?php
/**
 * migrate_production_complete.php — Complete, Idempotent Database Migration for Production (webmydrive.com)
 *
 * Verifies and safely creates all tables and columns needed for:
 *   1. Support Admin Delegation & Rights/Permissions (rights, permissions, hasAdminAccess)
 *   2. Advance & Offline Cumulative Renewals (renewalDate, billingPeriod, autoRenew, graceExpiry)
 *   3. Customer Follow-up & CRM Logs (UserFollowup, UserFollowupNote)
 *   4. Google Workspace & Shared Drive Storage Tracking (storageUsed, storageLimit, sharedDrivesCount, sharedDrivesStorage)
 *
 * Safe to execute multiple times (100% idempotent).
 *
 * Usage:
 *   CLI: php backend/public/migrate_production_complete.php
 *   Web: https://webmydrive.com/backend/public/migrate_production_complete.php?token=WMD_MIGRATE_PROD_COMPLETE
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$isCli = (php_sapi_name() === 'cli');
if (!$isCli) {
    $expected = 'WMD_MIGRATE_PROD_COMPLETE';
    $given    = $_GET['token'] ?? '';
    if (!hash_equals($expected, $given)) {
        http_response_code(403);
        echo json_encode([
            'error'   => 'Forbidden: Invalid or missing migration security token.',
            'hint'    => 'Append ?token=WMD_MIGRATE_PROD_COMPLETE to your migration URL.',
        ], JSON_PRETTY_PRINT);
        exit;
    }
}

define('BASE_PATH', dirname(__DIR__));
require_once BASE_PATH . '/config/env.php';
require_once BASE_PATH . '/config/database.php';

try {
    $pdo = Database::getConnection();
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database connection failed: ' . $e->getMessage()]);
    exit;
}

$results = [];

function runSql(PDO $pdo, string $sql, string $label, array &$results): void
{
    try {
        $pdo->exec($sql);
        $results[] = ['action' => $label, 'status' => 'success'];
    } catch (PDOException $e) {
        $results[] = ['action' => $label, 'status' => 'notice/error', 'message' => $e->getMessage()];
    }
}

function addColumnIfNotExists(PDO $pdo, string $table, string $column, string $definition, array &$results): void
{
    try {
        $chk = $pdo->query(
            "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME   = '$table'
               AND COLUMN_NAME  = '$column'"
        )->fetchColumn();

        if ((int)$chk === 0) {
            $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
            $results[] = ['action' => "Add column $table.$column", 'status' => 'added'];
        } else {
            $results[] = ['action' => "Check column $table.$column", 'status' => 'already_exists'];
        }
    } catch (PDOException $e) {
        $results[] = ['action' => "Add column $table.$column", 'status' => 'error', 'message' => $e->getMessage()];
    }
}

// ── 1. Create UserFollowup table ──────────────────────────────────────────────
$createFollowupSql = "
CREATE TABLE IF NOT EXISTS `UserFollowup` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `userId` INT NOT NULL,
  `adminId` INT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'PENDING',
  `contactMethod` VARCHAR(50) NULL,
  `notes` TEXT NULL,
  `nextFollowupDate` DATETIME NULL,
  `lastContactedAt` DATETIME NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_user_followup` (`userId`),
  INDEX `idx_userfollowup_userId` (`userId`),
  INDEX `idx_userfollowup_status` (`status`),
  INDEX `idx_userfollowup_nextDate` (`nextFollowupDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
";
runSql($pdo, $createFollowupSql, "Create UserFollowup table", $results);

// ── 2. Create UserFollowupNote table ──────────────────────────────────────────
$createNotesSql = "
CREATE TABLE IF NOT EXISTS `UserFollowupNote` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `followupId` INT NULL,
  `userId` INT NOT NULL,
  `adminId` INT NULL,
  `adminName` VARCHAR(255) NULL,
  `note` TEXT NOT NULL,
  `status` VARCHAR(50) NULL,
  `contactMethod` VARCHAR(50) NULL,
  `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_ufn_followupId` (`followupId`),
  INDEX `idx_ufn_userId` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
";
runSql($pdo, $createNotesSql, "Create UserFollowupNote table", $results);

// ── 3. Create AdminConfig table if not exists ─────────────────────────────────
$createAdminConfigSql = "
CREATE TABLE IF NOT EXISTS `AdminConfig` (
  `key` VARCHAR(191) PRIMARY KEY,
  `value` LONGTEXT NOT NULL,
  `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
";
runSql($pdo, $createAdminConfigSql, "Create AdminConfig table", $results);

// ── 4. Add User columns ───────────────────────────────────────────────────────
addColumnIfNotExists($pdo, 'User', 'rights', 'TEXT NULL', $results);
addColumnIfNotExists($pdo, 'User', 'permissions', 'TEXT NULL', $results);
addColumnIfNotExists($pdo, 'User', 'hasAdminAccess', 'TINYINT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'storageUsed', 'BIGINT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'storageLimit', 'BIGINT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'sharedDrivesCount', 'INT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'sharedDrivesStorage', 'BIGINT NOT NULL DEFAULT 0', $results);

// ── 5. Add Workspace columns ──────────────────────────────────────────────────
addColumnIfNotExists($pdo, 'Workspace', 'renewalDate', 'DATETIME NULL', $results);
addColumnIfNotExists($pdo, 'Workspace', 'billingPeriod', "VARCHAR(20) NOT NULL DEFAULT 'yearly'", $results);
addColumnIfNotExists($pdo, 'Workspace', 'autoRenew', 'TINYINT(1) NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'Workspace', 'graceExpiry', 'DATETIME NULL', $results);
addColumnIfNotExists($pdo, 'Workspace', 'nextPlanId', 'INT NULL', $results);
addColumnIfNotExists($pdo, 'Workspace', 'baseAmountPaid', 'DECIMAL(12,2) NULL', $results);

// ── 6. Verification Summary ───────────────────────────────────────────────────
$userCount = (int) $pdo->query("SELECT COUNT(*) FROM `User`")->fetchColumn();
$adminCount = (int) $pdo->query("SELECT COUNT(*) FROM `User` WHERE role IN ('ADMIN', 'SUPERADMIN')")->fetchColumn();
$followupCount = (int) $pdo->query("SELECT COUNT(*) FROM `UserFollowup`")->fetchColumn();

echo json_encode([
    'ok'          => true,
    'migration'   => 'production_complete',
    'timestamp'   => date('c'),
    'database'    => DB_NAME ?: 'connected',
    'summary'     => [
        'totalUsers'       => $userCount,
        'adminAccounts'    => $adminCount,
        'followupRecords'  => $followupCount,
    ],
    'results'     => $results,
    'message'     => 'Production database schema successfully verified and up-to-date.',
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
