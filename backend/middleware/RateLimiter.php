<?php
declare(strict_types=1);

class RateLimiter
{
    private static function bucketFile(string $ip, string $action): ?string
    {
        $dir = sys_get_temp_dir() . '/wmd_ratelimit';
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            return null;
        }

        $safeAction = preg_replace('/[^A-Za-z0-9_-]/', '_', $action) ?: 'DEFAULT';
        $safeIp     = $ip !== '' ? $ip : 'unknown';
        return $dir . '/' . hash('sha256', $safeAction . '|' . $safeIp) . '.json';
    }

    /**
     * Reset the rate-limit bucket for an IP and action (e.g. after a successful login/unlock).
     */
    public static function reset(string $ip, string $action): void
    {
        $file = self::bucketFile($ip, $action);
        if ($file !== null && file_exists($file)) {
            @unlink($file);
        }
    }

    /**
     * Check if request should be rate-limited.
     * Uses per-(action, IP) atomic sliding-window counters stored outside web root.
     *
     * @param string $ip             Client IP
     * @param string $action         Action identifier (e.g., 'LOGIN_ATTEMPT')
     * @param int    $maxAttempts    Max attempts in window
     * @param int    $windowSeconds  Time window in seconds
     * @return bool  True if request is allowed, false if rate-limited
     */
    public static function check(string $ip, string $action, int $maxAttempts = 10, int $windowSeconds = 900): bool
    {
        $file = self::bucketFile($ip, $action);
        if ($file === null) {
            return true;
        }

        $fh = @fopen($file, 'c+');
        if (!$fh) {
            return true;
        }

        $allowed = true;
        try {
            if (@flock($fh, LOCK_EX)) {
                $raw = stream_get_contents($fh);
                $now = time();
                $cutoff = $now - $windowSeconds;
                $timestamps = [];

                if ($raw !== false && $raw !== '') {
                    $decoded = json_decode($raw, true);
                    if (is_array($decoded)) {
                        foreach ($decoded as $ts) {
                            if (is_int($ts) && $ts >= $cutoff) {
                                $timestamps[] = $ts;
                            }
                        }
                    }
                }

                if (count($timestamps) >= $maxAttempts) {
                    $allowed = false;
                } else {
                    $timestamps[] = $now;
                }

                ftruncate($fh, 0);
                rewind($fh);
                fwrite($fh, json_encode($timestamps));
                fflush($fh);
                @flock($fh, LOCK_UN);
            }
        } finally {
            fclose($fh);
        }

        return $allowed;
    }

    /**
     * Middleware factory: returns a closure that checks rate limit before proceeding.
     */
    public static function limit(string $action, int $maxAttempts = 10, int $windowSeconds = 900): Closure
    {
        return function (Request $req) use ($action, $maxAttempts, $windowSeconds): void {
            $ip = $req->ip ?? 'unknown';
            if (!self::check($ip, $action, $maxAttempts, $windowSeconds)) {
                Response::error('Too many requests. Please try again later.', 429);
            }
        };
    }
}
