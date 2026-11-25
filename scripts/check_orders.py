import ftplib
import urllib.request
import json
import io

php_code = r'''<?php
header('Content-Type: application/json');
define('BASE_PATH', __DIR__ . '/backend');
require_once BASE_PATH . '/config/env.php';
require_once BASE_PATH . '/config/database.php';

// Check how many of the suspended workspaces have actual Orders or Invoices
$ordersCount = Database::query(
    "SELECT w.id as wsId, u.email, COUNT(o.id) as order_count, SUM(o.amount) as total_paid
       FROM `Workspace` w
       JOIN `User` u ON u.id = w.userId
       LEFT JOIN `Order` o ON o.userId = u.id AND o.status = 'PAID'
      WHERE w.status = 'SUSPENDED' AND w.updatedAt LIKE '2026-11-24 14:%'
      GROUP BY w.id, u.email"
);

$withPaidOrders = array_values(array_filter($ordersCount, function($r) {
    return (int)$r['order_count'] > 0;
}));

// Check where these renewal dates came from:
// Compare User.createdAt, Workspace.createdAt, Workspace.renewalDate
$sampleUsers = Database::query(
    "SELECT u.id, u.email, u.name, u.createdAt as uCreated,
            w.id as wsId, w.createdAt as wsCreated, w.renewalDate, w.graceExpiry,
            (SELECT COUNT(*) FROM `invoices` inv WHERE inv.userId = u.id) as inv_count
       FROM `Workspace` w
       JOIN `User` u ON u.id = w.userId
      WHERE w.status = 'SUSPENDED' AND w.updatedAt LIKE '2026-11-24 14:%'
      ORDER BY w.id ASC
      LIMIT 25"
);

echo json_encode([
    'total_suspended_yesterday' => count($ordersCount),
    'with_paid_orders_count' => count($withPaidOrders),
    'with_paid_orders_sample' => array_slice($withPaidOrders, 0, 10),
    'sample_users' => $sampleUsers
], JSON_PRETTY_PRINT);
'''

ftp = ftplib.FTP('webmydrive.com', timeout=30)
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
ftp.storbinary('STOR public_html/diag_orders_check.php', io.BytesIO(php_code.encode('utf-8')))
ftp.quit()

headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json'
}

req = urllib.request.Request('https://webmydrive.com/diag_orders_check.php', headers=headers)
try:
    with urllib.request.urlopen(req, timeout=30) as resp:
        res = json.loads(resp.read().decode('utf-8'))
        with open('orders_check_results.json', 'w') as f:
            json.dump(res, f, indent=2)
        print('Saved results to orders_check_results.json')
except Exception as e:
    print('HTTP error:', e)

ftp = ftplib.FTP('webmydrive.com', timeout=30)
ftp.login('wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~')
try:
    ftp.delete('public_html/diag_orders_check.php')
except:
    pass
ftp.quit()
