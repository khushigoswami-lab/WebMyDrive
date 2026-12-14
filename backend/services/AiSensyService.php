<?php
/**
 * AiSensyService — Integration with AiSensy WhatsApp Business Campaign API v2.
 *
 * Safety:
 *   - Never logs AISENSY_API_KEY.
 *   - Respects $dryRun flag (and AISENSY_DRY_RUN constant as a hard guard).
 *   - Never marks a message DELIVERED from a 200 OK alone; marks ACCEPTED.
 */

declare(strict_types=1);

class AiSensyService
{
    /**
     * Normalize a raw phone number to international digits-only format (10-15 digits).
     * Prepends AISENSY_DEFAULT_COUNTRY_CODE (default 91) for 10-digit Indian mobile numbers.
     */
    public static function normalizePhone(?string $rawPhone): ?string
    {
        if ($rawPhone === null) {
            return null;
        }
        $trimmed = trim($rawPhone);
        if ($trimmed === '') {
            return null;
        }

        // Strip spaces, dashes, +, parentheses, and any other non-digit characters
        $digits = preg_replace('/\D+/', '', $trimmed) ?? '';
        if ($digits === '') {
            return null;
        }

        // Strip leading 0 if 11 digits (e.g. 098XXXXXXXX -> 98XXXXXXXX)
        if (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            $digits = substr($digits, 1);
        }

        // Prepend default country code for 10-digit numbers
        if (strlen($digits) === 10) {
            $cc = preg_replace('/\D+/', '', (string) AISENSY_DEFAULT_COUNTRY_CODE) ?: '91';
            $digits = $cc . $digits;
        }

        $len = strlen($digits);
        if ($len < 10 || $len > 15) {
            return null;
        }

        return $digits;
    }

    /**
     * Send an approved template message via AiSensy Campaign API v2.
     *
     * @param string   $destination  Normalized digits-only phone number
     * @param string   $userName     Customer display name
     * @param string[] $params       Ordered template parameters {{1}}..{{8}}
     * @param string   $campaignName Live API campaign name in AiSensy
     * @param bool     $dryRun       If true, simulates without calling AiSensy
     *
     * @return array{
     *   success: bool,
     *   dryRun: bool,
     *   status: string,
     *   httpCode: int,
     *   response: array<string,mixed>,
     *   externalMessageId: ?string,
     *   error: ?string
     * }
     */
    public static function sendTemplateMessage(
        string $destination,
        string $userName,
        array $params,
        string $campaignName,
        bool $dryRun
    ): array {
        $campaignName = trim($campaignName) ?: (string) AISENSY_CAMPAIGN_NAME;
        $userName     = trim($userName) ?: 'Valued Customer';
        $normalizedParams = array_values(array_map(static fn($v): string => (string) $v, $params));

        // Enforce AISENSY_DRY_RUN env guard if enabled
        $effectiveDryRun = $dryRun || (defined('AISENSY_DRY_RUN') && AISENSY_DRY_RUN === true);

        if ($effectiveDryRun) {
            return [
                'success'           => true,
                'dryRun'            => true,
                'status'            => 'DRY_RUN',
                'httpCode'          => 200,
                'response'          => [
                    'dryRun'         => true,
                    'campaignName'   => $campaignName,
                    'destination'    => $destination,
                    'userName'       => $userName,
                    'templateParams' => $normalizedParams,
                ],
                'externalMessageId' => null,
                'error'             => null,
            ];
        }

        $apiKey = trim((string) AISENSY_API_KEY);
        $apiUrl = trim((string) AISENSY_API_URL) ?: 'https://backend.aisensy.com/campaign/t1/api/v2';

        if ($apiKey === '') {
            return [
                'success'           => false,
                'dryRun'            => false,
                'status'            => 'FAILED',
                'httpCode'          => 0,
                'response'          => [],
                'externalMessageId' => null,
                'error'             => 'AISENSY_API_KEY is not configured in backend/.env',
            ];
        }

        $payload = [
            'apiKey'         => $apiKey,
            'campaignName'   => $campaignName,
            'destination'    => $destination,
            'userName'       => $userName,
            'templateParams' => $normalizedParams,
        ];

        $jsonPayload = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if ($jsonPayload === false) {
            return [
                'success'           => false,
                'dryRun'            => false,
                'status'            => 'FAILED',
                'httpCode'          => 0,
                'response'          => [],
                'externalMessageId' => null,
                'error'             => 'Failed to JSON-encode AiSensy payload',
            ];
        }

        $ch = curl_init($apiUrl);
        if ($ch === false) {
            return [
                'success'           => false,
                'dryRun'            => false,
                'status'            => 'FAILED',
                'httpCode'          => 0,
                'response'          => [],
                'externalMessageId' => null,
                'error'             => 'Failed to initialize cURL',
            ];
        }

        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $jsonPayload,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT        => 15,
            CURLOPT_HTTPHEADER     => [
                'Content-Type: application/json',
                'Accept: application/json',
            ],
        ]);

        $rawBody  = curl_exec($ch);
        $curlErr  = curl_error($ch);
        $curlErrNo = curl_errno($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($rawBody === false || $curlErrNo !== 0) {
            $safeErr = str_replace($apiKey, '[REDACTED]', $curlErr ?: 'cURL transport error');
            Logger::warn("[AiSensy] Transport error to {$destination}: {$safeErr}");
            return [
                'success'           => false,
                'dryRun'            => false,
                'status'            => 'FAILED',
                'httpCode'          => $httpCode,
                'response'          => ['curlError' => $safeErr],
                'externalMessageId' => null,
                'error'             => $safeErr,
            ];
        }

        $decoded = json_decode((string) $rawBody, true);
        if (!is_array($decoded)) {
            $decoded = ['raw' => substr(str_replace($apiKey, '[REDACTED]', (string) $rawBody), 0, 500)];
        }

        $isSuccess = $httpCode >= 200 && $httpCode < 300
            && (($decoded['success'] ?? true) !== false);

        $externalId = null;
        foreach (['submitted_message_id', 'messageId', 'message_id', 'id'] as $key) {
            if (!empty($decoded[$key]) && is_scalar($decoded[$key])) {
                $externalId = (string) $decoded[$key];
                break;
            }
        }
        if ($externalId === null && isset($decoded['data']) && is_array($decoded['data'])) {
            foreach (['submitted_message_id', 'messageId', 'id'] as $key) {
                if (!empty($decoded['data'][$key]) && is_scalar($decoded['data'][$key])) {
                    $externalId = (string) $decoded['data'][$key];
                    break;
                }
            }
        }

        if ($isSuccess) {
            return [
                'success'           => true,
                'dryRun'            => false,
                'status'            => 'ACCEPTED',
                'httpCode'          => $httpCode,
                'response'          => $decoded,
                'externalMessageId' => $externalId,
                'error'             => null,
            ];
        }

        $errMsg = (string) ($decoded['message'] ?? $decoded['error'] ?? "AiSensy API returned HTTP {$httpCode}");
        $errMsg = str_replace($apiKey, '[REDACTED]', $errMsg);
        Logger::warn("[AiSensy] API failure ({$httpCode}) for {$destination}: {$errMsg}");

        return [
            'success'           => false,
            'dryRun'            => false,
            'status'            => 'FAILED',
            'httpCode'          => $httpCode,
            'response'          => $decoded,
            'externalMessageId' => $externalId,
            'error'             => $errMsg,
        ];
    }

    /**
     * Check configuration and endpoint connectivity without sending a customer message.
     */
    public static function testConnection(): array
    {
        $apiKey       = trim((string) AISENSY_API_KEY);
        $apiUrl       = trim((string) AISENSY_API_URL) ?: 'https://backend.aisensy.com/campaign/t1/api/v2';
        $campaignName = trim((string) AISENSY_CAMPAIGN_NAME);
        $envDryRun    = defined('AISENSY_DRY_RUN') && AISENSY_DRY_RUN === true;

        $configured = $apiKey !== '' && $campaignName !== '';

        $reachable = false;
        $httpCode  = 0;
        $detail    = '';

        $ch = curl_init($apiUrl);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_POSTFIELDS     => '{}',
                CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT        => 8,
            ]);
            curl_exec($ch);
            $errNo    = curl_errno($ch);
            $err      = curl_error($ch);
            $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if ($errNo === 0 && $httpCode > 0) {
                $reachable = true;
                $detail    = "Endpoint reachable (HTTP {$httpCode})";
            } else {
                $detail = $err ?: 'Could not reach AiSensy endpoint';
            }
        }

        return [
            'configured'   => $configured,
            'hasApiKey'    => $apiKey !== '',
            'apiUrl'       => $apiUrl,
            'campaignName' => $campaignName,
            'envDryRun'    => $envDryRun,
            'reachable'    => $reachable,
            'httpCode'     => $httpCode,
            'message'      => $configured
                ? ($reachable ? 'AiSensy configured and endpoint reachable' : "Configured, but endpoint check failed: {$detail}")
                : 'AISENSY_API_KEY or AISENSY_CAMPAIGN_NAME is missing in backend/.env',
        ];
    }
}
