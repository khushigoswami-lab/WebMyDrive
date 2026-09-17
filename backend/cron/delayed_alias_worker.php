<?php
/**
 * WebMyDrive — Delayed Alias Deletion Worker
 *
 * Runs either:
 * 1. Detached background worker for a specific rename:
 *    php delayed_alias_worker.php --workspaceEmail=... --aliasEmail=... --delay=180
 * 2. Scheduled/periodic batch processor for all pending deletions:
 *    php delayed_alias_worker.php --batch
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/env.php';
require_once __DIR__ . '/../services/GoogleWorkspaceService.php';
require_once __DIR__ . '/../services/Logger.php';

// Parse CLI options
$options = getopt('', ['workspaceEmail:', 'aliasEmail:', 'delay:', 'batch']);

$delay = isset($options['delay']) ? (int)$options['delay'] : 0;
if ($delay > 0) {
    Logger::info("[DelayedAliasWorker] Sleeping for $delay seconds before deleting alias...");
    sleep($delay);
}

// 1. If specific target passed
if (!empty($options['workspaceEmail']) && !empty($options['aliasEmail'])) {
    $workspaceEmail = trim((string)$options['workspaceEmail']);
    $aliasEmail     = trim((string)$options['aliasEmail']);
    deleteAliasRecord($workspaceEmail, $aliasEmail);
}

// 2. Process all pending matured deletions in PendingAliasDeletion
processMaturedDeletions();

function deleteAliasRecord(string $workspaceEmail, string $aliasEmail): bool
{
    Logger::info("[DelayedAliasWorker] Deleting alias $aliasEmail from $workspaceEmail...");
    $gwsResult = GoogleWorkspaceService::deleteUserAlias($workspaceEmail, $aliasEmail);

    $now = date('Y-m-d H:i:s');
    $errMsg = $gwsResult['error'] ?? '';
    $isSuccess = $gwsResult['success'] 
        || ($gwsResult['skipped'] ?? false) 
        || str_contains(strtolower($errMsg), 'not found') 
        || str_contains(strtolower($errMsg), 'does not exist');

    if ($isSuccess) {
        Database::execute(
            "UPDATE `PendingAliasDeletion` SET status = 'COMPLETED', updatedAt = :now WHERE workspaceEmail = :w AND aliasEmail = :a AND status = 'PENDING'",
            [':now' => $now, ':w' => $workspaceEmail, ':a' => $aliasEmail]
        );
        Database::execute(
            "DELETE FROM `UserAlias` WHERE aliasEmail = :a",
            [':a' => $aliasEmail]
        );
        Logger::info("[DelayedAliasWorker] Successfully deleted alias $aliasEmail from $workspaceEmail");
        return true;
    } else {
        Database::execute(
            "UPDATE `PendingAliasDeletion` SET status = 'FAILED', attempts = attempts + 1, error = :err, updatedAt = :now WHERE workspaceEmail = :w AND aliasEmail = :a AND status = 'PENDING'",
            [':err' => $errMsg ?: 'Unknown error', ':now' => $now, ':w' => $workspaceEmail, ':a' => $aliasEmail]
        );
        Logger::error("[DelayedAliasWorker] Failed to delete alias $aliasEmail: " . $errMsg);
        return false;
    }
}

function processMaturedDeletions(): void
{
    try {
        $matured = Database::query(
            "SELECT id, workspaceEmail, aliasEmail FROM `PendingAliasDeletion`
             WHERE status = 'PENDING' AND scheduledAt <= NOW()
             LIMIT 20"
        );
        foreach ($matured as $item) {
            deleteAliasRecord($item['workspaceEmail'], $item['aliasEmail']);
        }
    } catch (Throwable $e) {
        Logger::error("[DelayedAliasWorker] processMaturedDeletions failed: " . $e->getMessage());
    }
}
