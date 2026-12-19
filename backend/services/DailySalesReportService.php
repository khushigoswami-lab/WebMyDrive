<?php
/**
 * DailySalesReportService
 *
 * Builds and emails the daily WebMyDrive-branded report to sales@technodoc.in
 * containing ONLY:
 *   1. Accounts that just expired (yesterday) or are due today
 *   2. Accounts with renewals due tomorrow
 */

declare(strict_types=1);

class DailySalesReportService
{
    /**
     * @param string[] $recipients
     * @return array<string, mixed>
     */
    public static function sendReport(
        array $recipients = ['sales@technodoc.in'],
        bool $force = false,
        bool $dryRun = false
    ): array {
        date_default_timezone_set('Asia/Kolkata');

        $yesterday  = date('Y-m-d', strtotime('-1 day'));
        $today      = date('Y-m-d');
        $tomorrow   = date('Y-m-d', strtotime('+1 day'));
        $now        = date('Y-m-d H:i:s');
        $markerDir  = BASE_PATH . '/logs';
        $markerFile = $markerDir . "/daily-sales-report-{$today}.sent";

        $cleanRecipients = array_values(array_unique(array_filter(array_map(
            static fn(string $e): string => trim($e),
            $recipients
        ), static fn(string $e): bool => filter_var($e, FILTER_VALIDATE_EMAIL) !== false)));

        if (empty($cleanRecipients)) {
            $cleanRecipients = ['sales@technodoc.in'];
        }

        if (!$dryRun && !$force && file_exists($markerFile)) {
            return [
                'success' => true,
                'status'  => 'skipped',
                'reason'  => 'already_sent_today',
                'date'    => $today,
            ];
        }

        $allAccounts = Database::query(
            "SELECT
                u.id AS userId,
                u.name,
                u.companyName,
                u.email,
                u.recoveryEmail,
                u.phone,
                w.status AS wsStatus,
                w.billingPeriod,
                w.renewalDate AS wsRenewalDate,
                p.name AS planName,
                p.storageGB,
                inv_agg.maxRenewalDate AS invMaxRenewalDate,
                inv_agg.lastInvoiceNumber,
                DATE(COALESCE(inv_agg.maxRenewalDate, w.renewalDate)) AS effectiveRenewalDate
             FROM `User` u
             LEFT JOIN (
                SELECT w1.userId, w1.planId, w1.status, w1.billingPeriod, w1.renewalDate
                FROM `Workspace` w1
                INNER JOIN (
                    SELECT userId, MAX(id) AS maxId FROM `Workspace` GROUP BY userId
                ) w2 ON w2.maxId = w1.id
             ) w ON w.userId = u.id
             LEFT JOIN `Plan` p ON p.id = w.planId
             LEFT JOIN (
                SELECT
                    i1.userId,
                    MAX(COALESCE(i1.renewalDate, i1.expiryDate)) AS maxRenewalDate,
                    SUBSTRING_INDEX(
                        GROUP_CONCAT(i1.invoiceNumber ORDER BY i1.invoiceDate DESC, i1.id DESC SEPARATOR ','),
                        ',',
                        1
                    ) AS lastInvoiceNumber
                FROM `invoices` i1
                WHERE i1.userId IS NOT NULL
                  AND UPPER(COALESCE(i1.status, '')) NOT IN ('CANCELLED', 'VOID', 'REFUNDED', 'FAILED', 'PENDING')
                GROUP BY i1.userId
             ) inv_agg ON inv_agg.userId = u.id
             WHERE u.deletedAt IS NULL
               AND COALESCE(u.isDisabled, 0) = 0
               AND UPPER(u.role) NOT IN ('SUPERADMIN', 'ADMIN')
               AND COALESCE(inv_agg.maxRenewalDate, w.renewalDate) IS NOT NULL
               AND DATE(COALESCE(inv_agg.maxRenewalDate, w.renewalDate)) BETWEEN :yesterday AND :tomorrow
             ORDER BY effectiveRenewalDate ASC, u.id ASC",
            [':yesterday' => $yesterday, ':tomorrow' => $tomorrow]
        );

        $justExpiredRows = [];
        $tomorrowRows    = [];

        foreach ($allAccounts as $row) {
            $eff = substr((string) ($row['effectiveRenewalDate'] ?? ''), 0, 10);
            if ($eff === $tomorrow) {
                $tomorrowRows[] = $row;
            } elseif ($eff === $yesterday || $eff === $today) {
                $justExpiredRows[] = $row;
            }
        }

        $justExpiredCount = count($justExpiredRows);
        $tomorrowCount    = count($tomorrowRows);
        $totalCount       = $justExpiredCount + $tomorrowCount;

        if ($dryRun) {
            return [
                'success'          => true,
                'status'           => 'dry_run',
                'justExpiredCount' => $justExpiredCount,
                'tomorrowCount'    => $tomorrowCount,
                'justExpired'      => $justExpiredRows,
                'tomorrow'         => $tomorrowRows,
            ];
        }

        $todayFmt     = date('d M Y');
        $yesterdayFmt = date('d M Y', strtotime($yesterday));
        $tomorrowFmt  = date('d M Y', strtotime($tomorrow));
        $dateLabel    = date('d M Y, h:i A') . ' IST';
        $siteBase     = rtrim(SITE_URL ?: 'https://webmydrive.com', '/');
        $gapsUrl      = htmlspecialchars($siteBase . '/admin/invoices', ENT_QUOTES, 'UTF-8');
        $logoUrl      = htmlspecialchars($siteBase . '/Logo-2.png', ENT_QUOTES, 'UTF-8');
        $bgUrl        = htmlspecialchars($siteBase . '/hero_background.png', ENT_QUOTES, 'UTF-8');

        $subject = "WebMyDrive Renewals & Just Expired ({$todayFmt}) — {$justExpiredCount} Just Expired/Due Today, {$tomorrowCount} Due Tomorrow";

        $justExpiredHtml = self::buildSectionHtml(
            "Just Expired / Due Today ({$justExpiredCount})",
            "Accounts that expired yesterday ({$yesterdayFmt}) or are due today ({$todayFmt}).",
            $justExpiredRows,
            'expired',
            $today
        );

        $tomorrowHtml = self::buildSectionHtml(
            "Renewals Due Tomorrow — {$tomorrowFmt} ({$tomorrowCount})",
            "Accounts whose renewal date is tomorrow ({$tomorrowFmt}).",
            $tomorrowRows,
            'tomorrow',
            $today
        );

        $wrappedHtml = <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{$subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef6ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" background="{$bgUrl}" style="background-color:#eef6ff;background-image:url('{$bgUrl}');background-size:cover;background-position:center top;background-repeat:no-repeat;padding:32px 16px;">
    <tr>
      <td align="center" background="{$bgUrl}" style="background-image:url('{$bgUrl}');background-size:cover;background-position:center top;background-repeat:no-repeat;">
        <table width="740" cellpadding="0" cellspacing="0" style="max-width:740px;width:100%;background-color:rgba(255,255,255,0.95);border-radius:16px;overflow:hidden;border:1px solid #bae6fd;box-shadow:0 12px 32px rgba(14,116,144,0.12);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#f8fafc 0%,#e0f2fe 55%,#bae6fd 100%);padding:20px 28px;border-bottom:2px solid #0ea5e9;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <img src="{$logoUrl}" alt="WebMyDrive" height="36" style="display:block;height:36px;width:auto;border:0;">
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <div style="color:#0f172a;font-size:15px;font-weight:700;letter-spacing:-0.2px;">Daily Renewal Alert</div>
                    <div style="color:#0369a1;font-size:12px;margin-top:2px;font-weight:500;">{$dateLabel}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:26px 28px;background-color:#ffffff;">
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:18px;">
                <tr>
                  <td width="32%" style="background-color:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:12px 14px;">
                    <div style="font-size:11px;font-weight:700;color:#9a3412;text-transform:uppercase;">Just Expired / Due Today</div>
                    <div style="font-size:22px;font-weight:800;color:#ea580c;margin-top:4px;">{$justExpiredCount}</div>
                  </td>
                  <td width="2%"></td>
                  <td width="32%" style="background-color:#ecfeff;border:1px solid #a5f3fc;border-radius:10px;padding:12px 14px;">
                    <div style="font-size:11px;font-weight:700;color:#155e75;text-transform:uppercase;">Due Tomorrow ({$tomorrowFmt})</div>
                    <div style="font-size:22px;font-weight:800;color:#0891b2;margin-top:4px;">{$tomorrowCount}</div>
                  </td>
                  <td width="2%"></td>
                  <td width="32%" style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;">
                    <div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Total</div>
                    <div style="font-size:22px;font-weight:800;color:#0f172a;margin-top:4px;">{$totalCount}</div>
                  </td>
                </tr>
              </table>

              {$justExpiredHtml}
              {$tomorrowHtml}

              <div style="text-align:center;margin-top:22px;">
                <a href="{$gapsUrl}" style="display:inline-block;background:linear-gradient(135deg,#0891b2,#0284c7);color:#ffffff;padding:11px 26px;border-radius:8px;font-size:14px;font-weight:600;text-decoration:none;">
                  Open Invoice Gaps &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f1f5f9;padding:14px 28px;text-align:center;color:#475569;font-size:11px;border-top:1px solid #e2e8f0;">
              WebMyDrive Cloud Storage Portal &bull; webmydrive.com
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
HTML;

        $plainLines = [
            "WebMyDrive Renewals & Just Expired ({$dateLabel})",
            "Just Expired / Due Today: {$justExpiredCount} | Due Tomorrow ({$tomorrowFmt}): {$tomorrowCount}",
            '',
            '--- JUST EXPIRED / DUE TODAY ---',
        ];
        foreach ($justExpiredRows as $i => $r) {
            $plainLines[] = ($i + 1) . ". {$r['email']} | Renewal: {$r['effectiveRenewalDate']} | {$r['planName']}";
        }
        $plainLines[] = '';
        $plainLines[] = "--- RENEWALS DUE TOMORROW ({$tomorrowFmt}) ---";
        foreach ($tomorrowRows as $i => $r) {
            $plainLines[] = ($i + 1) . ". {$r['email']} | Renewal: {$r['effectiveRenewalDate']} | {$r['planName']}";
        }
        $plainBody = implode("\n", $plainLines);

        $sentTo = [];
        $failed = [];
        foreach ($cleanRecipients as $to) {
            if (EmailService::send($to, $subject, $wrappedHtml, $plainBody)) {
                $sentTo[] = $to;
            } else {
                $failed[] = $to;
            }
        }

        if (!empty($sentTo)) {
            if (!is_dir($markerDir)) {
                @mkdir($markerDir, 0755, true);
            }
            @file_put_contents(
                $markerFile,
                "Sent justExpired={$justExpiredCount}, tomorrow={$tomorrowCount} to " . implode(',', $sentTo) . " at {$now} IST\n"
            );
            Logger::info('[Cron/DailySalesReport] Sent to ' . implode(', ', $sentTo) . " (justExpired={$justExpiredCount}, tomorrow={$tomorrowCount})");
        }

        return [
            'success'          => empty($failed),
            'status'           => empty($failed) ? 'sent' : 'partial_or_failed',
            'sentTo'           => $sentTo,
            'failed'           => $failed,
            'justExpiredCount' => $justExpiredCount,
            'tomorrowCount'    => $tomorrowCount,
            'date'             => $today,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $rows
     */
    private static function buildSectionHtml(
        string $title,
        string $subtitle,
        array $rows,
        string $mode,
        string $today
    ): string {
        $count = count($rows);

        $headHtml = <<<HTML
<div style="margin:20px 0 8px;">
  <h3 style="margin:0;font-size:15px;font-weight:700;color:#0f172a;">{$title}</h3>
  <p style="margin:2px 0 0;font-size:12px;color:#64748b;">{$subtitle}</p>
</div>
HTML;

        if ($count === 0) {
            return $headHtml . <<<HTML
<div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;color:#64748b;margin-bottom:14px;">
  No accounts in this category today.
</div>
HTML;
        }

        $rowsHtml = '';
        foreach ($rows as $i => $row) {
            $num         = $i + 1;
            $name        = trim((string) ($row['companyName'] ?: ($row['name'] ?: $row['email'])));
            $email       = (string) ($row['email'] ?? '-');
            $recovery    = trim((string) ($row['recoveryEmail'] ?? '')) ?: '-';
            $phone       = trim((string) ($row['phone'] ?? '')) ?: '-';
            $rawPlan     = trim((string) ($row['planName'] ?? '')) ?: 'Cloud Storage';
            $planStorage = ZohoFlowHelper::formatPlanNameWithStorage($rawPlan, (int) ($row['storageGB'] ?? 0));
            $billing     = strtoupper((string) ($row['billingPeriod'] ?? 'YEARLY'));
            $invNo       = trim((string) ($row['lastInvoiceNumber'] ?? '')) ?: '-';
            $renewalRaw  = (string) ($row['effectiveRenewalDate'] ?? '');
            $renewalDate = $renewalRaw !== '' ? substr($renewalRaw, 0, 10) : '-';

            if ($mode === 'tomorrow') {
                $statusLabel = 'Renews tomorrow';
                $badgeBg     = '#ecfeff';
                $badgeBorder = '#a5f3fc';
                $badgeColor  = '#0e7490';
            } elseif ($renewalDate === $today) {
                $statusLabel = 'Due today';
                $badgeBg     = '#fffbeb';
                $badgeBorder = '#fde68a';
                $badgeColor  = '#b45309';
            } else {
                $statusLabel = 'Expired yesterday';
                $badgeBg     = '#fef2f2';
                $badgeBorder = '#fecaca';
                $badgeColor  = '#dc2626';
            }

            $rowBg     = ($i % 2 === 1) ? 'background-color:#f8fafc;' : 'background-color:#ffffff;';
            $eName     = htmlspecialchars($name, ENT_QUOTES, 'UTF-8');
            $eEmail    = htmlspecialchars($email, ENT_QUOTES, 'UTF-8');
            $eRecovery = htmlspecialchars($recovery, ENT_QUOTES, 'UTF-8');
            $ePhone    = htmlspecialchars($phone, ENT_QUOTES, 'UTF-8');
            $ePlan     = htmlspecialchars($planStorage, ENT_QUOTES, 'UTF-8');
            $eBilling  = htmlspecialchars($billing, ENT_QUOTES, 'UTF-8');
            $eInvNo    = htmlspecialchars($invNo, ENT_QUOTES, 'UTF-8');
            $eRenewal  = htmlspecialchars($renewalDate, ENT_QUOTES, 'UTF-8');
            $eStatus   = htmlspecialchars($statusLabel, ENT_QUOTES, 'UTF-8');

            $rowsHtml .= <<<HTML
<tr style="{$rowBg}border-bottom:1px solid #e2e8f0;">
  <td style="padding:10px 10px;color:#64748b;font-weight:600;vertical-align:top;font-size:12px;">{$num}</td>
  <td style="padding:10px 10px;vertical-align:top;">
    <div style="font-weight:600;color:#0f172a;font-size:13px;">{$eName}</div>
    <div style="font-size:12px;color:#0284c7;">{$eEmail}</div>
    <div style="font-size:11px;color:#64748b;margin-top:2px;">Recovery: {$eRecovery} &bull; {$ePhone}</div>
  </td>
  <td style="padding:10px 10px;color:#334155;vertical-align:top;font-size:12px;">
    <div style="font-weight:600;color:#0f172a;">{$ePlan}</div>
    <div style="font-size:11px;color:#64748b;">{$eBilling} &bull; Last Inv: {$eInvNo}</div>
  </td>
  <td style="padding:10px 10px;color:#334155;vertical-align:top;font-size:12px;white-space:nowrap;">
    <div style="font-weight:600;font-family:monospace;">{$eRenewal}</div>
  </td>
  <td align="center" style="padding:10px 10px;vertical-align:top;white-space:nowrap;">
    <span style="display:inline-block;background-color:{$badgeBg};color:{$badgeColor};border:1px solid {$badgeBorder};font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;">
      {$eStatus}
    </span>
  </td>
</tr>
HTML;
        }

        return $headHtml . <<<HTML
<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;font-size:13px;margin-bottom:16px;">
  <thead>
    <tr style="background-color:#f1f5f9;border-bottom:1px solid #cbd5e1;">
      <th align="left" style="padding:10px 10px;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">#</th>
      <th align="left" style="padding:10px 10px;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Customer / Account</th>
      <th align="left" style="padding:10px 10px;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Plan &amp; Last Invoice</th>
      <th align="left" style="padding:10px 10px;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Renewal Date</th>
      <th align="center" style="padding:10px 10px;font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;">Status</th>
    </tr>
  </thead>
  <tbody>
    {$rowsHtml}
  </tbody>
</table>
HTML;
    }
}
