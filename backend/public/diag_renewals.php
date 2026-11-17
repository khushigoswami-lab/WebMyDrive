<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

$expected = 'WMD_BACKFILL_RENEWALS_2026';
if (!hash_equals($expected, (string)($_GET['token'] ?? ''))) {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden']);
    exit;
}

require_once dirname(__DIR__) . '/config/env.php';
require_once dirname(__DIR__) . '/config/database.php';

try {
    $nullWs = (int) Database::scalar(
        "SELECT COUNT(*) FROM `Workspace` w
         INNER JOIN `User` u ON u.id = w.userId
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
           AND (w.renewalDate IS NULL OR w.renewalDate = '' OR w.renewalDate = '0000-00-00 00:00:00')"
    );
    $withWs = (int) Database::scalar(
        "SELECT COUNT(*) FROM `Workspace` w
         INNER JOIN `User` u ON u.id = w.userId
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
           AND w.renewalDate IS NOT NULL AND w.renewalDate <> '' AND w.renewalDate <> '0000-00-00 00:00:00'"
    );
    $usersNoWs = (int) Database::scalar(
        "SELECT COUNT(*) FROM `User` u
         LEFT JOIN `Workspace` w ON w.userId = u.id
         WHERE w.id IS NULL AND u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL"
    );
    $totalUsers = (int) Database::scalar(
        "SELECT COUNT(*) FROM `User` u WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL"
    );

    $sample = Database::query(
        "SELECT u.id, u.name, u.email, w.id AS wsId, w.renewalDate, w.planId, p.name AS planName
         FROM `User` u
         LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
         LEFT JOIN `Plan` p ON p.id = w.planId
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
         ORDER BY u.id DESC
         LIMIT 20"
    );

    $cols = Database::query("SHOW COLUMNS FROM `Workspace` LIKE '%renew%'");

    echo json_encode([
        'totalUsers' => $totalUsers,
        'workspacesWithRenewal' => $withWs,
        'workspacesMissingRenewal' => $nullWs,
        'usersWithoutWorkspace' => $usersNoWs,
        'renewalColumns' => $cols,
        'sample' => $sample,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
