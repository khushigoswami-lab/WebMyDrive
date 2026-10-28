<?php
/**
 * Signed email links for one-click payout approve / reject (no admin login required).
 */

declare(strict_types=1);

class PayoutActionService
{
    private const EXPIRY_SECONDS = 7 * 86400;

    private static function secret(): string
    {
        $secret = env('PAYOUT_ACTION_SECRET', env('JWT_SECRET', ''));
        if (!$secret && defined('JWT_SECRET')) {
            $secret = (string) JWT_SECRET;
        }
        if (!$secret) {
            throw new RuntimeException('Payout action secret is not configured.');
        }
        return $secret;
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string
    {
        $remainder = strlen($data) % 4;
        if ($remainder) {
            $data .= str_repeat('=', 4 - $remainder);
        }
        return base64_decode(strtr($data, '-_', '+/'), true) ?: '';
    }

    public static function generateToken(int $txId, string $action): string
    {
        $action = strtolower($action);
        if (!in_array($action, ['approve', 'reject'], true)) {
            throw new InvalidArgumentException('Invalid payout action.');
        }

        $expires = time() + self::EXPIRY_SECONDS;
        $payload = "{$txId}|{$action}|{$expires}";
        $sig = hash_hmac('sha256', $payload, self::secret());
        return self::base64UrlEncode("{$payload}|{$sig}");
    }

    public static function verifyToken(int $txId, string $action, string $token): bool
    {
        $action = strtolower($action);
        if (!in_array($action, ['approve', 'reject'], true)) {
            return false;
        }

        $decoded = self::base64UrlDecode($token);
        if (!$decoded || substr_count($decoded, '|') < 3) {
            return false;
        }

        [$tokenTxId, $tokenAction, $expires, $sig] = explode('|', $decoded, 4);
        if ((int) $tokenTxId !== $txId || $tokenAction !== $action) {
            return false;
        }
        if ((int) $expires < time()) {
            return false;
        }

        $payload = "{$tokenTxId}|{$tokenAction}|{$expires}";
        $expected = hash_hmac('sha256', $payload, self::secret());
        return hash_equals($expected, (string) $sig);
    }

    public static function buildActionUrl(int $txId, string $action): string
    {
        $token = self::generateToken($txId, $action);
        return rtrim(SITE_URL, '/') . "/api/payout/email-action/{$action}/{$txId}?token=" . urlencode($token);
    }

    public static function renderResultPage(string $title, string $message, bool $success): never
    {
        $color = $success ? '#16a34a' : '#dc2626';
        $icon = $success ? '✓' : '✕';
        $safeTitle = htmlspecialchars($title);
        $safeMessage = htmlspecialchars($message);
        $adminUrl = htmlspecialchars(rtrim(SITE_URL, '/') . '/admin/distributor-payouts');

        http_response_code($success ? 200 : 400);
        header('Content-Type: text/html; charset=utf-8');
        echo <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{$safeTitle} — WebMyDrive</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; margin: 0; padding: 40px 16px; }
    .card { max-width: 480px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; text-align: center; box-shadow: 0 4px 24px rgba(15,23,42,.06); }
    .icon { width: 56px; height: 56px; border-radius: 50%; background: {$color}15; color: {$color}; font-size: 28px; line-height: 56px; margin: 0 auto 16px; font-weight: 700; }
    h1 { margin: 0 0 8px; font-size: 20px; color: #0f172a; }
    p { margin: 0 0 24px; color: #64748b; line-height: 1.6; font-size: 14px; }
    a { display: inline-block; background: #2563eb; color: #fff; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">{$icon}</div>
    <h1>{$safeTitle}</h1>
    <p>{$safeMessage}</p>
    <a href="{$adminUrl}">Open Distributor Payouts</a>
  </div>
</body>
</html>
HTML;
        exit;
    }

    public static function renderConfirmPage(array $tx, string $action, string $token): never
    {
        $txId = (int) ($tx['id'] ?? 0);
        $amount = number_format(abs((float) ($tx['amount'] ?? 0)), 2);
        $distributor = htmlspecialchars((string) ($tx['distributorName'] ?? 'Distributor'));
        $email = htmlspecialchars((string) ($tx['distributorEmail'] ?? ''));
        $safeToken = htmlspecialchars($token);
        $isApprove = $action === 'approve';
        $title = $isApprove ? 'Approve Payout' : 'Reject Payout';
        $btnColor = $isApprove ? '#16a34a' : '#dc2626';
        $btnLabel = $isApprove ? 'Confirm Approve' : 'Confirm Reject';
        $actionUrl = htmlspecialchars(rtrim(SITE_URL, '/') . "/api/payout/email-action/{$action}/{$txId}");

        http_response_code(200);
        header('Content-Type: text/html; charset=utf-8');
        echo <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{$title} — WebMyDrive</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; margin: 0; padding: 40px 16px; }
    .card { max-width: 520px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 24px rgba(15,23,42,.06); }
    h1 { margin: 0 0 8px; font-size: 22px; color: #0f172a; }
    .sub { margin: 0 0 24px; color: #64748b; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px; }
    td { padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
    td:first-child { color: #64748b; width: 130px; }
    td:last-child { color: #0f172a; font-weight: 600; }
    button { width: 100%; border: 0; color: #fff; padding: 14px; border-radius: 10px; font-size: 15px; font-weight: 700; cursor: pointer; background: {$btnColor}; }
    .note { margin-top: 16px; font-size: 12px; color: #94a3b8; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <h1>{$title}</h1>
    <p class="sub">Review this payout request and confirm your decision.</p>
    <table>
      <tr><td>Request ID</td><td>#{$txId}</td></tr>
      <tr><td>Distributor</td><td>{$distributor}</td></tr>
      <tr><td>Email</td><td>{$email}</td></tr>
      <tr><td>Amount</td><td>Rs {$amount}</td></tr>
      <tr><td>Status</td><td>PENDING</td></tr>
    </table>
    <form method="POST" action="{$actionUrl}">
      <input type="hidden" name="token" value="{$safeToken}">
      <button type="submit">{$btnLabel}</button>
    </form>
    <p class="note">This secure link expires in 7 days.</p>
  </div>
</body>
</html>
HTML;
        exit;
    }
}
