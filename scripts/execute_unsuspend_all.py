import ftplib
import urllib.request
import json
import time
import io

php_code = r'''<?php
header('Content-Type: application/json');
set_time_limit(180);

define('BASE_PATH', __DIR__ . '/backend');
require_once BASE_PATH . '/config/env.php';
require_once BASE_PATH . '/config/database.php';
require_once BASE_PATH . '/helpers/Logger.php';
require_once BASE_PATH . '/services/GoogleWorkspaceService.php';

$action = $_GET['action'] ?? 'run_batch';
$limit  = (int) ($_GET['limit'] ?? 25);
$offset = (int) ($_GET['offset'] ?? 0);

if ($action === 'clear_grace') {
    $affected = Database::execute("UPDATE `Workspace` SET graceExpiry = NULL WHERE graceExpiry IS NOT NULL");
    echo json_encode(['success' => true, 'action' => 'clear_grace', 'cleared_workspaces' => $affected]);
    exit;
}

if ($action === 'get_counts') {
    $suspended = Database::query("
        SELECT w.id, w.userId, u.email, w.status, w.graceExpiry, w.updatedAt
          FROM `Workspace` w
          JOIN `User` u ON u.id = w.userId
         WHERE w.status = 'SUSPENDED'
         ORDER BY w.id ASC
    ");
    $hasGrace = Database::query("
        SELECT COUNT(*) as cnt FROM `Workspace` WHERE graceExpiry IS NOT NULL
    ");
    echo json_encode([
        'total_suspended' => count($suspended),
        'suspended_list'  => $suspended,
        'has_grace_count' => (int) ($hasGrace[0]['cnt'] ?? 0)
    ]);
    exit;
}

// Default: run unsuspend batch
$workspaces = Database::query(
    "SELECT w.id as wsId, w.userId, w.metadata, w.googleCustomerId, u.email, u.name
       FROM `Workspace` w
       JOIN `User` u ON u.id = w.userId
      WHERE w.status = 'SUSPENDED'
      ORDER BY w.id ASC
      LIMIT :limit",
    [':limit' => $limit]
);

$now = date('Y-m-d H:i:s');
$results = [];

foreach ($workspaces as $ws) {
    $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
    $wsEmail = $meta['email'] ?? $ws['googleCustomerId'] ?? $ws['email'] ?? null;
    $gwsSuccess = false;
    $gwsError = null;

    if ($wsEmail && class_exists('GoogleWorkspaceService')) {
        try {
            if (GoogleWorkspaceService::isProvisioned($wsEmail)) {
                $gwsSuccess = GoogleWorkspaceService::unsuspendUser($wsEmail);
            } else {
                $gwsError = 'Not provisioned in GWS';
            }
        } catch (Throwable $e) {
            $gwsError = $e->getMessage();
        }
    }

    // Update MySQL Workspace
    Database::execute(
        "UPDATE `Workspace` SET status = 'ACTIVE', graceExpiry = NULL, updatedAt = :now WHERE id = :id",
        [':now' => $now, ':id' => (int)$ws['wsId']]
    );

    // Update MySQL User
    Database::execute(
        "UPDATE `User` SET isDisabled = 0, deletedAt = NULL, scheduledGwsDeleteAt = NULL, updatedAt = :now WHERE id = :uid",
        [':now' => $now, ':uid' => (int)$ws['userId']]
    );

    $results[] = [
        'wsId'       => $ws['wsId'],
        'userId'     => $ws['userId'],
        'email'      => $wsEmail,
        'gwsSuccess' => $gwsSuccess,
        'gwsError'   => $gwsError,
        'dbStatus'   => 'ACTIVE'
    ];
}

echo json_encode([
    'success'         => true,
    'processed_count' => count($results),
    'results'         => $results
], JSON_PRETTY_PRINT);
'''

def main():
    print("Connecting to FTP to deploy action_unsuspend_all.php...")
    ftp = ftplib.FTP('webmydrive.com', timeout=30)
    ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
    ftp.storbinary('STOR public_html/action_unsuspend_all.php', io.BytesIO(php_code.encode('utf-8')))
    ftp.quit()
    print("Worker deployed to public_html/action_unsuspend_all.php")

    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json'
    }

    def fetch_url(url):
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=120) as resp:
            return json.loads(resp.read().decode('utf-8'))

    # 1. Get initial count
    init_data = fetch_url('https://webmydrive.com/action_unsuspend_all.php?action=get_counts')
    total = init_data.get('total_suspended', 0)
    print(f"Total workspaces currently suspended: {total}")
    print(f"Total workspaces with graceExpiry set: {init_data.get('has_grace_count', 0)}")

    batch_num = 1
    total_unsuspended = 0

    while True:
        status_check = fetch_url('https://webmydrive.com/action_unsuspend_all.php?action=get_counts')
        remaining = status_check.get('total_suspended', 0)
        print(f"\n--- Batch {batch_num} (Remaining to unsuspend: {remaining}) ---")
        if remaining == 0:
            print("No more suspended workspaces!")
            break

        res = fetch_url('https://webmydrive.com/action_unsuspend_all.php?action=run_batch&limit=25')
        count = res.get('processed_count', 0)
        total_unsuspended += count
        for item in res.get('results', []):
            gws_status = "GWS OK" if item.get('gwsSuccess') else f"GWS ERR: {item.get('gwsError')}"
            print(f"  [ws={item['wsId']}] {item['email']} -> DB ACTIVE, {gws_status}")

        if count == 0:
            print("Processed 0 in batch, exiting loop.")
            break

        batch_num += 1
        time.sleep(1)

    # 2. Clear any lingering graceExpiry dates
    print("\n--- Clearing all lingering graceExpiry timestamps ---")
    clear_res = fetch_url('https://webmydrive.com/action_unsuspend_all.php?action=clear_grace')
    print("Clear grace result:", clear_res)

    # 3. Final verification
    final_data = fetch_url('https://webmydrive.com/action_unsuspend_all.php?action=get_counts')
    print(f"\nFinal suspended count: {final_data.get('total_suspended')}")
    print(f"Final has_grace count: {final_data.get('has_grace_count')}")

    # Clean up script
    ftp = ftplib.FTP('webmydrive.com', timeout=30)
    ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
    try:
        ftp.delete('public_html/action_unsuspend_all.php')
        print("\nCleaned up action_unsuspend_all.php from production.")
    except Exception as e:
        print("Cleanup error:", e)
    ftp.quit()

if __name__ == '__main__':
    main()
