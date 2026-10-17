<?php
/**
 * migrate_v7.php — WebMyDrive Renewal & Storage Follow-up tables and columns
 *
 * Adds:
 *  1. UserFollowup table: tracks renewal followup status, last contacted, next reminder
 *  2. UserFollowupNote table: log of all followup notes and communication history
 *  3. Storage & Shared Drive columns on User table (if missing)
 *
 * Usage:
 *   CLI: php backend/public/migrate_v7.php
 *   Web: https://test.webmydrive.com/backend/public/migrate_v7.php?token=WMD_MIGRATE_V7_RENEWAL_STORAGE
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

// CLI or token check
$isCli = (php_sapi_name() === 'cli');
if (!$isCli) {
    $expected = 'WMD_MIGRATE_V7_RENEWAL_STORAGE';
    $given    = $_GET['token'] ?? '';
    if (!hash_equals($expected, $given)) {
        http_response_code(403);
        echo json_encode(['error' => 'Forbidden']);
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
    echo json_encode(['error' => 'DB connection failed: ' . $e->getMessage()]);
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
    $chk = $pdo->query(
        "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME   = '$table'
           AND COLUMN_NAME  = '$column'"
    )->fetchColumn();

    if ((int)$chk === 0) {
        try {
            $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
            $results[] = ['action' => "Add column $table.$column", 'status' => 'added'];
        } catch (PDOException $e) {
            $results[] = ['action' => "Add column $table.$column", 'status' => 'error', 'message' => $e->getMessage()];
        }
    } else {
        $results[] = ['action' => "Check column $table.$column", 'status' => 'already_exists'];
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

// ── 3. Add storage & shared drive tracking columns on User table ──────────────
addColumnIfNotExists($pdo, 'User', 'storageUsed', 'BIGINT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'storageLimit', 'BIGINT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'sharedDrivesCount', 'INT NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'User', 'sharedDrivesStorage', 'BIGINT NOT NULL DEFAULT 0', $results);

// ── 4. Add renewal tracking columns on Workspace table if missing ─────────────
addColumnIfNotExists($pdo, 'Workspace', 'renewalDate', 'DATETIME NULL', $results);
addColumnIfNotExists($pdo, 'Workspace', 'billingPeriod', "VARCHAR(20) NOT NULL DEFAULT 'yearly'", $results);
addColumnIfNotExists($pdo, 'Workspace', 'autoRenew', 'TINYINT(1) NOT NULL DEFAULT 0', $results);
addColumnIfNotExists($pdo, 'Workspace', 'graceExpiry', 'DATETIME NULL', $results);

echo json_encode([
    'ok'      => true,
    'time'    => date('c'),
    'results' => $results,
], JSON_PRETTY_PRINT);
