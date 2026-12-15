<?php
/**
 * WebMyDrive — One-Time Year-End Unrenewed Accounts Notification (31 Dec 2026)
 *
 * Finds active accounts that have not renewed as of 2026-12-30 23:59:59 IST
 * and sends a WebMyDrive-themed summary email to sales@technodoc.in once on 2026-12-31.
 *
 * IMPORTANT:
 * - This script is READ-ONLY and NEVER suspends any portal or Google Workspace account.
 * - Runs ONLY on 2026-12-31 IST and records a lock marker so it never sends twice.
 *
 * Usage (CLI / cPanel Cron — 9:00 AM IST on 31 Dec):
 *   0 9 31 12 * /usr/bin/php /home1/wmdadmin/public_html/backend/cron/notify-overdue-30d.php
 *
 * Optional flags:
 *   --dry-run   Print matched unrenewed accounts without sending an email (works any day).
 *   --force     Bypass the 2026-12-31 date check and sent-marker guard.
 */

declare(strict_types=1);

define('BASE_PATH', dirname(__DIR__));
define('CRON_MODE', true);

require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/services/GoogleWorkspaceService.php';
require BASE_PATH . '/services/EmailService.php';

date_default_timezone_set('Asia/Kolkata');

$args       = $argv ?? [];
$isDryRun   = in_array('--dry-run', $args, true);
$isForce    = in_array('--force', $args, true);
$targetDate = '2026-12-31';
$cutoffDate = '2026-12-30 23:59:59';
$recipient  = 'sales@technodoc.in';
$today      = date('Y-m-d');
$now        = date('Y-m-d H:i:s');
$markerFile = BASE_PATH . '/logs/notify-unrenewed-2026-12-31.sent';

Logger::info("[Cron/Unrenewed31Dec] Started at {$now} IST (today={$today}, cutoff<={$cutoffDate}, dryRun=" . ($isDryRun ? 'true' : 'false') . ')');

if (!$isDryRun && !$isForce) {
    if ($today !== $targetDate) {
        echo "[{$now} IST] Skipping: scheduled for {$targetDate} only (today is {$today}).\n";
        exit(0);
    }

    if (file_exists($markerFile)) {
        echo "[{$now} IST] Skipping: one-time notification for {$targetDate} was already sent.\n";
        exit(0);
    }
}

try {
    $overdue = Database::query(
        'SELECT w.id AS workspaceId,
                w.userId,
                w.status,
                w.billingPeriod,
                w.renewalDate,
                u.name,
                u.email,
                u.recoveryEmail,
                u.phone,
                p.name AS planName
           FROM "Workspace" w
           JOIN "User" u ON u.id = w.userId
           LEFT JOIN "Plan" p ON p.id = w.planId
          WHERE w.renewalDate IS NOT NULL
            AND w.renewalDate <= :cutoff
            AND w.status = \'ACTIVE\'
            AND u.role NOT IN (\'SUPERADMIN\', \'ADMIN\')
            AND u.deletedAt IS NULL
            AND (u.isDisabled IS NULL OR u.isDisabled = 0)
          ORDER BY w.renewalDate ASC',
        [':cutoff' => $cutoffDate]
    );

    $count = count($overdue);
    Logger::info("[Cron/Unrenewed31Dec] Found {$count} unrenewed account(s) with renewalDate <= {$cutoffDate}.");

    if ($count === 0) {
        echo "[{$now} IST] No unrenewed accounts found as of {$cutoffDate}. No email sent.\n";
        exit(0);
    }

    $todayTs   = strtotime($today);
    $rowsHtml  = '';
    $rowsPlain = [];

    foreach ($overdue as $i => $row) {
        $num         = $i + 1;
        $name        = (string) ($row['name'] ?? '-');
        $email       = (string) ($row['email'] ?? '-');
        $recovery    = (string) ($row['recoveryEmail'] ?? '-');
        $phone       = (string) ($row['phone'] ?? '-');
        $plan        = (string) ($row['planName'] ?? '-');
        $billing     = strtoupper((string) ($row['billingPeriod'] ?? 'YEARLY'));
        $renewalRaw  = (string) ($row['renewalDate'] ?? '');
        $renewalDate = $renewalRaw ? date('Y-m-d', strtotime($renewalRaw)) : '-';
        $daysOverdue = $renewalRaw ? max(0, (int) floor(($todayTs - strtotime($renewalDate)) / 86400)) : 0;
        $rowBg       = ($i % 2 === 1) ? 'background-color:#f8fafc;' : '';

        $eName     = htmlspecialchars($name, ENT_QUOTES, 'UTF-8');
        $eEmail    = htmlspecialchars($email, ENT_QUOTES, 'UTF-8');
        $eRecovery = htmlspecialchars($recovery, ENT_QUOTES, 'UTF-8');
        $ePhone    = htmlspecialchars($phone, ENT_QUOTES, 'UTF-8');
        $ePlan     = htmlspecialchars($plan, ENT_QUOTES, 'UTF-8');
        $eBilling  = htmlspecialchars($billing, ENT_QUOTES, 'UTF-8');
        $eRenewal  = htmlspecialchars($renewalDate, ENT_QUOTES, 'UTF-8');

        $rowsHtml .= <<<HTML
<tr style="{$rowBg}border-bottom:1px solid #e2e8f0;">
  <td style="padding:11px 12px;color:#64748b;font-weight:600;vertical-align:top;">{$num}</td>
  <td style="padding:11px 12px;vertical-align:top;">
    <div style="font-weight:600;color:#0f172a;">{$eName}</div>
    <div style="font-size:12px;color:#2563eb;">{$eEmail}</div>
    <div style="font-size:11px;color:#64748b;margin-top:2px;">Recovery: {$eRecovery} &bull; {$ePhone}</div>
  </td>
  <td style="padding:11px 12px;color:#334155;vertical-align:top;">
    <div style="font-weight:500;">{$ePlan}</div>
    <div style="font-size:11px;color:#64748b;">{$eBilling}</div>
  </td>
  <td style="padding:11px 12px;color:#334155;vertical-align:top;">
    <div>{$eRenewal}</div>
    <div style="font-size:11px;color:#dc2626;font-weight:600;">{$daysOverdue}d overdue</div>
  </td>
  <td align="center" style="padding:11px 12px;vertical-align:top;">
    <span style="display:inline-block;background-color:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;">
      Suspend
    </span>
  </td>
</tr>
HTML;

        $rowsPlain[] = "{$num}. {$name} | {$email} | Recovery: {$recovery} | Phone: {$phone} | Plan: {$plan} ({$billing}) | Renewal: {$renewalDate} | Overdue: {$daysOverdue} days";
    }

    if ($isDryRun) {
        echo "[{$now} IST] DRY RUN — {$count} unrenewed account(s) would be emailed to {$recipient}:\n";
        echo implode("\n", $rowsPlain) . "\n";
        exit(0);
    }

    $subject   = "WebMyDrive — {$count} Unrenewed Account(s) Flagged for Suspension (31 Dec 2026)";
    $dateLabel = date('d M Y, h:i A') . ' IST';
    $adminUrl  = htmlspecialchars(rtrim(SITE_URL ?: 'https://webmydrive.com', '/') . '/admin', ENT_QUOTES, 'UTF-8');

    $innerHtml = <<<HTML
<h2 style="margin:0 0 10px;font-size:18px;color:#0f172a;">Accounts Flagged for Suspension</h2>
<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
  As of <strong>{$dateLabel}</strong>, the following <strong>{$count}</strong> active WebMyDrive account(s) have not renewed past the <strong>30 Dec 2026</strong> cutoff and require suspension.<br>
  <em>Note: No accounts have been automatically suspended.</em>
</p>

<div style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:16px 20px;margin-bottom:22px;">
  <table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;">
    <tr>
      <td style="color:#64748b;font-weight:500;">Accounts to Suspend:</td>
      <td align="right" style="font-weight:700;color:#dc2626;">{$count} User(s)</td>
    </tr>
    <tr>
      <td style="color:#64748b;font-weight:500;padding-top:6px;">Renewal Cutoff:</td>
      <td align="right" style="font-weight:600;color:#0f172a;padding-top:6px;">30 Dec 2026</td>
    </tr>
    <tr>
      <td style="color:#64748b;font-weight:500;padding-top:6px;">Report Date:</td>
      <td align="right" style="font-weight:600;color:#2563eb;padding-top:6px;">{$dateLabel}</td>
    </tr>
  </table>
</div>

<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;font-size:13px;margin-bottom:24px;">
  <thead>
    <tr style="background-color:#f8fafc;border-bottom:1px solid #cbd5e1;">
      <th align="left" style="padding:10px 12px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">#</th>
      <th align="left" style="padding:10px 12px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">User</th>
      <th align="left" style="padding:10px 12px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Plan</th>
      <th align="left" style="padding:10px 12px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Renewal Date</th>
      <th align="center" style="padding:10px 12px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Action</th>
    </tr>
  </thead>
  <tbody>
    {$rowsHtml}
  </tbody>
</table>

<div style="text-align:center;margin-bottom:8px;">
  <a href="{$adminUrl}" style="display:inline-block;background-color:#2563eb;color:#ffffff;padding:12px 28px;border-radius:8px;font-size:14px;font-weight:600;text-decoration:none;box-shadow:0 1px 2px 0 rgba(0,0,0,0.05);">
    Open Admin Portal &rarr;
  </a>
</div>
HTML;

    $wrappedHtml = EmailService::wrapTemplate($subject, $innerHtml, 720);

    $plainContent = "WebMyDrive — Unrenewed Accounts Flagged for Suspension ({$dateLabel})\n"
        . "Cutoff: 30 Dec 2026 | Total: {$count}\n"
        . "Note: No accounts have been automatically suspended.\n\n"
        . implode("\n", $rowsPlain) . "\n";

    $sent = EmailService::send($recipient, $subject, $wrappedHtml, $plainContent);

    if ($sent) {
        @file_put_contents($markerFile, "Sent {$count} accounts to {$recipient} at {$now} IST\n");
        Logger::info("[Cron/Unrenewed31Dec] Sent one-time report ({$count} accounts) to {$recipient}");
        echo "[{$now} IST] Sent one-time report ({$count} accounts) to {$recipient}.\n";
        exit(0);
    }

    Logger::error("[Cron/Unrenewed31Dec] Failed to send report to {$recipient}");
    fwrite(STDERR, "ERROR: Failed to send email to {$recipient}\n");
    exit(1);
} catch (Throwable $e) {
    Logger::error('[Cron/Unrenewed31Dec] Fatal error: ' . $e->getMessage());
    fwrite(STDERR, 'ERROR: ' . $e->getMessage() . "\n");
    exit(1);
}
