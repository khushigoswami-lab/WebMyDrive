<?php
/**
 * CLI Cron Script: Process daily WhatsApp renewal reminders (Asia/Kolkata)
 *
 * Usage:
 *   php backend/cron/process-whatsapp-reminders.php
 */

declare(strict_types=1);

define('BASE_PATH', dirname(__DIR__));

require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';
require BASE_PATH . '/services/AiSensyService.php';
require BASE_PATH . '/services/WhatsappAutomationService.php';

date_default_timezone_set('Asia/Kolkata');

echo '[' . date('Y-m-d H:i:s') . " IST] Starting WhatsApp renewal reminder scheduler...\n";

try {
    $result = WhatsappAutomationService::runDailyScheduler(false);
    echo json_encode($result, JSON_PRETTY_PRINT) . "\n";
    exit(0);
} catch (Throwable $e) {
    Logger::error('[Cron/WhatsApp] Fatal error: ' . $e->getMessage());
    fwrite(STDERR, 'ERROR: ' . $e->getMessage() . "\n");
    exit(1);
}
