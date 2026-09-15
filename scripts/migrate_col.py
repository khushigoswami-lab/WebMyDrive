import ftplib
import urllib.request
import io

php_code = """<?php
define('BASE_PATH', __DIR__ . '/backend');
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';

try {
    $cols = Database::query("SHOW COLUMNS FROM `User` LIKE 'hasAdminAccess'");
    if (empty($cols)) {
        Database::query("ALTER TABLE `User` ADD COLUMN hasAdminAccess TINYINT NOT NULL DEFAULT 0 AFTER first_login");
        echo "Added column hasAdminAccess to User table.\\n";
    } else {
        echo "Column hasAdminAccess already exists in User table.\\n";
    }
} catch (Exception $e) {
    echo "Migration error: " . $e->getMessage() . "\\n";
}
"""

ftp = ftplib.FTP('test.webmydrive.com')
ftp.login('wmdtest', 'Support_1123')
ftp.cwd('public_html')

ftp.storbinary('STOR _migrate_col.php', io.BytesIO(php_code.encode('utf-8')))
ftp.quit()

req = urllib.request.Request(
    'http://test.webmydrive.com/_migrate_col.php',
    headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0'}
)
try:
    with urllib.request.urlopen(req, timeout=30) as resp:
        print(resp.read().decode('utf-8'))
except Exception as e:
    print('HTTP Error:', e)

ftp = ftplib.FTP('test.webmydrive.com')
ftp.login('wmdtest', 'Support_1123')
ftp.cwd('public_html')
try:
    ftp.delete('_migrate_col.php')
except:
    pass
ftp.quit()
