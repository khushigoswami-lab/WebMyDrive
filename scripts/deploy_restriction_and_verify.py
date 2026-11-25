import ftplib
import urllib.request
import json
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

PROD_HOST = 'webmydrive.com'
PROD_USER = 'wmdadmin'
PROD_PASS = '!<n^%M1!^Zd_B|B!K&g?~'

ftp = ftplib.FTP(PROD_HOST)
ftp.login(PROD_USER, PROD_PASS)

# Check and upload verification script with error reporting and config.php
verification_php = """<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);
require_once __DIR__ . '/backend/config/config.php';
require_once __DIR__ . '/backend/database/Database.php';
header('Content-Type: application/json');

$wsCounts = Database::queryAll("SELECT status, COUNT(*) as cnt FROM `Workspace` GROUP BY status");
$userCounts = Database::queryAll("SELECT isDisabled, COUNT(*) as cnt FROM `User` GROUP BY isDisabled");

echo json_encode([
    'workspaces' => $wsCounts,
    'users' => $userCounts,
    'time' => date('Y-m-d H:i:s')
]);
"""

import io
ftp.storbinary('STOR public_html/_verify_status.php', io.BytesIO(verification_php.encode('utf-8')))
ftp.quit()

print("--- Querying status from Production ---")
req = urllib.request.Request(
    'https://webmydrive.com/_verify_status.php',
    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36'}
)
resp = urllib.request.urlopen(req, context=ctx)
content = resp.read().decode('utf-8')
print("Production Response:", content)

# Cleanup verification script
ftp = ftplib.FTP(PROD_HOST)
ftp.login(PROD_USER, PROD_PASS)
ftp.delete('public_html/_verify_status.php')
print("Cleaned up verification script")
ftp.quit()
