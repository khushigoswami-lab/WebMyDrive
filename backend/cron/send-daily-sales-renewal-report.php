<?php
/**
 * WebMyDrive — Daily Overdue & Next-Day Renewal Digest for sales@technodoc.in
 *
 * Usage (cPanel Cron — e.g. 9:00 AM IST daily):
 *   0 9 * * * /usr/local/bin/php /home/wmdadmin/public_html/backend/cron/send-daily-sales-renewal-report.php
 *
 * Optional flags:
 *   --dry-run   Print matched accounts without sending email
 *   --force     Send even if already sent today
 */

declare(strict_types=1);

define('BASE_PATH', dirname(__DIR__));
define('CRON_MODE', true);

require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/helpers/ZohoFlowHelper.php';
require BASE_PATH . '/services/EmailService.php';
require BASE_PATH . '/services/DailySalesReportService.php';

$args     = $argv ?? [];
$isDryRun = in_array('--dry-run', $args, true);
$isForce  = in_array('--force', $args, true);

try {
    $res = DailySalesReportService::sendReport(['sales@technodoc.in'], $isForce, $isDryRun);
    echo json_encode($res, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . "\n";
    exit(!empty($res['success']) ? 0 : 1);
} catch (Throwable $e) {
    Logger::error('[Cron/DailySalesReport] Fatal error: ' . $e->getMessage());
    fwrite(STDERR, 'ERROR: ' . $e->getMessage() . "\n");
    exit(1);
}
