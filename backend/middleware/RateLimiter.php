<?php
declare(strict_types=1);

class RateLimiter
{
    /**
     * Check if request should be rate-limited.
     * Uses AuditLog table to count recent actions by IP.
     *
     * @param string $ip      Client IP
     * @param string $action  Action identifier (e.g., 'LOGIN_ATTEMPT')
     * @param int    $maxAttempts  Max attempts in window
     * @param int    $windowSeconds  Time window in seconds
     * @return bool  True if request is allowed, false if rate-limited
     */
    public static function check(string $ip, string $action, int $maxAttempts = 10, int $windowSeconds = 900): bool
    {
        // Rate limiting disabled
        return true;
    }

    /**
     * Middleware factory: returns a closure that checks rate limit before proceeding.
     */
    public static function limit(string $action, int $maxAttempts = 10, int $windowSeconds = 900): Closure
    {
        return function (Request $req) {
            // Rate limiting disabled
        };
    }
}
