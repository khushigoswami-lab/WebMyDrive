import ftplib
import urllib.request
import json
import time

php_code = """<?php
header('Content-Type: application/json');

define('BASE_PATH', __DIR__ . '/backend');
require_once BASE_PATH . '/config/env.php';
require_once BASE_PATH . '/config/database.php';

$out = [];

// 1. Crontab
$out['crontab'] = @shell_exec('crontab -l 2>&1');

// 2. Suspended workspaces details
$out['suspended_workspaces'] = Database::query(
    "SELECT w.id, w.userId, w.planId, w.status, w.renewalDate, w.graceExpiry, w.updatedAt, w.createdAt,
            u.email, u.name, u.role, u.createdAt as userCreatedAt, p.name AS planName
       FROM `Workspace` w
       JOIN `User` u ON u.id = w.userId
       JOIN `Plan` p ON p.id = w.planId
      WHERE w.status = 'SUSPENDED'
      ORDER BY w.updatedAt DESC
      LIMIT 150"
);

// 3. Status summary
$out['status_summary'] = Database::query(
    "SELECT status, COUNT(*) as cnt FROM `Workspace` GROUP BY status"
);

// 4. Renewal date distribution for active & suspended
$out['renewal_dist'] = Database::query(
    "SELECT status,
            COUNT(*) as total,
            SUM(CASE WHEN renewalDate < NOW() THEN 1 ELSE 0 END) as past_renewal,
            SUM(CASE WHEN renewalDate >= NOW() THEN 1 ELSE 0 END) as future_renewal,
            SUM(CASE WHEN graceExpiry IS NOT NULL THEN 1 ELSE 0 END) as has_grace,
            SUM(CASE WHEN graceExpiry < NOW() THEN 1 ELSE 0 END) as grace_expired
       FROM `Workspace`
      GROUP BY status"
);

// 5. Check Audit log if exists
try {
    $out['audit_logs'] = Database::query(
        "SELECT * FROM `AuditLog` ORDER BY id DESC LIMIT 50"
    );
} catch (Throwable $e) {
    try {
        $out['audit_logs'] = Database::query(
            "SELECT * FROM `Audit` ORDER BY id DESC LIMIT 50"
        );
    } catch (Throwable $e2) {
        $out['audit_logs'] = 'No audit table: ' . $e2->getMessage();
    }
}

// 6. Check webmydrive_users_fy2026_2027 or CSV import trace
try {
    $out['recent_orders'] = Database::query(
        "SELECT id, userId, planId, amount, status, orderType, createdAt FROM `Order` ORDER BY id DESC LIMIT 20"
    );
} catch (Throwable $e) {
    $out['recent_orders'] = $e->getMessage();
}

// 7. Check if Apache access logs exist
$possible_domlogs = [
    '/etc/apache2/logs/domlogs/wmdadmin/webmydrive.com',
    '/usr/local/apache/domlogs/wmdadmin/webmydrive.com',
    dirname(__DIR__, 2) . '/access-logs/webmydrive.com',
    dirname(__DIR__, 2) . '/logs/webmydrive.com',
];
$out['access_log_path'] = 'none found';
$out['cron_hits'] = [];
foreach ($possible_domlogs as $logPath) {
    if (@file_exists($logPath) && @is_readable($logPath)) {
        $out['access_log_path'] = $logPath;
        // Search for run-renewals or cron in the log
        $lines = @shell_exec('grep -i "renewals" ' . escapeshellarg($logPath) . ' | tail -n 30');
        $out['cron_hits'] = explode("\\n", trim($lines ?: ''));
        break;
    }
}

echo json_encode($out, JSON_PRETTY_PRINT);
"""

ftp = ftplib.FTP('webmydrive.com', timeout=30)
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')

remote_file = 'public_html/diag_suspension_forensic.php'
import io
ftp.storbinary(f'STOR {remote_file}', io.BytesIO(php_code.encode('utf-8')))
print('Uploaded diagnostic script.')
ftp.quit()

headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
}

url = 'https://webmydrive.com/diag_suspension_forensic.php'
req = urllib.request.Request(url, headers=headers)
try:
    with urllib.request.urlopen(req, timeout=60) as resp:
        content = resp.read().decode('utf-8')
        with open('forensic_results.json', 'w') as f:
            f.write(content)
        print('Successfully fetched and saved results to forensic_results.json')
except Exception as e:
    print('Failed to fetch:', e)

# Clean up
ftp = ftplib.FTP('webmydrive.com', timeout=30)
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
try:
    ftp.delete(remote_file)
    print('Deleted diagnostic script.')
except Exception as e:
    print('Failed to delete:', e)
ftp.quit()
