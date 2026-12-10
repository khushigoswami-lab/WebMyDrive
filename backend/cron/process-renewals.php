<?php
/**
 * WebMyDrive — Renewal Cron Job
 *
 * Run daily at 9 AM via cPanel Cron:
 *   0 9 * * * /usr/bin/php /home1/wmdadmin/public_html/demo1/backend/cron/process-renewals.php
 *
 * What it does:
 *  1. Charge mandates for workspaces renewing within 7 days (auto-renew users)
 *  2. Suspend workspaces whose grace period has expired
 *  3. Send reminder emails to manual-renew users expiring in 30 and 7 days
 */

declare(strict_types=1);

// ── Bootstrap ─────────────────────────────────────────────────────────────────
define('BASE_PATH', dirname(__DIR__));
define('CRON_MODE', true);

require BASE_PATH . '/config/env.php';
require BASE_PATH . '/config/database.php';
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/helpers/ZohoFlowHelper.php';
require BASE_PATH . '/services/ZohoMandateService.php';
require BASE_PATH . '/services/ZohoBooksService.php';
require BASE_PATH . '/services/SalesEntryService.php';
require BASE_PATH . '/services/ConfigService.php';
require BASE_PATH . '/services/EmailService.php';
require BASE_PATH . '/services/GoogleWorkspaceService.php';
require BASE_PATH . '/helpers/CsvHelper.php';
require BASE_PATH . '/services/QuotationService.php';

$now      = date('Y-m-d H:i:s');
$today    = date('Y-m-d');
$in7days  = date('Y-m-d H:i:s', strtotime('+7 days'));
$in30days = date('Y-m-d H:i:s', strtotime('+30 days'));

Logger::info('[Cron] process-renewals started at ' . $now);

if ($today <= '2026-12-30') {
    Logger::info('[Cron] Automated renewals and reminder emails are paused until after 2026-12-30.');
    exit(0);
}

// ── 1. Auto-renew: charge mandates due within 7 days ─────────────────────────
$autoRenewDue = Database::query(
    'SELECT w.*, u.email, u.recoveryEmail, u.phone, u.name, p.name AS planName, p.price AS planPrice,
            p.monthlyPrice, p.priceQuarterlyINR, p.id AS planId
       FROM "Workspace" w
       JOIN "User"      u ON u.id = w.userId
       JOIN "Plan"      p ON p.id = w.planId
      WHERE w.autoRenew   = 1
        AND w.mandateId   IS NOT NULL
        AND w.mandateId   NOT LIKE \'SESSION:%\'
        AND w.status      = \'ACTIVE\'
        AND w.renewalDate > \'2026-12-30 23:59:59\'
        AND w.renewalDate <= :in7
        AND (w.graceExpiry IS NULL OR w.graceExpiry > :now)
        AND u.deletedAt IS NULL
        AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
    [':in7' => $in7days, ':now' => $now]
);

Logger::info('[Cron] Auto-renew candidates: ' . count($autoRenewDue));

foreach ($autoRenewDue as $ws) {
    $userId      = (int) $ws['userId'];
    $workspaceId = (int) $ws['id'];
    $mandateId   = $ws['mandateId'];
    $billingPeriod = strtolower((string) ($ws['billingPeriod'] ?? 'yearly'));

    if ($billingPeriod === 'monthly') {
        $amount = (float) ($ws['monthlyPrice'] ?? round((float) $ws['planPrice'] / 12, 2));
        $periodExpr = '+1 month';
    } elseif ($billingPeriod === 'quarterly') {
        $monthly = (float) ($ws['monthlyPrice'] ?? round((float) $ws['planPrice'] / 12, 2));
        $amount = (float) ($ws['priceQuarterlyINR'] ?? round($monthly * 3 * 0.9, 2));
        $periodExpr = '+3 months';
    } else {
        $amount = (float) $ws['planPrice'];
        $periodExpr = '+1 year';
    }

    $referenceNumber = 'WMD-RNW-' . strtoupper(bin2hex(random_bytes(4)));
    $description     = "WebMyDrive renewal — {$ws['planName']}";

    Logger::info("[Cron] Charging mandate for workspace=$workspaceId user=$userId amount=$amount");

    $result = ZohoMandateService::chargeMandate($mandateId, $amount, $referenceNumber, $description);

    if ($result['success']) {
        // Extend renewal date
        $newRenewal = date('Y-m-d H:i:s', strtotime($periodExpr, strtotime($ws['renewalDate'])));

        Database::execute(
            'UPDATE "Workspace" SET renewalDate = :rd, graceExpiry = NULL, updatedAt = :now WHERE id = :id',
            [':rd' => $newRenewal, ':now' => $now, ':id' => $workspaceId]
        );

        // Create Order record
        $baseAmt = round($amount / 1.18, 2);
        $gstAmt  = round($amount - $baseAmt, 2);
        $orderId = Database::insert(
            'INSERT INTO "Order" (userId, planId, amount, baseAmount, gstAmount, currency, status,
             orderType, billingPeriod, gatewayTxId, paymentId, createdAt, updatedAt)
             VALUES (:uid, :pid, :amt, :base, :gst, \'INR\', \'PAID\',
             \'RENEWAL\', :bp, :ref, :pid2, :now1, :now2)',
            [
                ':uid'  => $userId,
                ':pid'  => $ws['planId'],
                ':amt'  => $amount,
                ':base' => $baseAmt,
                ':gst'  => $gstAmt,
                ':bp'   => $billingPeriod,
                ':ref'  => $referenceNumber,
                ':pid2' => $result['payment_id'],
                ':now1' => $now,
                ':now2' => $now,
            ]
        );

        // Create Zoho Books invoice
        try {
            $billingEmail = SalesEntryService::resolveBillingEmail([
                $ws['recoveryEmail'] ?? '',
                $ws['email'] ?? '',
            ]);
            $zohoIds = SalesEntryService::resolveUserZohoIds($userId);

            ZohoBooksService::createAndSendInvoice([
                'planName'        => $ws['planName'],
                'username'        => explode('@', $ws['email'])[0],
                'customerName'    => ZohoFlowHelper::resolveCustomerName([(string) ($ws['name'] ?? '')], $billingEmail),
                'customerEmail'   => $billingEmail,
                'customerPhone'   => (string) ($ws['phone'] ?? ''),
                'companyName'     => '',
                'gstNumber'       => '',
                'billingAddress'  => [],
                'booksCustomerId' => $zohoIds['booksCustomerId'],
                'billingPeriod'   => $billingPeriod,
                'activationDate'  => $today,
                'renewalDate'     => $newRenewal,
                'baseAmount'      => $amount,
                'invoiceNumber'   => ZohoBooksService::allocateNextInvNumber(),
                'allowAutoNumber' => true,
                'referenceNumber' => $referenceNumber,
                'paymentId'       => $result['payment_id'] ?? $referenceNumber,
                'markPaid'        => true,
                'orderId'         => $orderId,
            ]);
        } catch (Throwable $ie) {
            Logger::error("[Cron] Invoice creation failed for workspace=$workspaceId: " . $ie->getMessage());
        }

        // Send renewal success email
        $subject = "Your WebMyDrive subscription has been renewed";
        $body    = "Hi {$ws['name']},\n\nYour WebMyDrive subscription ({$ws['planName']}) has been automatically renewed.\n"
                 . "Amount charged: ₹" . number_format($amount, 2) . "\n"
                 . "Next renewal: " . date('d M Y', strtotime($newRenewal)) . "\n\n"
                 . "Your invoice has been emailed separately.\n\nThank you,\nWebMyDrive Team";
        @mail($ws['email'], $subject, $body, "From: noreply@webmydrive.com");

        Logger::info("[Cron] Renewed workspace=$workspaceId new_renewal=$newRenewal orderId=$orderId");

    } else {
        // Charge failed — set 7-day grace period
        $graceExpiry = date('Y-m-d H:i:s', strtotime('+7 days'));

        Database::execute(
            'UPDATE "Workspace" SET graceExpiry = :ge, updatedAt = :now WHERE id = :id',
            [':ge' => $graceExpiry, ':now' => $now, ':id' => $workspaceId]
        );

        // Send charge failure email with manual payment link
        $manualLink = defined('SITE_URL') ? SITE_URL . '/user/renew' : 'https://webmydrive.com/user/renew';
        $subject    = "Action required: WebMyDrive renewal payment failed";
        $body       = "Hi {$ws['name']},\n\nWe were unable to auto-renew your WebMyDrive subscription ({$ws['planName']}).\n\n"
                    . "Reason: " . ($result['message'] ?: 'Payment could not be processed') . "\n\n"
                    . "Your account will remain active until " . date('d M Y', strtotime($graceExpiry)) . ".\n\n"
                    . "Please renew manually: $manualLink\n\n"
                    . "If you need help, contact support@webmydrive.com\n\nWebMyDrive Team";
        @mail($ws['email'], $subject, $body, "From: noreply@webmydrive.com");

        Logger::error("[Cron] Mandate charge failed workspace=$workspaceId reason=" . $result['message']);
    }
}

// ── 2. Automatic suspension DISABLED ──────────────────────────────────────────
// Per requirement: Renewal automation MUST NOT automatically suspend accounts or Google Workspace.
// All suspensions must be manually reviewed and initiated by an administrator.
Logger::info('[Cron] Automatic suspension in renewal automation is permanently disabled.');

// ── 3. Reminder emails for manual-renew users ─────────────────────────────────
// 30-day reminder
$manual30 = Database::query(
    'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice, p.priceYearlyINR, p.priceINR
       FROM "Workspace" w
       JOIN "User" u ON u.id = w.userId
       JOIN "Plan" p ON p.id = w.planId
      WHERE w.autoRenew = 0
        AND w.status    = \'ACTIVE\'
        AND w.renewalDate > \'2026-12-30 23:59:59\'
        AND w.renewalDate BETWEEN :now AND :in30
        AND u.deletedAt IS NULL
        AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
    [':now' => $now, ':in30' => $in30days]
);

foreach ($manual30 as $ws) {
    $daysLeft = (int) ceil((strtotime($ws['renewalDate']) - time()) / 86400);
    if ($daysLeft === 30) {
        $toEmail = SalesEntryService::resolveBillingEmail([
            $ws['recoveryEmail'] ?? '',
            $ws['email'] ?? '',
        ]);
        $renewLink = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com') . '/user/plans';
        $amount = (float) (($ws['priceYearlyINR'] ?? 0) ?: ($ws['priceINR'] ?? 0) ?: ($ws['planPrice'] ?? 0));
        if ($toEmail !== '') {
            EmailService::sendRenewalPaymentEmail($toEmail, [
                'customerName'  => $ws['name'] ?: 'Customer',
                'planName'      => $ws['planName'] ?: 'Cloud Storage',
                'amount'        => $amount,
                'paymentLink'   => $renewLink,
                'paymentStatus' => 'PENDING',
                'dueDate'       => substr((string) $ws['renewalDate'], 0, 10),
            ]);
            Logger::info("[Cron] Sent 30-day renewal reminder to {$toEmail} for workspace={$ws['id']}");
        }
    }
}

// 7-day & 1-day reminders
$manual7 = Database::query(
    'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice, p.priceYearlyINR, p.priceINR
       FROM "Workspace" w
       JOIN "User" u ON u.id = w.userId
       JOIN "Plan" p ON p.id = w.planId
      WHERE w.autoRenew = 0
        AND w.status    = \'ACTIVE\'
        AND w.renewalDate > \'2026-12-30 23:59:59\'
        AND w.renewalDate BETWEEN :now AND :in7
        AND u.deletedAt IS NULL
        AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
    [':now' => $now, ':in7' => $in7days]
);

foreach ($manual7 as $ws) {
    $daysLeft = (int) ceil((strtotime($ws['renewalDate']) - time()) / 86400);
    if ($daysLeft !== 7 && $daysLeft !== 1) {
        continue;
    }
    $toEmail = SalesEntryService::resolveBillingEmail([
        $ws['recoveryEmail'] ?? '',
        $ws['email'] ?? '',
    ]);
    $renewLink = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com') . '/user/plans';
    $amount = (float) (($ws['priceYearlyINR'] ?? 0) ?: ($ws['priceINR'] ?? 0) ?: ($ws['planPrice'] ?? 0));
    if ($toEmail !== '') {
        EmailService::sendRenewalPaymentEmail($toEmail, [
            'customerName'  => $ws['name'] ?: 'Customer',
            'planName'      => $ws['planName'] ?: 'Cloud Storage',
            'amount'        => $amount,
            'paymentLink'   => $renewLink,
            'paymentStatus' => 'PENDING',
            'dueDate'       => substr((string) $ws['renewalDate'], 0, 10),
        ]);
        Logger::info("[Cron] Sent {$daysLeft}-day renewal reminder to {$toEmail} for workspace={$ws['id']}");
    }
}

// Overdue (day 1 after expiry) reminder for manual-renew users
$manualOverdue = Database::query(
    'SELECT w.*, u.email, u.recoveryEmail, u.name, p.name AS planName, p.price AS planPrice, p.priceYearlyINR, p.priceINR
       FROM "Workspace" w
       JOIN "User" u ON u.id = w.userId
       JOIN "Plan" p ON p.id = w.planId
      WHERE w.autoRenew = 0
        AND w.status    = \'ACTIVE\'
        AND w.renewalDate > \'2026-12-30 23:59:59\'
        AND w.renewalDate < :now
        AND u.deletedAt IS NULL
        AND (u.isDisabled IS NULL OR u.isDisabled = 0)',
    [':now' => $now]
);

foreach ($manualOverdue as $ws) {
    $daysOverdue = (int) floor((time() - strtotime($ws['renewalDate'])) / 86400);
    if ($daysOverdue !== 1) {
        continue;
    }
    $toEmail = SalesEntryService::resolveBillingEmail([
        $ws['recoveryEmail'] ?? '',
        $ws['email'] ?? '',
    ]);
    $renewLink = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com') . '/user/renew';
    $amount = (float) (($ws['priceYearlyINR'] ?? 0) ?: ($ws['priceINR'] ?? 0) ?: ($ws['planPrice'] ?? 0));
    if ($toEmail !== '') {
        EmailService::sendRenewalPaymentEmail($toEmail, [
            'customerName'  => $ws['name'] ?: 'Customer',
            'planName'      => $ws['planName'] ?: 'Cloud Storage',
            'amount'        => $amount,
            'paymentLink'   => $renewLink,
            'paymentStatus' => 'PENDING',
            'dueDate'       => substr((string) $ws['renewalDate'], 0, 10),
        ]);
        Logger::info("[Cron] Sent overdue renewal reminder to {$toEmail} for workspace={$ws['id']}");
    }
}

// ── 4. Auto quotations: DISABLED (quotation UI removed). Re-enable by restoring the
//    QuotationService::createRenewalQuotes / createGapQuotes + notifyAdmins calls.

Logger::info('[Cron] process-renewals completed at ' . date('Y-m-d H:i:s'));
