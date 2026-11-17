<?php
/**
 * One-shot: clear invented Google+1y renewal dates; set Renewal Due from last PAID order + 1 year.
 * Delete after running.
 */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

$expected = 'WMD_BACKFILL_RENEWALS_2026';
if (!hash_equals($expected, (string) ($_GET['token'] ?? ''))) {
    http_response_code(403);
    echo json_encode(['error' => 'Forbidden']);
    exit;
}

require_once dirname(__DIR__) . '/config/env.php';
require_once dirname(__DIR__) . '/config/database.php';

try {
    $fromPayments = 0;
    $clearedFake = 0;

    $paid = Database::query(
        "SELECT w.id AS wsId,
                (SELECT MAX(o.createdAt) FROM `Order` o
                  WHERE o.userId = u.id
                    AND (o.status = 'PAID' OR o.status = 'paid'
                         OR (o.gatewayTxId IS NOT NULL AND o.gatewayTxId <> '' AND o.gatewayTxId <> 'MANUAL_IMPORT')))
                  AS lastPaidAt
         FROM `User` u
         INNER JOIN `Workspace` w ON w.id = (
             SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1
         )
         WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND (u.deletedAt IS NULL)
         HAVING lastPaidAt IS NOT NULL"
    );
    foreach ($paid as $r) {
        $ts = strtotime('+1 year', strtotime((string) $r['lastPaidAt']));
        if ($ts === false) continue;
        Database::execute(
            'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :id',
            [':rd' => date('Y-m-d H:i:s', $ts), ':now' => date('Y-m-d H:i:s'), ':id' => $r['wsId']]
        );
        $fromPayments++;
    }

    $fake = Database::query(
        "SELECT w.id AS wsId
         FROM `Workspace` w
         INNER JOIN `User` u ON u.id = w.userId
         LEFT JOIN `ExistingUser` eu ON eu.linkedUserId = u.id
         LEFT JOIN `ExistingUser` eu2 ON eu2.username = u.email
         WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND (u.deletedAt IS NULL)
           AND w.renewalDate IS NOT NULL
           AND COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt) IS NOT NULL
           AND DATE(w.renewalDate) = DATE_ADD(DATE(COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt)), INTERVAL 1 YEAR)
           AND NOT EXISTS (
               SELECT 1 FROM `Order` o
               WHERE o.userId = u.id
                 AND (o.status = 'PAID' OR o.status = 'paid'
                      OR (o.gatewayTxId IS NOT NULL AND o.gatewayTxId <> '' AND o.gatewayTxId <> 'MANUAL_IMPORT'))
           )"
    );
    foreach ($fake as $r) {
        Database::execute(
            'UPDATE `Workspace` SET renewalDate = NULL, updatedAt = :now WHERE id = :id',
            [':now' => date('Y-m-d H:i:s'), ':id' => $r['wsId']]
        );
        $clearedFake++;
    }

    $withDate = (int) Database::scalar(
        "SELECT COUNT(*) FROM `Workspace` w
         INNER JOIN `User` u ON u.id = w.userId
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
           AND w.renewalDate IS NOT NULL AND w.renewalDate <> ''"
    );
    $blank = (int) Database::scalar(
        "SELECT COUNT(*) FROM `User` u
         LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
         WHERE u.role NOT IN ('SUPERADMIN','ADMIN') AND u.deletedAt IS NULL
           AND (w.renewalDate IS NULL OR w.renewalDate = '' OR w.renewalDate = '0000-00-00 00:00:00')"
    );

    echo json_encode([
        'success' => true,
        'fromPayments' => $fromPayments,
        'clearedFake' => $clearedFake,
        'withRealOrKeptDate' => $withDate,
        'blankNeedImportBoxes' => $blank,
        'message' => "Synced {$fromPayments} from payments; cleared {$clearedFake} fake Google dates; {$blank} still need Import Last Payment / Renewal boxes.",
    ], JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
