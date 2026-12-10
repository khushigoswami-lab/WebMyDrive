<?php
/**
 * ZohoPaymentService
 *
 * Handles Zoho Payments India (payments.zoho.in) integration:
 *  - Creating payment sessions via API
 *  - Verifying webhook signatures (HMAC-SHA256)
 */

declare(strict_types=1);

class ZohoPaymentService
{
    private const API_BASE   = 'https://payments.zoho.in/api/v1';
    private const TOKEN_URL  = 'https://accounts.zoho.in/oauth/v2/token';

    /**
     * Exchange refresh token for a fresh OAuth access token.
     */
    private static ?string $accessToken = null;

    private static function getAccessToken(bool $forceRefresh = false): string
    {
        if (!$forceRefresh) {
            if (self::$accessToken !== null && self::$accessToken !== '') {
                return self::$accessToken;
            }
            try {
                $row = Database::queryOne("SELECT `value` FROM AdminConfig WHERE `key` = 'ZOHO_PAYMENTS_TOKEN_CACHE'");
                if ($row && !empty($row['value'])) {
                    $cache = json_decode((string)$row['value'], true);
                    if (!empty($cache['access_token']) && !empty($cache['expires_at']) && time() < ((int)$cache['expires_at'] - 120)) {
                        self::$accessToken = (string)$cache['access_token'];
                        return self::$accessToken;
                    }
                }
            } catch (Throwable $e) {}
        }

        $ch = curl_init(self::TOKEN_URL);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => http_build_query([
                'grant_type'    => 'refresh_token',
                'client_id'     => ZOHO_OAUTH_CLIENT_ID,
                'client_secret' => ZOHO_OAUTH_CLIENT_SECRET,
                'refresh_token' => ZOHO_OAUTH_REFRESH_TOKEN,
            ]),
            CURLOPT_TIMEOUT        => 15,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $response = curl_exec($ch);
        $curlErr  = curl_error($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($curlErr) {
            Logger::error('[ZohoPayments] OAuth cURL error: ' . $curlErr);
            throw new RuntimeException('Zoho OAuth connection failed: ' . $curlErr);
        }

        $data = json_decode((string)$response, true) ?? [];
        if ($httpCode === 200 && !empty($data['access_token'])) {
            self::$accessToken = $data['access_token'];
            $expiresIn = (int)($data['expires_in'] ?? 3600);
            try {
                Database::execute(
                    'INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES (\'ZOHO_PAYMENTS_TOKEN_CACHE\', :val, NOW())
                     ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = VALUES(updatedAt)',
                    [':val' => json_encode(['access_token' => self::$accessToken, 'expires_at' => time() + $expiresIn])]
                );
            } catch (Throwable $e) {}
            return self::$accessToken;
        }

        Logger::error('[ZohoPayments] OAuth token refresh failed HTTP=' . $httpCode . ' body=' . $response);
        throw new RuntimeException('Zoho OAuth token refresh failed');
    }

    /**
     * Create a Zoho payment session.
     * Returns the payments_session object from Zoho.
     */
    public static function createSession(
        float  $amount,
        string $referenceNumber,
        string $description,
        string $redirectUrl = ''
    ): array {
        $accountId   = ZOHO_PAYMENTS_ACCOUNT_ID;
        $accessToken = self::getAccessToken();

        $payload = [
            'amount'           => (float) round($amount, 2),
            'currency'         => 'INR',
            'description'      => substr($description, 0, 255),
            'reference_number' => $referenceNumber,
        ];

        $url = self::API_BASE . "/paymentsessions?account_id={$accountId}";
        $ch  = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode($payload),
            CURLOPT_HTTPHEADER     => [
                'Authorization: Zoho-oauthtoken ' . $accessToken,
                'Content-Type: application/json',
                'Accept: application/json',
            ],
            CURLOPT_TIMEOUT        => 15,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr  = curl_error($ch);
        curl_close($ch);

        if ($curlErr) {
            throw new RuntimeException("Zoho API cURL error: $curlErr");
        }

        $data = json_decode($response, true);

        if ($httpCode < 200 || $httpCode >= 300) {
            $errMsg = $data['message'] ?? $response;
            Logger::error('[ZohoPayments] Session creation failed HTTP=' . $httpCode . ' response=' . $response . ' payload=' . json_encode($payload));
            throw new RuntimeException("Zoho session creation failed (HTTP $httpCode): $errMsg");
        }

        return $data['payments_session'] ?? $data;
    }

    /**
     * Fetch a payment session from Zoho and return its status + payment_id (if paid).
     *
     * @return array{status: string, payment_id: string}
     */
    public static function getSessionDetails(string $sessionId): array
    {
        $accountId   = ZOHO_PAYMENTS_ACCOUNT_ID;
        $accessToken = self::getAccessToken();

        $url = self::API_BASE . "/paymentsessions/{$sessionId}?account_id={$accountId}";
        $ch  = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => [
                'Authorization: Zoho-oauthtoken ' . $accessToken,
                'Accept: application/json',
            ],
            CURLOPT_TIMEOUT        => 10,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr  = curl_error($ch);
        curl_close($ch);

        if ($curlErr || $httpCode < 200 || $httpCode >= 300) {
            Logger::warn('[ZohoPayments] getSessionDetails failed HTTP=' . $httpCode . ' err=' . $curlErr);
            return ['status' => 'unknown', 'payment_id' => ''];
        }

        $data = json_decode($response, true);
        $session = $data['payments_session'] ?? $data;
        $paymentId = (string) ($session['payment_id'] ?? ($session['payments'][0]['payment_id'] ?? ''));
        return [
            'status'     => strtolower((string) ($session['status'] ?? 'unknown')),
            'payment_id' => $paymentId,
        ];
    }

    /**
     * Fetch a payment session from Zoho and return its status string.
     * Returns 'paid', 'pending', 'failed', etc. (lowercase Zoho values).
     */
    public static function getSessionStatus(string $sessionId): string
    {
        return self::getSessionDetails($sessionId)['status'];
    }

    /**
     * Verify the X-Zoho-Webhook-Signature header.
     * Format: t=TIMESTAMP,v=HMAC_HEX
     * HMAC = SHA256( signingKey, "TIMESTAMP.rawBody" )
     */
    public static function verifyWebhookSignature(string $rawBody, string $signatureHeader): bool
    {
        $signingKey = ZOHO_PAYMENTS_WEBHOOK_SECRET; // use the webhook-specific secret
        if (!$signingKey || !$signatureHeader) {
            Logger::warn('[ZohoPayments] Webhook signature verification rejected — missing signing key or signature header');
            return false;
        }

        // Parse "t=1234567890,v=abc123..."
        $parts = [];
        foreach (explode(',', $signatureHeader) as $part) {
            [$k, $v] = array_pad(explode('=', $part, 2), 2, '');
            $parts[trim($k)] = trim($v);
        }

        $timestamp = $parts['t'] ?? '';
        $received  = $parts['v'] ?? '';

        if (!$timestamp || !$received) {
            Logger::warn('[ZohoPayments] Malformed webhook signature header');
            return false;
        }

        $dataString = "{$timestamp}.{$rawBody}";
        $expected   = hash_hmac('sha256', $dataString, $signingKey);

        return hash_equals($expected, $received);
    }
}
