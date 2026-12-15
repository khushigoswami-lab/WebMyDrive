<?php
/**
 * EmailService — Centralized email dispatch for WebMyDrive.
 * Handles account creation, credentials delivery, and password reset notifications.
 */

declare(strict_types=1);

class EmailService
{
    private static function getFromEmail(): string
    {
        return 'noreply@' . APP_DOMAIN;
    }

    private static function getReplyToEmail(): string
    {
        return 'support@' . APP_DOMAIN;
    }

    public static function send(string $toEmail, string $subject, string $htmlContent, string $plainContent): bool
    {
        if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            return false;
        }

        // Prefer Google Workspace Gmail API for reliable @edgecom.co.in delivery
        if (GoogleWorkspaceService::canSendEmail()) {
            if (GoogleWorkspaceService::sendEmail($toEmail, $subject, $htmlContent, $plainContent)) {
                return true;
            }
        }

        // Try PHPMailer SMTP if configured
        if (defined('SMTP_HOST') && SMTP_HOST) {
            $phpmailerPath = BASE_PATH . '/lib/PHPMailer';
            if (file_exists($phpmailerPath . '/PHPMailer.php')) {
                require_once $phpmailerPath . '/Exception.php';
                require_once $phpmailerPath . '/PHPMailer.php';
                require_once $phpmailerPath . '/SMTP.php';

                try {
                    $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
                    $mail->CharSet  = 'UTF-8';
                    $mail->Encoding = 'base64';
                    $mail->isSMTP();
                    $mail->Host       = SMTP_HOST;
                    $mail->SMTPAuth   = true;
                    $mail->Username   = SMTP_USER;
                    $mail->Password   = SMTP_PASS;
                    $mail->SMTPSecure = (SMTP_PORT === 465)
                        ? \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS
                        : \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
                    $mail->Port       = SMTP_PORT;

                    $fromEmail = defined('SMTP_FROM') && SMTP_FROM ? SMTP_FROM : self::getFromEmail();
                    $fromName  = defined('SMTP_FROM_NAME') && SMTP_FROM_NAME ? SMTP_FROM_NAME : 'WebMyDrive Support';
                    $mail->setFrom($fromEmail, $fromName);
                    $mail->addReplyTo(self::getReplyToEmail(), $fromName);
                    $mail->addAddress($toEmail);

                    $mail->isHTML(true);
                    $mail->Subject = $subject;
                    $mail->Body    = $htmlContent;
                    $mail->AltBody = $plainContent;

                    $mail->send();
                    Logger::info("[EmailService] Sent via SMTP '{$subject}' to {$toEmail}");
                    return true;
                } catch (\Throwable $se) {
                    Logger::warn("[EmailService] SMTP send failed: " . $se->getMessage() . ", falling back to mail()");
                }
            }
        }

        // Fallback to native PHP mail()
        $from = self::getFromEmail();
        $replyTo = self::getReplyToEmail();
        $boundary = 'bnd_' . md5(uniqid((string) time(), true));

        $headers  = "From: WebMyDrive <{$from}>\r\n";
        $headers .= "Reply-To: {$replyTo}\r\n";
        $headers .= "X-Mailer: WebMyDrive Portal\r\n";
        $headers .= "MIME-Version: 1.0\r\n";
        $headers .= "Content-Type: multipart/alternative; boundary=\"{$boundary}\"\r\n";

        $body  = "--{$boundary}\r\n";
        $body .= "Content-Type: text/plain; charset=UTF-8\r\n";
        $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $body .= $plainContent . "\r\n\r\n";

        $body .= "--{$boundary}\r\n";
        $body .= "Content-Type: text/html; charset=UTF-8\r\n";
        $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $body .= $htmlContent . "\r\n\r\n";

        $body .= "--{$boundary}--";

        $result = @mail($toEmail, $subject, $body, $headers);
        if ($result) {
            Logger::info("[EmailService] Sent via mail() '{$subject}' to {$toEmail}");
        } else {
            Logger::error("[EmailService] Failed to send '{$subject}' to {$toEmail}");
        }
        return (bool) $result;
    }

    public static function sendOtpEmail(string $toEmail, string $name, string $otp): bool
    {
        $displayName = htmlspecialchars($name ?: 'there');
        $subject = 'WebMyDrive — Your Password Reset OTP';

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Password Reset OTP</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  Hi {$displayName},<br><br>
  You requested a password reset code for your WebMyDrive account. Use the 6-digit code below:
</p>

<div style="text-align: center; margin: 28px 0;">
  <div style="display: inline-block; background-color: #f1f5f9; border: 2px dashed #94a3b8; color: #0f172a; padding: 14px 36px; border-radius: 8px; font-size: 28px; font-weight: 700; letter-spacing: 6px; font-family: monospace;">
    {$otp}
  </div>
</div>

<p style="margin: 0 0 16px; font-size: 13px; color: #64748b; line-height: 1.5;">
  This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.<br>
  If you did not request this, you can safely ignore this email.
</p>
HTML;

        $plainContent = "Hi {$displayName},\n\n"
            . "Your password reset OTP is: {$otp}\n\n"
            . "This code is valid for 10 minutes. Do not share it with anyone.\n\n"
            . "If you did not request this, please ignore this email.\n\n"
            . "— WebMyDrive Team";

        $wrappedHtml = self::wrapTemplate($subject, $htmlContent);
        return self::send($toEmail, $subject, $wrappedHtml, $plainContent);
    }

    public static function wrapTemplate(string $title, string $contentHtml, int $maxWidth = 580): string
    {
        $domain = htmlspecialchars(APP_DOMAIN);
        $siteUrl = htmlspecialchars(SITE_URL);
        $logoUrl = htmlspecialchars(rtrim(SITE_URL ?: 'https://webmydrive.com', '/') . '/Logo-2.png');
        $year = date('Y');

        return <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{$title}</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; color: #1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f1f5f9; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width: {$maxWidth}px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -2px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;" cellpadding="0" cellspacing="0">
          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #2563eb, #1d4ed8); padding: 26px 32px; text-align: center;">
              <img src="{$logoUrl}" alt="WebMyDrive" style="max-height: 44px; width: auto; display: inline-block; margin-bottom: 8px; background: #ffffff; padding: 6px 12px; border-radius: 8px;" />
              <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700; letter-spacing: -0.02em;">WebMyDrive</h1>
              <p style="margin: 4px 0 0; color: #bfdbfe; font-size: 13px;">Cloud Storage Portal &bull; @{$domain}</p>
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td style="padding: 32px;">
              {$contentHtml}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 32px; text-align: center; border-top: 1px solid #e2e8f0;">
              <p style="margin: 0; font-size: 12px; color: #64748b;">
                This is an automated notification from <a href="{$siteUrl}" style="color: #2563eb; text-decoration: none; font-weight: 500;">{$domain}</a>.<br>
                &copy; {$year} {$domain}. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
HTML;
    }

    /**
     * Send Account Created Email with Temporary Credentials
     */
    public static function sendAccountCreatedEmail(string $toEmail, string $name, string $tempPassword, ?string $recoveryEmail = null): void
    {
        $displayName = htmlspecialchars($name ?: explode('@', $toEmail)[0]);
        $safeEmail = htmlspecialchars($toEmail);
        $safePass = htmlspecialchars($tempPassword);
        $loginUrl = SITE_URL . '/login';
        $domain = htmlspecialchars(APP_DOMAIN);

        $subject = "Your {$domain} Account Details & Login Credentials";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Welcome, {$displayName}!</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  An account has been created for you on <strong>{$domain}</strong>. You can now log in using the credentials below:
</p>

<div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
    <tr>
      <td width="130" style="color: #64748b; font-weight: 500;">Login Email:</td>
      <td style="font-weight: 600; color: #0f172a; font-family: monospace; font-size: 14px;">{$safeEmail}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Temporary Password:</td>
      <td style="font-weight: 700; color: #2563eb; font-family: monospace; font-size: 16px; letter-spacing: 1px;">{$safePass}</td>
    </tr>
  </table>
</div>

<p style="margin: 0 0 24px; font-size: 13px; color: #64748b; line-height: 1.5;">
  &bull; For your security, please log in and update your password upon your first sign in.<br>
  &bull; Your storage and workspace features are ready to use.
</p>

<div style="text-align: center; margin-bottom: 12px;">
  <a href="{$loginUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; box-shadow: 0 1px 2px 0 rgba(0,0,0,0.05);">
    Log in to Your Account &rarr;
  </a>
</div>
HTML;

        $plainContent = "Hello {$displayName},\n\n"
            . "An account has been created for you on " . APP_DOMAIN . ".\n\n"
            . "YOUR LOGIN DETAILS:\n"
            . "Login Email:        {$toEmail}\n"
            . "Temporary Password: {$tempPassword}\n"
            . "Login URL:          {$loginUrl}\n\n"
            . "Please sign in and update your password.\n\n"
            . "Team " . APP_DOMAIN;

        $wrappedHtml = self::wrapTemplate($subject, $htmlContent);

        // Send to primary email
        self::send($toEmail, $subject, $wrappedHtml, $plainContent);

        // Also send copy to recovery email if provided
        if ($recoveryEmail && filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL) && strtolower($recoveryEmail) !== strtolower($toEmail)) {
            self::send($recoveryEmail, $subject, $wrappedHtml, $plainContent);
        }
    }

    /**
     * Send Password Reset Link Email
     */
    public static function sendPasswordResetLinkEmail(string $toEmail, string $name, string $resetLink, ?string $recoveryEmail = null): void
    {
        $displayName = htmlspecialchars($name ?: explode('@', $toEmail)[0]);
        $safeEmail = htmlspecialchars($toEmail);
        $safeLink = htmlspecialchars($resetLink);
        $domain = htmlspecialchars(APP_DOMAIN);

        $subject = "Password Reset Link for your {$domain} Account";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Password Reset Request</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  A password reset request has been initiated for <strong>{$safeEmail}</strong>. Click the button below to choose a new password:
</p>

<div style="text-align: center; margin: 28px 0;">
  <a href="{$safeLink}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 32px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; box-shadow: 0 1px 2px 0 rgba(0,0,0,0.05);">
    Reset Your Password &rarr;
  </a>
</div>

<p style="margin: 0 0 16px; font-size: 12px; color: #64748b; line-height: 1.5;">
  This link is valid for <strong>24 hours</strong> and can only be used once.<br>
  If the button does not work, copy and paste the following URL into your browser:
</p>
<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; font-family: monospace; font-size: 11px; word-break: break-all; color: #334155; margin-bottom: 20px;">
  {$safeLink}
</div>

<p style="margin: 0; font-size: 12px; color: #94a3b8;">
  If you did not request this password reset, you can safely ignore this email.
</p>
HTML;

        $plainContent = "Hello {$displayName},\n\n"
            . "A password reset request has been initiated for {$toEmail}.\n\n"
            . "To reset your password, visit the following link (valid for 24 hours):\n"
            . "{$resetLink}\n\n"
            . "If you did not request this, you can safely ignore this email.\n\n"
            . "Team " . APP_DOMAIN;

        $wrappedHtml = self::wrapTemplate($subject, $htmlContent);

        // Send to primary email
        self::send($toEmail, $subject, $wrappedHtml, $plainContent);

        // Also send copy to recovery email if provided
        if ($recoveryEmail && filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL) && strtolower($recoveryEmail) !== strtolower($toEmail)) {
            self::send($recoveryEmail, $subject, $wrappedHtml, $plainContent);
        }
    }

    /**
     * Send Password Changed Notification
     */
    public static function sendPasswordChangedEmail(string $toEmail, string $name, string $newPassword, ?string $recoveryEmail = null): void
    {
        $displayName = htmlspecialchars($name ?: explode('@', $toEmail)[0]);
        $safeEmail = htmlspecialchars($toEmail);
        $safePass = htmlspecialchars($newPassword);
        $loginUrl = SITE_URL . '/login';
        $domain = htmlspecialchars(APP_DOMAIN);

        $subject = "Your {$domain} Password Has Been Updated";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Password Updated</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  The password for your account <strong>{$safeEmail}</strong> has been updated by an administrator.
</p>

<div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
    <tr>
      <td width="130" style="color: #64748b; font-weight: 500;">Account:</td>
      <td style="font-weight: 600; color: #0f172a; font-family: monospace; font-size: 14px;">{$safeEmail}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">New Password:</td>
      <td style="font-weight: 700; color: #2563eb; font-family: monospace; font-size: 16px; letter-spacing: 1px;">{$safePass}</td>
    </tr>
  </table>
</div>

<div style="text-align: center; margin-bottom: 12px;">
  <a href="{$loginUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; box-shadow: 0 1px 2px 0 rgba(0,0,0,0.05);">
    Log in Now &rarr;
  </a>
</div>
HTML;

        $plainContent = "Hello {$displayName},\n\n"
            . "The password for your account {$toEmail} has been updated by an administrator.\n\n"
            . "NEW PASSWORD: {$newPassword}\n"
            . "LOGIN URL:    {$loginUrl}\n\n"
            . "Team " . APP_DOMAIN;

        $wrappedHtml = self::wrapTemplate($subject, $htmlContent);

        self::send($toEmail, $subject, $wrappedHtml, $plainContent);
        if ($recoveryEmail && filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL) && strtolower($recoveryEmail) !== strtolower($toEmail)) {
            self::send($recoveryEmail, $subject, $wrappedHtml, $plainContent);
        }
    }

    /** @return string[] */
    public static function getPayoutAdminNotificationEmails(): array
    {
        $emails = [];

        $defaults = implode(',', array_filter([
            env('ADMIN_PAYOUT_NOTIFY_EMAILS', ''),
            env('GOOGLE_ADMIN_EMAIL', 'support@' . APP_DOMAIN),
        ]));

        foreach (preg_split('/[,;]+/', $defaults) ?: [] as $raw) {
            $email = strtolower(trim($raw));
            if ($email && filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $emails[] = $email;
            }
        }

        try {
            $rows = Database::query(
                'SELECT email FROM `User` WHERE role IN (\'SUPERADMIN\', \'ADMIN\') AND (isDisabled = 0 OR isDisabled IS NULL)'
            );
            foreach ($rows as $row) {
                $email = strtolower(trim((string) ($row['email'] ?? '')));
                if ($email && filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    $emails[] = $email;
                }
            }
        } catch (Throwable $e) {
            Logger::warn('[EmailService] Could not load admin payout notify emails: ' . $e->getMessage());
        }

        return array_values(array_unique($emails));
    }

    public static function sendDistributorPayoutRequestAdminAlert(
        string $distributorName,
        string $distributorEmail,
        float $amount,
        int $txId,
        bool $hasInvoice = false
    ): void {
        $safeName = htmlspecialchars($distributorName ?: $distributorEmail);
        $safeEmail = htmlspecialchars($distributorEmail);
        $amountFormatted = number_format($amount, 2);
        $reviewUrl = rtrim(SITE_URL, '/') . '/admin/distributor-payouts';
        $approveUrl = PayoutActionService::buildActionUrl($txId, 'approve');
        $rejectUrl = PayoutActionService::buildActionUrl($txId, 'reject');
        $invoiceNote = $hasInvoice ? 'Yes — invoice uploaded' : 'No invoice attached';
        $subject = "Distributor payout request — Rs {$amountFormatted} from {$distributorName}";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">New Distributor Payout Request</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  A distributor has submitted a withdrawal / payout request that requires admin review.
</p>

<div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
    <tr>
      <td width="140" style="color: #64748b; font-weight: 500;">Distributor:</td>
      <td style="font-weight: 600; color: #0f172a;">{$safeName}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Email:</td>
      <td style="font-family: monospace; color: #0f172a;">{$safeEmail}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Amount:</td>
      <td style="font-weight: 700; color: #2563eb; font-size: 16px;">Rs {$amountFormatted}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Request ID:</td>
      <td style="font-family: monospace; color: #0f172a;">#{$txId}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Invoice:</td>
      <td style="color: #0f172a;">{$invoiceNote}</td>
    </tr>
  </table>
</div>

<div style="text-align: center; margin-bottom: 16px;">
  <a href="{$approveUrl}" style="display: inline-block; background-color: #16a34a; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; margin: 0 6px 8px;">
    Approve Payout
  </a>
  <a href="{$rejectUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none; margin: 0 6px 8px;">
    Reject Payout
  </a>
</div>

<p style="margin: 0 0 16px; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.5;">
  No login required — secure links valid for 7 days. You will be asked to confirm before the action is applied.
</p>

<div style="text-align: center; margin-bottom: 12px;">
  <a href="{$reviewUrl}" style="display: inline-block; color: #2563eb; font-size: 13px; font-weight: 600; text-decoration: none;">
    Or review all payouts in admin portal &rarr;
  </a>
</div>
HTML;

        $plainContent = "New distributor payout request\n\n"
            . "Distributor: {$distributorName}\n"
            . "Email: {$distributorEmail}\n"
            . "Amount: Rs {$amountFormatted}\n"
            . "Request ID: #{$txId}\n"
            . "Invoice: {$invoiceNote}\n\n"
            . "Approve: {$approveUrl}\n"
            . "Reject: {$rejectUrl}\n\n"
            . "Review in admin: {$reviewUrl}\n";

        $wrappedHtml = self::wrapTemplate($subject, $htmlContent);

        foreach (self::getPayoutAdminNotificationEmails() as $adminEmail) {
            self::send($adminEmail, $subject, $wrappedHtml, $plainContent);
        }
    }

    public static function sendDistributorPayoutRequestConfirmation(
        string $toEmail,
        string $distributorName,
        float $amount,
        int $txId
    ): void {
        if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            return;
        }

        $safeName = htmlspecialchars($distributorName ?: explode('@', $toEmail)[0]);
        $amountFormatted = number_format($amount, 2);
        $payoutsUrl = rtrim(SITE_URL, '/') . '/distributor/payouts';
        $subject = "Payout request received — Rs {$amountFormatted}";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Withdrawal Request Submitted</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  Hi {$safeName},<br><br>
  We received your payout / withdrawal request. Our team will review it and process payment after verification.
</p>

<div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
    <tr>
      <td width="140" style="color: #64748b; font-weight: 500;">Requested Amount:</td>
      <td style="font-weight: 700; color: #2563eb; font-size: 16px;">Rs {$amountFormatted}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Reference ID:</td>
      <td style="font-family: monospace; color: #0f172a;">#{$txId}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Status:</td>
      <td style="font-weight: 600; color: #d97706;">Pending Review</td>
    </tr>
  </table>
</div>

<div style="text-align: center; margin-bottom: 12px;">
  <a href="{$payoutsUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none;">
    View Payout History &rarr;
  </a>
</div>
HTML;

        $plainContent = "Hi {$distributorName},\n\n"
            . "Your payout request of Rs {$amountFormatted} has been received (Ref #{$txId}).\n"
            . "Status: Pending Review\n\n"
            . "Track status: {$payoutsUrl}\n\n"
            . "— WebMyDrive Team";

        self::send($toEmail, $subject, self::wrapTemplate($subject, $htmlContent), $plainContent);
    }

    public static function sendDistributorPayoutApprovedEmail(
        string $toEmail,
        string $distributorName,
        float $amount,
        int $txId,
        ?string $utrNumber = null
    ): void {
        if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            return;
        }

        $safeName = htmlspecialchars($distributorName ?: explode('@', $toEmail)[0]);
        $amountFormatted = number_format($amount, 2);
        $payoutsUrl = rtrim(SITE_URL, '/') . '/distributor/payouts';
        $utrRow = $utrNumber
            ? '<tr><td style="color: #64748b; font-weight: 500;">UTR / Ref:</td><td style="font-family: monospace; color: #0f172a;">' . htmlspecialchars($utrNumber) . '</td></tr>'
            : '';
        $utrPlain = $utrNumber ? "\nUTR / Ref: {$utrNumber}" : '';
        $subject = "Payout approved — Rs {$amountFormatted}";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Payout Approved</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  Hi {$safeName},<br><br>
  Good news — your payout / withdrawal request has been <strong style="color: #16a34a;">approved</strong>. Payment will be processed shortly.
</p>

<div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
    <tr>
      <td width="140" style="color: #64748b; font-weight: 500;">Approved Amount:</td>
      <td style="font-weight: 700; color: #16a34a; font-size: 16px;">Rs {$amountFormatted}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Reference ID:</td>
      <td style="font-family: monospace; color: #0f172a;">#{$txId}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Status:</td>
      <td style="font-weight: 600; color: #16a34a;">Approved</td>
    </tr>
    {$utrRow}
  </table>
</div>

<div style="text-align: center; margin-bottom: 12px;">
  <a href="{$payoutsUrl}" style="display: inline-block; background-color: #16a34a; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none;">
    View Payout History &rarr;
  </a>
</div>
HTML;

        $plainContent = "Hi {$distributorName},\n\n"
            . "Your payout request of Rs {$amountFormatted} (Ref #{$txId}) has been APPROVED.{$utrPlain}\n\n"
            . "Track status: {$payoutsUrl}\n\n"
            . "— WebMyDrive Team";

        self::send($toEmail, $subject, self::wrapTemplate($subject, $htmlContent), $plainContent);
    }

    public static function sendDistributorPayoutRejectedEmail(
        string $toEmail,
        string $distributorName,
        float $amount,
        int $txId,
        ?string $adminNote = null
    ): void {
        if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            return;
        }

        $safeName = htmlspecialchars($distributorName ?: explode('@', $toEmail)[0]);
        $amountFormatted = number_format($amount, 2);
        $payoutsUrl = rtrim(SITE_URL, '/') . '/distributor/payouts';
        $noteBlock = $adminNote
            ? '<p style="margin: 0 0 16px; font-size: 13px; color: #64748b; line-height: 1.5;"><strong>Note:</strong> ' . htmlspecialchars($adminNote) . '</p>'
            : '';
        $notePlain = $adminNote ? "\nNote: {$adminNote}\n" : '';
        $subject = "Payout request declined — Rs {$amountFormatted}";

        $htmlContent = <<<HTML
<h2 style="margin: 0 0 12px; font-size: 18px; color: #0f172a;">Payout Request Declined</h2>
<p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
  Hi {$safeName},<br><br>
  Your payout / withdrawal request could not be approved at this time. The requested amount has been <strong>returned to your wallet balance</strong>.
</p>

<div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="6" cellspacing="0" style="font-size: 14px;">
    <tr>
      <td width="140" style="color: #64748b; font-weight: 500;">Requested Amount:</td>
      <td style="font-weight: 700; color: #0f172a; font-size: 16px;">Rs {$amountFormatted}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Reference ID:</td>
      <td style="font-family: monospace; color: #0f172a;">#{$txId}</td>
    </tr>
    <tr>
      <td style="color: #64748b; font-weight: 500;">Status:</td>
      <td style="font-weight: 600; color: #dc2626;">Declined</td>
    </tr>
  </table>
</div>

{$noteBlock}

<div style="text-align: center; margin-bottom: 12px;">
  <a href="{$payoutsUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; text-decoration: none;">
    View Payout History &rarr;
  </a>
</div>
HTML;

        $plainContent = "Hi {$distributorName},\n\n"
            . "Your payout request of Rs {$amountFormatted} (Ref #{$txId}) was declined. The amount has been returned to your wallet.{$notePlain}\n"
            . "Track status: {$payoutsUrl}\n\n"
            . "— WebMyDrive Team";

        self::send($toEmail, $subject, self::wrapTemplate($subject, $htmlContent), $plainContent);
    }

    /**
     * Build the dynamic WebMyDrive renewal payment email (future, overdue, or neutral).
     *
     * @param array<string,mixed> $params {
     *   customerName: string,
     *   planName: string,
     *   amount: float|int|string,
     *   paymentLink: string,
     *   paymentStatus?: string|null,
     *   dueDate?: string|null,
     *   isPreviouslyGenerated?: bool,
     * }
     * @return array{skip:bool,subject:string,html:string,plain:string,tone:string}
     */
    public static function buildRenewalPaymentEmail(array $params): array
    {
        $status = strtoupper(trim((string) ($params['paymentStatus'] ?? '')));
        if (in_array($status, ['PAID', 'COMPLETED', 'SETTLED', 'SUCCESS'], true)) {
            return ['skip' => true, 'subject' => '', 'html' => '', 'plain' => '', 'tone' => 'paid'];
        }

        $customerName = trim((string) ($params['customerName'] ?? '')) ?: 'Customer';
        $planName     = trim((string) ($params['planName'] ?? '')) ?: 'Cloud Storage';
        $amountNum    = (float) ($params['amount'] ?? 0);
        $amountFmt    = '₹' . number_format($amountNum, 2);
        $paymentLink  = trim((string) ($params['paymentLink'] ?? ''));

        $dueRaw = trim((string) ($params['dueDate'] ?? ''));
        $dueTs  = $dueRaw !== '' ? strtotime($dueRaw) : false;
        $dueFmt = $dueTs !== false ? date('d M Y', $dueTs) : '';
        $isPreviouslyGenerated = !empty($params['isPreviouslyGenerated']);

        if ($isPreviouslyGenerated) {
            $tone = 'neutral';
            $subject = "WebMyDrive Renewal Payment - {$planName}";
            $leadText = "Your renewal payment link for {$planName} is ready. You can complete your payment securely using the button below.";
        } elseif ($status !== '' && $dueTs !== false) {
            $dueYmd   = date('Y-m-d', $dueTs);
            $todayYmd = date('Y-m-d');
            if ($dueYmd < $todayYmd) {
                $tone = 'overdue';
                $subject = "Action Required: WebMyDrive Renewal Overdue - {$planName}";
                $leadText = "Your WebMyDrive subscription ({$planName}) was due on {$dueFmt} and is currently pending renewal. Please complete your payment at your earliest convenience to avoid service interruption.";
            } else {
                $tone = 'upcoming';
                $daysLeft = isset($params['daysLeft']) ? (int) $params['daysLeft'] : null;
                if ($daysLeft === 60) {
                    $subject = "WebMyDrive Renewal Reminder (60 Days Left) - {$planName}";
                    $leadText = "Your WebMyDrive subscription ({$planName}) is due for renewal in 60 days on {$dueFmt}. You can renew early using the button below to ensure uninterrupted cloud storage.";
                } elseif ($daysLeft === 15) {
                    $subject = "WebMyDrive Renewal Reminder (15 Days Left) - {$planName}";
                    $leadText = "Your WebMyDrive subscription ({$planName}) is due for renewal in 15 days on {$dueFmt}. Complete your payment below to keep your cloud storage active without interruption.";
                } elseif ($daysLeft === 10) {
                    $subject = "WebMyDrive Renewal Reminder (10 Days Left) - {$planName}";
                    $leadText = "Your WebMyDrive subscription ({$planName}) is due for renewal in 10 days on {$dueFmt}. Please complete your payment below to avoid any service disruption.";
                } elseif ($daysLeft === 6) {
                    $subject = "Action Soon: WebMyDrive Renewal in 6 Days - {$planName}";
                    $leadText = "Only 6 days left! Your WebMyDrive subscription ({$planName}) is due for renewal on {$dueFmt}. Complete your payment now to keep your cloud storage active.";
                } elseif ($daysLeft === 1) {
                    $subject = "Urgent: WebMyDrive Renewal Due Tomorrow - {$planName}";
                    $leadText = "Final reminder: Your WebMyDrive subscription ({$planName}) expires tomorrow ({$dueFmt}). Please complete your payment immediately using the button below to avoid service interruption.";
                } elseif ($daysLeft === 0) {
                    $subject = "Urgent: WebMyDrive Renewal Due Today - {$planName}";
                    $leadText = "Your WebMyDrive subscription ({$planName}) is due for renewal today ({$dueFmt}). Please complete your payment immediately to avoid service interruption.";
                } else {
                    $subject = "WebMyDrive Renewal Reminder - {$planName}";
                    $leadText = "Your WebMyDrive subscription ({$planName}) is due for renewal on {$dueFmt}. Complete your payment below to keep your cloud storage active without interruption.";
                }
            }
        } else {
            $tone = 'neutral';
            $subject = "WebMyDrive Renewal Payment - {$planName}";
            $leadText = "Your renewal payment link for {$planName} is ready. You can complete your payment securely using the button below.";
        }

        $safeName = htmlspecialchars($customerName, ENT_QUOTES, 'UTF-8');
        $safePlan = htmlspecialchars($planName, ENT_QUOTES, 'UTF-8');
        $safeAmt  = htmlspecialchars($amountFmt, ENT_QUOTES, 'UTF-8');
        $safeDue  = htmlspecialchars($dueFmt, ENT_QUOTES, 'UTF-8');
        $safeLink = htmlspecialchars($paymentLink, ENT_QUOTES, 'UTF-8');
        $safeLead = htmlspecialchars($leadText, ENT_QUOTES, 'UTF-8');

        $dueRowHtml = $dueFmt !== ''
            ? "<tr>\n      <td style=\"padding: 6px 0; border-top: 1px solid #e2e8f0; color: #64748b;\">Renewal Due Date</td>\n      <td style=\"padding: 6px 0; border-top: 1px solid #e2e8f0; font-weight: 600; color: #0f172a; text-align: right;\">{$safeDue}</td>\n    </tr>"
            : '';

        $htmlContent = <<<HTML
<p style="margin: 0 0 14px; font-size: 16px; font-weight: 600; color: #0f172a;">Hi {$safeName},</p>
<p style="margin: 0 0 22px; font-size: 15px; line-height: 1.6; color: #334155;">
  {$safeLead}
</p>

<div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin-bottom: 24px;">
  <table width="100%" cellpadding="0" cellspacing="0" style="font-size: 14px; border-collapse: collapse;">
    <tr>
      <td style="padding: 6px 0; color: #64748b; width: 140px;">Service / Plan</td>
      <td style="padding: 6px 0; font-weight: 600; color: #0f172a; text-align: right;">{$safePlan}</td>
    </tr>
    {$dueRowHtml}
    <tr>
      <td style="padding: 8px 0 0; border-top: 1px solid #e2e8f0; color: #64748b;">Payment Amount</td>
      <td style="padding: 8px 0 0; border-top: 1px solid #e2e8f0; font-weight: 700; color: #2563eb; font-size: 18px; text-align: right;">{$safeAmt}</td>
    </tr>
  </table>
</div>

<div style="text-align: center; margin-bottom: 24px;">
  <a href="{$safeLink}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 13px 34px; border-radius: 8px; font-size: 15px; font-weight: 600; text-decoration: none;">
    Pay Now
  </a>
</div>

<p style="margin: 0; font-size: 13px; line-height: 1.5; color: #64748b;">
  If you have already completed this payment or need any assistance, please reply to this email or contact our support team.
</p>
HTML;

        $dueLinePlain = $dueFmt !== '' ? "Renewal Due Date: {$dueFmt}\n" : '';
        $plainContent = "Hi {$customerName},\n\n"
            . "{$leadText}\n\n"
            . "Service / Plan: {$planName}\n"
            . $dueLinePlain
            . "Payment Amount: {$amountFmt}\n"
            . "Pay Now: {$paymentLink}\n\n"
            . "If you have already completed this payment or need any assistance, please reply to this email or contact our support team.";

        return [
            'skip'    => false,
            'subject' => $subject,
            'html'    => self::wrapTemplate($subject, $htmlContent),
            'plain'   => $plainContent,
            'tone'    => $tone,
        ];
    }

    /**
     * Send the dynamic WebMyDrive renewal payment email.
     *
     * @param array<string,mixed> $params
     */
    public static function sendRenewalPaymentEmail(string $toEmail, array $params): bool
    {
        $built = self::buildRenewalPaymentEmail($params);
        if (!empty($built['skip'])) {
            return false;
        }
        return self::send($toEmail, $built['subject'], $built['html'], $built['plain']);
    }
}
