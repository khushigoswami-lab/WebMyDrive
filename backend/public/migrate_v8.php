<?php
/**
 * migrate_v8.php — Add rights and permissions columns to User table
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$isCli = (php_sapi_name() === 'cli');
if (!$isCli) {
    $expected = 'WMD_MIGRATE_V8_ADMIN_RIGHTS';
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

addColumnIfNotExists($pdo, 'User', 'rights', 'TEXT NULL AFTER `hasAdminAccess`', $results);
addColumnIfNotExists($pdo, 'User', 'permissions', 'TEXT NULL AFTER `rights`', $results);

echo json_encode([
    'success' => true,
    'migration' => 'v8_admin_rights',
    'timestamp' => date('Y-m-d H:i:s'),
    'results' => $results,
], JSON_PRETTY_PRINT);
