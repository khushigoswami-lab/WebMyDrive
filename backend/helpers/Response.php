<?php
/**
 * Response — HTTP response helper
 *
 * Mirrors Express's res.json() / res.status() pattern.
 * All JSON responses include CORS headers.
 */

declare(strict_types=1);

class Response
{
    private static bool $headersSent = false;

    /**
     * Send a JSON response and stop execution.
     *
     * @param mixed  $data   Any JSON-serializable value
     * @param int    $status HTTP status code (default 200)
     */
    public static function json(mixed $data, int $status = 200): never
    {
        if (!self::$headersSent) {
            self::sendCorsHeaders();
            http_response_code($status);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
            header('Pragma: no-cache');
            header('Expires: 0');
            self::$headersSent = true;
        }
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    /**
     * Shorthand for 4xx / 5xx error responses.
     */
    public static function error(string $message, int $status = 500): never
    {
        self::json(['error' => $message], $status);
    }

    /**
     * Respond to a CORS preflight OPTIONS request.
     */
    public static function handleOptions(): never
    {
        self::sendCorsHeaders();
        http_response_code(204);
        exit;
    }

    // ── Private ───────────────────────────────────────────────────────────────

    private static function sendCorsHeaders(): void
    {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $allowedOrigins = array_filter(array_map(
            'trim',
            explode(',', ALLOWED_ORIGINS)
        ));

        $isSameOrigin = false;
        if (!empty($origin) && !empty($_SERVER['HTTP_HOST'])) {
            $originHost = parse_url($origin, PHP_URL_HOST);
            if ($originHost && strcasecmp($originHost, $_SERVER['HTTP_HOST']) === 0) {
                $isSameOrigin = true;
            }
        }

        $allowed = '';
        if ($origin !== '') {
            if ($isSameOrigin || (!empty($allowedOrigins) && in_array($origin, $allowedOrigins, true))) {
                $allowed = $origin;
            } elseif (APP_ENV !== 'production') {
                $originHost = parse_url($origin, PHP_URL_HOST) ?: '';
                if (in_array($originHost, ['localhost', '127.0.0.1'], true)) {
                    $allowed = $origin;
                }
            }
        }

        if ($allowed !== '') {
            header("Access-Control-Allow-Origin: $allowed");
            header('Access-Control-Allow-Credentials: true');
        }
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-GWS-Passphrase');
        header('Vary: Origin');
    }
}
