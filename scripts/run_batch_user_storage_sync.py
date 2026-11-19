import ftplib, urllib.request, io

script = r'''<?php
header('Content-Type: text/plain');
set_time_limit(600);
define('BASE_PATH', dirname(__DIR__));
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';
require BASE_PATH . '/services/GoogleWorkspaceService.php';

echo "=== BATCH SYNC USERS LIVE STORAGE ===\n";

$users = Database::query(
    "SELECT u.id, u.email, w.workspaceEmail 
     FROM `User` u
     LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
     WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL
     ORDER BY u.id ASC"
);

$synced = 0;
$skipped = 0;
$errors = 0;

foreach ($users as $u) {
    $wsEmail = trim((string) ($u['workspaceEmail'] ?: $u['email']));
    if (!$wsEmail || !str_contains($wsEmail, '@webmydrive.com')) {
        $skipped++;
        continue;
    }

    try {
        $info = GoogleWorkspaceService::getStorageInfo($wsEmail);
        $usedBytes = $info ? (int) $info['used'] : 0;

        $drives = GoogleWorkspaceService::getSharedDrives($wsEmail);
        $driveCount = count($drives);
        $driveBytes = 0;
        foreach ($drives as $d) {
            $driveBytes += (int) ($d['storageUsed'] ?? 0);
        }

        $totalStorage = $usedBytes + $driveBytes;

        Database::execute(
            'UPDATE `User` SET storageUsed = :used, sharedDrivesCount = :sdc, sharedDrivesStorage = :sds, updatedAt = NOW() WHERE id = :id',
            [
                ':used' => $totalStorage,
                ':sdc'  => $driveCount,
                ':sds'  => $driveBytes,
                ':id'   => $u['id'],
            ]
        );
        $synced++;
        echo "Synced: {$wsEmail} -> Total: " . round($totalStorage / 1073741824, 2) . " GB, Drives: {$driveCount}\n";
    } catch (Throwable $e) {
        $errors++;
        echo "Error {$wsEmail}: " . $e->getMessage() . "\n";
    }
}

echo "=== DONE: Synced: {$synced}, Skipped: {$skipped}, Errors: {$errors} ===\n";
'''

print("Uploading batch sync runner to webmydrive.com...")
ftp = ftplib.FTP('webmydrive.com')
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
ftp.storbinary('STOR public_html/backend/public/batch_sync_users_storage.php', io.BytesIO(script.encode('utf-8')))
ftp.quit()

print("Triggering batch sync...")
req = urllib.request.Request(
    'https://webmydrive.com/backend/public/batch_sync_users_storage.php',
    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
)

try:
    with urllib.request.urlopen(req, timeout=300) as resp:
        print(resp.read().decode('utf-8'))
except Exception as e:
    print('HTTP error:', e)

print("Cleaning up...")
ftp = ftplib.FTP('webmydrive.com')
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
try:
    ftp.delete('public_html/backend/public/batch_sync_users_storage.php')
except Exception:
    pass
ftp.quit()
print("Done!")
