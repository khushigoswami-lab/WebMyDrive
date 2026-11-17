<?php
/**
 * Restore prior Renewal Due values:
 * 1) Google create date + 1 year (what was on accounts before the clear)
 * 2) Override with last PAID/COMPLETED portal order + 1 year when available
 * Delete after running.
 */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

if (!hash_equals('WMD_BACKFILL_RENEWALS_2026', (string) ($_GET['token'] ?? ''))) {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden']);
    exit;
}

require_once dirname(__DIR__) . '/config/env.php';
require_once dirname(__DIR__) . '/config/database.php';

try {
    $restoredPrior = 0;
    $fromPayments = 0;

    // 1) Restore googleCreatedAt + 1 year onto blank workspaces (prior displayed dates)
    $blank = Database::query(
        "SELECT w.id AS wsId,
                COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt, u.createdAt) AS baseDate
         FROM `Workspace` w
         INNER JOIN `User` u ON u.id = w.userId
         LEFT JOIN `ExistingUser` eu ON eu.linkedUserId = u.id
         LEFT JOIN `ExistingUser` eu2 ON eu2.username = u.email
         WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN')
           AND (u.deletedAt IS NULL)
           AND (w.renewalDate IS NULL OR w.renewalDate = '' OR w.renewalDate = '0000-00-00 00:00:00')
           AND COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt, u.createdAt) IS NOT NULL"
    );

    foreach ($blank as $r) {
        $ts = strtotime((string) $r['baseDate']);
        if ($ts === false) {
            continue;
        }
        $renewal = date('Y-m-d H:i:s', strtotime('+1 year', $ts));
        Database::execute(
            'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :id',
            [':rd' => $renewal, ':now' => date('Y-m-d H:i:s'), ':id' => $r['wsId']]
        );
        $restoredPrior++;
    }

    // 2) Overlay real portal payments (PAID / COMPLETED) → payment + 1 year
    $paid = Database::query(
        "SELECT w.id AS wsId, MAX(o.createdAt) AS lastPaidAt
         FROM `User` u
         INNER JOIN `Workspace` w ON w.id = (
             SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1
         )
         INNER JOIN `Order` o ON o.userId = u.id
           AND (
             o.status IN ('PAID', 'paid', 'COMPLETED', 'completed', 'SUCCESS', 'success')
             OR (o.gatewayTxId IS NOT NULL AND o.gatewayTxId <> '')
           )
         WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN')
           AND (u.deletedAt IS NULL)
         GROUP BY w.id"
    );

    foreach ($paid as $r) {
        $ts = strtotime('+1 year', strtotime((string) $r['lastPaidAt']));
        if ($ts === false) {
            continue;
        }
        Database::execute(
            'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :id',
            [':rd' => date('Y-m-d H:i:s', $ts), ':now' => date('Y-m-d H:i:s'), ':id' => $r['wsId']]
        );
        $fromPayments++;
    }

    $withDate = (int) Database::scalar(
        "SELECT COUNT(*) FROM `User` u
         INNER JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
           AND w.renewalDate IS NOT NULL AND w.renewalDate <> ''"
    );
    $blankLeft = (int) Database::scalar(
        "SELECT COUNT(*) FROM `User` u
         LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
           AND (w.renewalDate IS NULL OR w.renewalDate = '' OR w.renewalDate = '0000-00-00 00:00:00')"
    );

    echo json_encode([
        'success' => true,
        'restoredPrior' => $restoredPrior,
        'fromPayments' => $fromPayments,
        'withRenewalNow' => $withDate,
        'blankLeft' => $blankLeft,
        'message' => "Restored {$restoredPrior} prior dates; applied {$fromPayments} from paid orders. {$withDate} accounts have Renewal Due now.",
    ], JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
