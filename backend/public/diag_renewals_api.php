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

$now = date('Y-m-d H:i:s');
$in7days = date('Y-m-d H:i:s', strtotime('+7 days'));
$in30days = date('Y-m-d H:i:s', strtotime('+30 days'));

$rows = Database::query(
    "SELECT u.id, u.name, u.email,
            w.status AS wsStatus, w.renewalDate, w.billingPeriod,
            p.name AS planName
     FROM `User` u
     LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
     LEFT JOIN `Plan` p ON p.id = w.planId
     WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL
     ORDER BY
       CASE
         WHEN w.renewalDate IS NOT NULL AND w.renewalDate < '$now' THEN 1
         WHEN w.renewalDate IS NOT NULL AND w.renewalDate <= '$in7days' THEN 2
         WHEN w.renewalDate IS NOT NULL AND w.renewalDate <= '$in30days' THEN 3
         ELSE 4
       END ASC,
       w.renewalDate ASC,
       u.createdAt DESC
     LIMIT 20"
);

$users = [];
$nullCount = 0;
foreach ($rows as $r) {
    $daysUntil = null;
    if (!empty($r['renewalDate'])) {
        $renTime = strtotime($r['renewalDate']);
        $daysUntil = (int) round(($renTime - time()) / 86400);
    } else {
        $nullCount++;
    }
    $users[] = [
        'id' => (int)$r['id'],
        'name' => $r['name'],
        'email' => $r['email'],
        'plan' => $r['planName'],
        'renewalDate' => $r['renewalDate'],
        'daysUntilRenewal' => $daysUntil,
        'emptyCheck' => empty($r['renewalDate']),
        'isset' => isset($r['renewalDate']),
        'type' => gettype($r['renewalDate']),
    ];
}

// Also check deployed AdminController contains auto-backfill marker
$controllerPath = dirname(__DIR__) . '/controllers/AdminController.php';
$hasAuto = false;
$hasBackfillFn = false;
if (is_file($controllerPath)) {
    $src = file_get_contents($controllerPath);
    $hasAuto = str_contains($src, 'Auto-fill missing Renewal Due');
    $hasBackfillFn = str_contains($src, 'function backfillMissingRenewalDates');
}

echo json_encode([
    'queryNullInFirst20' => $nullCount,
    'deployedControllerHasAutoBackfill' => $hasAuto,
    'deployedControllerHasBackfillFn' => $hasBackfillFn,
    'users' => $users,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
