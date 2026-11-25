import ftplib
import urllib.request
import json
import ssl
import io

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

PROD_HOST = 'webmydrive.com'
PROD_USER = 'wmdadmin'
PROD_PASS = '!<n^%M1!^Zd_B|B!K&g?~'

ftp = ftplib.FTP(PROD_HOST)
ftp.login(PROD_USER, PROD_PASS)

verification_php = """<?php
header('Content-Type: application/json');

define('BASE_PATH', __DIR__ . '/backend');
require_once BASE_PATH . '/config/env.php';
require_once BASE_PATH . '/config/database.php';

$wsCounts = Database::query("SELECT status, COUNT(*) as cnt FROM `Workspace` GROUP BY status");
$userCounts = Database::query("SELECT isDisabled, COUNT(*) as cnt FROM `User` GROUP BY isDisabled");
$suspendedList = Database::query("SELECT w.id, w.userId, u.email, w.status FROM `Workspace` w JOIN `User` u ON u.id = w.userId WHERE w.status = 'SUSPENDED'");
$disabledList = Database::query("SELECT id, email, isDisabled FROM `User` WHERE isDisabled = 1");

echo json_encode([
    'workspaces_by_status' => $wsCounts,
    'users_by_isDisabled'  => $userCounts,
    'total_suspended_workspaces' => count($suspendedList),
    'total_disabled_users' => count($disabledList),
    'time' => date('Y-m-d H:i:s')
], JSON_PRETTY_PRINT);
"""

ftp.storbinary('STOR public_html/_verify_status.php', io.BytesIO(verification_php.encode('utf-8')))
ftp.quit()

req = urllib.request.Request(
    'https://webmydrive.com/_verify_status.php',
    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36'}
)
resp = urllib.request.urlopen(req, context=ctx)
content = resp.read().decode('utf-8')
print("Production Status:")
print(content)

# Cleanup
ftp = ftplib.FTP(PROD_HOST)
ftp.login(PROD_USER, PROD_PASS)
ftp.delete('public_html/_verify_status.php')
ftp.quit()
