import ftplib
import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

runner_code = """<?php
require_once __DIR__ . '/../config/env.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/Logger.php';
require_once __DIR__ . '/../helpers/Response.php';
require_once __DIR__ . '/../services/GoogleWorkspaceService.php';

header('Content-Type: application/json');

try {
    GoogleWorkspaceService::ensureSharedDriveMembersTable();
    $drivesRes = GoogleWorkspaceService::syncSharedDrivesToDb();
    $membersRes = GoogleWorkspaceService::syncMembersToDb(true, 50);
    
    $counts = Database::queryOne("SELECT (SELECT COUNT(*) FROM shared_drives) AS drives, (SELECT COUNT(*) FROM shared_drive_members) AS members");
    
    echo json_encode([
        'success' => true,
        'drivesRes' => $drivesRes,
        'membersRes' => $membersRes,
        'totalDrivesInDb' => (int)($counts['drives'] ?? 0),
        'totalMembersInDb' => (int)($counts['members'] ?? 0)
    ]);
} catch (Throwable $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'trace' => $e->getTraceAsString()
    ]);
}
"""

with open('backend/public/run_shared_drives_sync.php', 'w') as f:
    f.write(runner_code)

files_to_upload = [
    ('backend/config/database.php', 'public_html/backend/config/database.php'),
    ('backend/services/GoogleWorkspaceService.php', 'public_html/backend/services/GoogleWorkspaceService.php'),
    ('backend/controllers/AdminController.php', 'public_html/backend/controllers/AdminController.php'),
    ('backend/public/index.php', 'public_html/backend/public/index.php'),
    ('backend/public/run_shared_drives_sync.php', 'public_html/backend/public/run_shared_drives_sync.php'),
]

servers = [
    ('Test', 'test.webmydrive.com', 'wmdtest', 'Support_1123'),
    ('Prod', 'webmydrive.com', 'wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~'),
]

for name, host, user, pw in servers:
    print(f"Deploying to {name} ({host})...")
    ftp = ftplib.FTP(host)
    ftp.login(user, pw)
    for local_path, remote_path in files_to_upload:
        with open(local_path, 'rb') as f:
            ftp.storbinary(f'STOR {remote_path}', f)
    ftp.quit()
    print(f"Uploaded files to {name}!")

print("\n--- Triggering Shared Drives Sync on Production ---")
try:
    req = urllib.request.Request("https://webmydrive.com/backend/public/run_shared_drives_sync.php")
    with urllib.request.urlopen(req, context=ctx, timeout=60) as resp:
        body = resp.read().decode('utf-8')
        print("Response from webmydrive.com:")
        print(body)
except Exception as e:
    print(f"Error triggering sync on prod: {e}")

# Clean up runner locally
import os
if os.path.exists('backend/public/run_shared_drives_sync.php'):
    os.remove('backend/public/run_shared_drives_sync.php')
