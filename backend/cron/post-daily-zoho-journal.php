<?php
/**
 * WebMyDrive — Daily Zoho Books Website Sales Journal Cron Job
 *
 * Run once a day after midnight (for the previous day):
 *   15 0 * * * /usr/bin/php /home1/wmdadmin/public_html/backend/cron/post-daily-zoho-journal.php
 *
 * Optional manual run for a specific date:
 *   php backend/cron/post-daily-zoho-journal.php --date=2026-12-10
 */

declare(strict_types=1);

define('BASE_PATH', dirname(__DIR__));
define('CRON_MODE', true);

require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/helpers/ZohoFlowHelper.php';
require BASE_PATH . '/services/ConfigService.php';
require BASE_PATH . '/services/ZohoBooksService.php';

if (!ConfigService::isZohoDailyJournalEnabled()) {
    Logger::info('[ZohoJournal] Cron skipped — daily Zoho journal automation is disabled.');
    echo json_encode(['status' => 'skipped', 'reason' => 'disabled'], JSON_UNESCAPED_UNICODE) . PHP_EOL;
    exit(0);
}

$saleDate = '';
foreach ($argv ?? [] as $arg) {
    if (str_starts_with((string) $arg, '--date=')) {
        $saleDate = trim(substr((string) $arg, 7));
    }
}

try {
    $result = ZohoBooksService::postDailyWebsiteSalesJournal($saleDate);
    echo json_encode($result, JSON_UNESCAPED_UNICODE) . PHP_EOL;
    exit(($result['status'] ?? '') === 'error' ? 1 : 0);
} catch (Throwable $e) {
    Logger::error('[ZohoJournal] Cron failed: ' . $e->getMessage());
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()], JSON_UNESCAPED_UNICODE) . PHP_EOL;
    exit(1);
}
