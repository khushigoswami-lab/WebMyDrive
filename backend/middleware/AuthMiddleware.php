<?php
/**
 * Auth Middleware
 *
 * Mirrors src/middleware/auth.ts:
 *  - authenticate(): verify Bearer JWT, inject req->user, block disabled accounts
 *  - authorize(roles[]): check role list
 *
 * Middleware functions accept a Request object.
 * They call Response::error() (exits) on failure, or return on success.
 */

declare(strict_types=1);

class AuthMiddleware
{
    /**
     * Verify the Bearer JWT and set $request->user = ['userId' => int, 'role' => string].
     * Blocks disabled USER accounts from accessing protected routes.
     */
    public static function authenticate(Request $request): void
    {
        $token = $request->bearerToken();

        if ($token === null || $token === '') {
            Response::error('Unauthorized', 401);
        }

        try {
            $payload = JwtHelper::decode($token);
        } catch (RuntimeException $e) {
            $msg = $e->getMessage();
            if ($msg === 'TokenExpiredError') {
                Response::error('Session expired. Please log in again.', 401);
            }
            Response::error('Invalid token', 401);
        }

        $userId = (int) ($payload['userId'] ?? 0);
        $role = (string) ($payload['role'] ?? '');

        if ($userId === 0 || $role === '') {
            Response::error('Invalid token', 401);
        }

        // Check disabled / deleted / expired state across all roles
        if ($role === 'DISTRIBUTOR') {
            $distId = $userId < 0 ? abs($userId) : ($userId > 1000000 ? ($userId - 1000000) : null);
            if ($distId !== null) {
                $dist = Database::queryOne(
                    'SELECT status FROM "Distributor" WHERE id = :id',
                    [':id' => $distId]
                );
                if ($dist && strtoupper((string) $dist['status']) !== 'ACTIVE') {
                    Response::error('Your distributor account has been suspended. Please contact support.', 403);
                }
            } else {
                self::checkUserAccountStatus($userId);
            }
        } else {
            self::checkUserAccountStatus($userId);
        }

        $request->user = ['userId' => $userId, 'role' => $role];

        if (str_starts_with($request->path, '/api/admin/') && class_exists('GoogleWorkspaceService')) {
            $gwsPassphrase = $request->header('x-gws-passphrase');
            if ($gwsPassphrase !== null && $gwsPassphrase !== '') {
                GoogleWorkspaceService::setRuntimePassphrase($gwsPassphrase);
            }
        }
    }

    /**
     * Validate that a User row is not deleted, disabled, or past temporary admin expiry.
     */
    private static function checkUserAccountStatus(int $userId): void
    {
        try {
            $user = Database::queryOne(
                'SELECT isDisabled, deletedAt, rights FROM "User" WHERE id = :id',
                [':id' => $userId]
            );
        } catch (Throwable $e) {
            try {
                $user = Database::queryOne(
                    'SELECT isDisabled, rights FROM "User" WHERE id = :id',
                    [':id' => $userId]
                );
            } catch (Throwable $e2) {
                $user = Database::queryOne(
                    'SELECT isDisabled FROM "User" WHERE id = :id',
                    [':id' => $userId]
                );
            }
        }

        if (!$user) {
            return;
        }
        if (!empty($user['deletedAt'])) {
            Response::error('Account has been removed', 403);
        }
        if ((bool) ($user['isDisabled'] ?? false)) {
            Response::error('Your account has been suspended. Please contact support.', 403);
        }
        if (!empty($user['rights'])) {
            $rights = is_string($user['rights']) ? json_decode($user['rights'], true) : $user['rights'];
            if (is_array($rights) && !empty($rights['expiresAt'])) {
                $expTs = strtotime((string) $rights['expiresAt']);
                if ($expTs !== false && $expTs <= time()) {
                    Response::error('Temporary admin access has expired', 403);
                }
            }
        }
    }

    /**
     * Block mutating HTTP methods for read-only ADMIN accounts (never blocks SUPERADMIN).
     */
    private static function enforceReadOnlyAdminGuard(Request $request, array $user): void
    {
        if (
            strtoupper((string) ($user['role'] ?? '')) === 'ADMIN'
            && !in_array(strtoupper((string) $request->method), ['GET', 'HEAD', 'OPTIONS'], true)
            && class_exists('ConfigService')
            && ConfigService::isReadOnlyAdmin((int) $user['userId'], (string) $user['role'])
        ) {
            $method = strtoupper((string) $request->method);
            $trimmedPath = rtrim((string) $request->path, '/');
            if ($method === 'POST' && preg_match('#^/api/admin/invoices/\d+/attachment$#', $trimmedPath) === 1) {
                $effRights = ConfigService::getEffectiveUserRights((int) $user['userId'], (string) $user['role']);
                if (!empty($effRights['canAttachInvoices'])) {
                    return;
                }
            }
            Response::error('Forbidden: View-only admin accounts cannot make changes', 403);
        }
    }

    /**
     * Returns a closure that allows only the given roles.
     * Must be used AFTER authenticate().
     *
     * @param string[] $roles
     */
    public static function authorize(array $roles): callable
    {
        return function (Request $request) use ($roles): void {
            $user = $request->user;
            if ($user === null || !in_array($user['role'], $roles, true)) {
                Response::error('Forbidden', 403);
            }
            self::enforceReadOnlyAdminGuard($request, $user);
        };
    }

    /**
     * Combined middleware: authenticate + authorize.
     * Convenient for admin routes.
     *
     * @param string[] $roles
     * @return callable[]
     */
    public static function adminOnly(array $roles = ['ADMIN', 'SUPERADMIN']): array
    {
        return [
            [self::class, 'authenticate'],
            self::authorize($roles),
        ];
    }

    /**
     * Authorize either ADMIN/SUPERADMIN, or a USER with hasAdminAccess = 1.
     */
    public static function authorizeManagement(): callable
    {
        return function (Request $request): void {
            $user = $request->user;
            if ($user === null) {
                Response::error('Unauthorized', 401);
            }
            if (in_array($user['role'], ['ADMIN', 'SUPERADMIN'], true)) {
                self::enforceReadOnlyAdminGuard($request, $user);
                return;
            }
            $dbUser = Database::queryOne('SELECT hasAdminAccess FROM `User` WHERE id = :id', [':id' => $user['userId']]);
            if ($dbUser && !empty($dbUser['hasAdminAccess'])) {
                return;
            }
            Response::error('Forbidden: Management access required', 403);
        };
    }

    public static function managementOnly(): array
    {
        return [
            [self::class, 'authenticate'],
            self::authorizeManagement(),
        ];
    }
}
