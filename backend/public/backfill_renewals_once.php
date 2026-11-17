<?php
/**
 * One-shot: fill missing Workspace.renewalDate from ExistingUser.googleCreatedAt / User.createdAt + 1 year.
 * Delete this file after running.
 */
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/env.php';
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/helpers/Logger.php';

header('Content-Type: application/json; charset=utf-8');

$expected = 'WMD_BACKFILL_RENEWALS_2026';
$given = $_GET['token'] ?? '';
if (!hash_equals($expected, $given)) {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden']);
    exit;
}

try {
    $updated = 0;
    $created = 0;

    $rows = Database::query(
        "SELECT w.id AS wsId, w.userId, u.createdAt AS userCreatedAt,
                COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt) AS googleCreatedAt
         FROM `Workspace` w
         INNER JOIN `User` u ON u.id = w.userId
         LEFT JOIN `ExistingUser` eu ON eu.linkedUserId = w.userId
         LEFT JOIN `ExistingUser` eu2 ON eu2.username = u.email
         WHERE (w.renewalDate IS NULL OR w.renewalDate = '' OR w.renewalDate = '0000-00-00 00:00:00')
           AND u.role NOT IN ('SUPERADMIN', 'ADMIN')
           AND (u.deletedAt IS NULL)"
    );

    foreach ($rows as $r) {
        $base = $r['googleCreatedAt'] ?: ($r['userCreatedAt'] ?: date('Y-m-d'));
        $ts = strtotime((string) $base);
        if ($ts === false) $ts = time();
        $renewal = date('Y-m-d', strtotime('+1 year', $ts)) . ' 00:00:00';
        Database::execute(
            'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :id',
            [':rd' => $renewal, ':now' => date('Y-m-d H:i:s'), ':id' => $r['wsId']]
        );
        $updated++;
    }

    $missingWs = Database::query(
        "SELECT u.id AS userId, u.createdAt AS userCreatedAt, u.isDisabled,
                COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt) AS googleCreatedAt,
                COALESCE(eu.activePlanId, eu2.activePlanId) AS activePlanId
         FROM `User` u
         LEFT JOIN `Workspace` w ON w.userId = u.id
         LEFT JOIN `ExistingUser` eu ON eu.linkedUserId = u.id
         LEFT JOIN `ExistingUser` eu2 ON eu2.username = u.email
         WHERE w.id IS NULL
           AND u.role NOT IN ('SUPERADMIN', 'ADMIN')
           AND (u.deletedAt IS NULL)"
    );

    foreach ($missingWs as $r) {
        $base = $r['googleCreatedAt'] ?: ($r['userCreatedAt'] ?: date('Y-m-d'));
        $ts = strtotime((string) $base);
        if ($ts === false) $ts = time();
        $renewal = date('Y-m-d', strtotime('+1 year', $ts)) . ' 00:00:00';
        $status = !empty($r['isDisabled']) ? 'SUSPENDED' : 'ACTIVE';
        $now = date('Y-m-d H:i:s');
        Database::insert(
            'INSERT INTO `Workspace` (userId, planId, status, renewalDate, createdAt, updatedAt)
             VALUES (:uid, :pid, :status, :renewal, :now1, :now2)',
            [
                ':uid' => (int) $r['userId'],
                ':pid' => !empty($r['activePlanId']) ? (int) $r['activePlanId'] : null,
                ':status' => $status,
                ':renewal' => $renewal,
                ':now1' => $now,
                ':now2' => $now,
            ]
        );
        $created++;
    }

    echo json_encode([
        'success' => true,
        'updated' => $updated,
        'created' => $created,
        'message' => "Filled Renewal Due for {$updated} workspaces; created {$created} workspace rows.",
    ], JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
