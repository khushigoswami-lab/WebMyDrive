import ftplib
import urllib.request
import ssl
import time

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'application/json'
}

worker_php = """<?php
require_once __DIR__ . '/../config/env.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/Logger.php';
require_once __DIR__ . '/../services/GoogleWorkspaceService.php';

header('Content-Type: application/json');

$users = Database::query("
    SELECT u.id, u.email, w.primaryEmail AS wsEmail
    FROM `User` u
    LEFT JOIN `Workspace` w ON w.userId = u.id
    WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL
    ORDER BY u.storageUsed ASC
    LIMIT 35
");

$updated = 0;
$results = [];

foreach ($users as $u) {
    $email = strtolower(trim((string)($u['wsEmail'] ?: $u['email'])));
    if (!str_contains($email, '@webmydrive.com') && !str_contains($email, '@')) continue;
    
    try {
        $info = GoogleWorkspaceService::getStorageInfo($email);
        $used = $info ? (int)$info['used'] : 0;
        
        $sd = GoogleWorkspaceService::listMemberSharedDrivesForEmail($email);
        $sdCount = count($sd);
        $sdStorage = 0;
        foreach ($sd as $d) {
            $sdStorage += (int)(($d['storage_mb'] ?? 0) * 1048576);
        }
        
        $total = $used + $sdStorage;
        
        Database::execute(
            "UPDATE `User` SET storageUsed = :used, sharedDrivesCount = :sdc, sharedDrivesStorage = :sds WHERE id = :id",
            [':used' => $total, ':sdc' => $sdCount, ':sds' => $sdStorage, ':id' => $u['id']]
        );
        $updated++;
        $results[] = ['email' => $email, 'used' => $total, 'personal' => $used, 'sdCount' => $sdCount];
    } catch (Throwable $e) {
        $results[] = ['email' => $email, 'error' => $e->getMessage()];
    }
}

echo json_encode(['updated' => $updated, 'total' => count($users), 'results' => $results]);
"""

ftp = ftplib.FTP('webmydrive.com')
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
import io
ftp.storbinary('STOR public_html/backend/public/worker_storage_sync.php', io.BytesIO(worker_php.encode('utf-8')))
ftp.quit()

print("Uploaded worker_storage_sync.php. Triggering...")
req = urllib.request.Request('https://webmydrive.com/backend/public/worker_storage_sync.php', headers=headers)
with urllib.request.urlopen(req, context=ctx, timeout=90) as r:
    resp = r.read().decode('utf-8')
    print("Response:")
    print(resp[:500] + "..." if len(resp) > 500 else resp)

# Cleanup
ftp = ftplib.FTP('webmydrive.com')
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
try:
    ftp.delete('public_html/backend/public/worker_storage_sync.php')
    print("Cleaned up worker script.")
except Exception as e:
    print(f"Cleanup error: {e}")
ftp.quit()
