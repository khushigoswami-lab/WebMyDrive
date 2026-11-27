<?php
/**
 * UserController — Mirrors /src/routes/user.ts (inline route handlers)
 *
 * Routes:
 *   GET  /api/user/workspace          [authenticated]
 *   GET  /api/user/check-username
 *   GET  /api/user/plans              (public)
 *   POST /api/user/plans/:id/purchase [authenticated]
 *   GET  /api/user/orders             [authenticated]
 *   PUT  /api/user/profile            [authenticated]
 */

declare(strict_types=1);

class UserController
{
    public function getWorkspace(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        $workspace = Database::queryOne(
            'SELECT w.*, p.id AS planId, p.name AS planName, p.price AS planPrice
             FROM `Workspace` w
             LEFT JOIN "Plan" p ON p.id = w.planId
             WHERE w.userId = :uid
             ORDER BY w.createdAt DESC
             LIMIT 1',
            [':uid' => $userId]
        );
        Response::json(['workspace' => $workspace]);
    }

    public function checkUsername(Request $req): void
    {
        $username = (string) ($req->query['u'] ?? '');
        if (!$username)
            Response::error('Username required', 400);

        $emailToSearch = str_contains($username, '@') ? $username : ($username . '@' . APP_DOMAIN);
        $base = strtolower(preg_replace('/[^a-z0-9._-]/', '', explode('@', $emailToSearch)[0]));

        $existing = Database::queryOne(
            'SELECT id FROM `User` WHERE email = :e1 OR displayEmail = :e2',
            [':e1' => $emailToSearch, ':e2' => $emailToSearch]
        );

        if (!$existing) {
            $existing = Database::queryOne(
                'SELECT id FROM "ExistingUser" WHERE username = :e',
                [':e' => $emailToSearch]
            );
        }

        if ($existing) {
            $year = date('Y');
            $candidates = [
                "{$base}{$year}",
                "{$base}" . (rand(100, 999)),
                "{$base}_drive",
                "{$base}pro",
                "{$base}" . (rand(10, 99)),
            ];

            $suggestions = [];
            foreach ($candidates as $candidate) {
                if (count($suggestions) >= 2)
                    break;
                $candidateEmail = $candidate . '@' . APP_DOMAIN;
                $conflict = Database::queryOne(
                    'SELECT id FROM `User` WHERE email = :e1 OR displayEmail = :e2',
                    [':e1' => $candidateEmail, ':e2' => $candidateEmail]
                ) ?? Database::queryOne(
                    'SELECT id FROM "ExistingUser" WHERE username = :e',
                    [':e' => $candidateEmail]
                );
                if (!$conflict) {
                    $suggestions[] = $candidateEmail;
                }
            }

            if (count($suggestions) < 2) {
                $suggestions[] = $base . substr((string) time(), -4) . '@' . APP_DOMAIN;
            }

            Response::json(['available' => false, 'suggestions' => $suggestions]);
        }

        Response::json(['available' => true, 'email' => $emailToSearch]);
    }

    public function getPlans(Request $req): void
    {
        $plans = Database::query('SELECT * FROM "Plan" WHERE isActive = 1 ORDER BY price ASC');
        $globalConfig = ConfigService::getGlobalPlanConfig();

        $finalPlans = array_map(function (array $p) use ($globalConfig): array {
            if (!isset($p['hasOverride']) || !(bool) $p['hasOverride']) {
                $p['price'] = $globalConfig['priceINR'];
                $p['priceINR'] = $globalConfig['priceINR'];
                $p['storageGB'] = $globalConfig['storageGB'];
            }
            return $p;
        }, $plans);

        Response::json(['plans' => $finalPlans]);
    }

    public function purchasePlan(Request $req): void
    {
        $planId = (int) ($req->params['id'] ?? 0);
        $userId = $req->user['userId'] ?? null;

        if (!$userId)
            Response::error('Unauthorized', 401);

        $plan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $planId]);
        if (!$plan)
            Response::error('Plan not found', 404);

        $now = date('Y-m-d H:i:s');
        $orderId = Database::insert(
            'INSERT INTO `Order` (userId, planId, amount, currency, status, createdAt, updatedAt)
             VALUES (:uid, :pid, :amt, \'INR\', \'PENDING\', :now1, :now2)',
            [':uid' => $userId, ':pid' => $planId, ':amt' => (float) $plan['price'], ':now1' => $now, ':now2' => $now]
        );

        AuditService::log('PLAN_PURCHASE_REQUEST', $userId, $req->ip, [
            'planId' => $planId,
            'planName' => $plan['name'],
            'amount' => $plan['price'],
            'orderId' => $orderId,
        ]);

        $order = Database::queryOne('SELECT * FROM `Order` WHERE id = :id', [':id' => $orderId]);
        Response::json([
            'order' => $order,
            'message' => "Purchase request for \"{$plan['name']}\" created. Pending payment.",
        ]);
    }

    public function getOrders(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        $orders = Database::query(
            'SELECT o.*, p.name AS planName FROM `Order` o LEFT JOIN "Plan" p ON p.id = o.planId WHERE o.userId = :uid ORDER BY o.createdAt DESC LIMIT 20',
            [':uid' => $userId]
        );
        Response::json(['orders' => $orders]);
    }

    // ── Profile update helpers ────────────────────────────────────────────────

    /**
     * Returns the provisioned @webmydrive.com email for a user's active workspace,
     * or null if not yet provisioned (PENDING / demo / no workspace).
     */
    private static function getWorkspaceEmail(int $userId): ?string
    {
        $ws = Database::queryOne(
            'SELECT googleCustomerId, metadata FROM `Workspace`
             WHERE userId = :uid AND status = \'ACTIVE\'
             ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if (!$ws) return null;
        $meta  = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $email = $meta['email'] ?? $ws['googleCustomerId'] ?? null;
        return GoogleWorkspaceService::isProvisioned($email) ? $email : null;
    }

    // ── Profile update endpoints ──────────────────────────────────────────────

    /**
     * Unified profile update endpoint for user portal self-service.
     * Allows updating: Name, Company Name, Phone, Location (Country/Timezone), Recovery Email/Phone.
     * Note: Username / Primary Email CANNOT be changed from here.
     */
    public function updateProfileDetails(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) Response::error('User not found', 404);

        $rights = ConfigService::getEffectiveUserRights((int)$userId, (string)$user['role']);
        if (isset($rights['canEditProfile']) && !$rights['canEditProfile']) {
            Response::error('Profile editing has been disabled by the administrator.', 403);
        }

        // Extract input fields — username/email is strictly excluded and cannot be changed
        $firstName     = trim((string) ($req->body['firstName'] ?? ''));
        $lastName      = trim((string) ($req->body['lastName'] ?? ''));
        $fullName      = trim((string) ($req->body['name'] ?? "$firstName $lastName"));
        if (!$fullName && ($firstName || $lastName)) {
            $fullName = trim("$firstName $lastName");
        }
        $companyName   = trim((string) ($req->body['companyName'] ?? ''));
        $phone         = trim((string) ($req->body['phone'] ?? ''));
        $country       = trim((string) ($req->body['country'] ?? ''));
        $timezone      = trim((string) ($req->body['timezone'] ?? ''));
        $recoveryEmail = trim((string) ($req->body['recoveryEmail'] ?? ''));
        $recoveryPhone = trim((string) ($req->body['recoveryPhone'] ?? ''));

        if ($recoveryEmail !== '' && !filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid recovery email address format', 400);
        }

        // Compare old vs new values to compute exact delta
        $oldName          = trim((string) ($user['name'] ?? ''));
        $oldCompany       = trim((string) ($user['companyName'] ?? ''));
        $oldPhone         = trim((string) ($user['phone'] ?? ''));
        $oldCountry       = trim((string) ($user['country'] ?? ''));
        $oldTimezone      = trim((string) ($user['timezone'] ?? ''));
        $oldRecoveryEmail = trim((string) ($user['recoveryEmail'] ?? ''));
        $oldRecoveryPhone = trim((string) ($user['recoveryPhone'] ?? ''));

        $displayName = $oldName ?: ($user['email'] ? explode('@', $user['email'])[0] : 'User');

        $changes = [];
        $logParts = [];

        // 1. Phone number
        if ($phone !== $oldPhone) {
            $changes['phone'] = ['old' => $oldPhone, 'new' => $phone];
            if ($oldPhone === '') {
                $logParts[] = "{$displayName} added phone number '{$phone}'";
            } elseif ($phone === '') {
                $logParts[] = "{$displayName} removed phone number (was '{$oldPhone}')";
            } else {
                $logParts[] = "{$displayName} changed phone number from '{$oldPhone}' to '{$phone}'";
            }
        }

        // 2. Company name
        if ($companyName !== $oldCompany) {
            $changes['companyName'] = ['old' => $oldCompany, 'new' => $companyName];
            if ($oldCompany === '') {
                $logParts[] = "{$displayName} set company name to '{$companyName}'";
            } elseif ($companyName === '') {
                $logParts[] = "{$displayName} removed company name (was '{$oldCompany}')";
            } else {
                $logParts[] = "Company name changed from '{$oldCompany}' to '{$companyName}'";
            }
        }

        // 3. Name
        if ($fullName !== '' && $fullName !== $oldName) {
            $changes['name'] = ['old' => $oldName, 'new' => $fullName];
            $logParts[] = "{$displayName} changed name from '{$oldName}' to '{$fullName}'";
        }

        // 4. Country
        if ($country !== $oldCountry) {
            $changes['country'] = ['old' => $oldCountry, 'new' => $country];
            $logParts[] = "{$displayName} changed country from '{$oldCountry}' to '{$country}'";
        }

        // 5. Timezone
        if ($timezone !== $oldTimezone) {
            $changes['timezone'] = ['old' => $oldTimezone, 'new' => $timezone];
            $logParts[] = "{$displayName} changed timezone from '{$oldTimezone}' to '{$timezone}'";
        }

        // 6. Recovery Email
        if ($recoveryEmail !== $oldRecoveryEmail) {
            $changes['recoveryEmail'] = ['old' => $oldRecoveryEmail, 'new' => $recoveryEmail];
            $logParts[] = "{$displayName} changed recovery email from '{$oldRecoveryEmail}' to '{$recoveryEmail}'";
        }

        // 7. Recovery Phone
        if ($recoveryPhone !== $oldRecoveryPhone) {
            $changes['recoveryPhone'] = ['old' => $oldRecoveryPhone, 'new' => $recoveryPhone];
            $logParts[] = "{$displayName} changed recovery phone from '{$oldRecoveryPhone}' to '{$recoveryPhone}'";
        }

        // If no changes were detected, return early
        if (empty($changes)) {
            Response::json([
                'success' => true,
                'message' => 'No changes made to profile',
                'summary' => '',
            ]);
            return;
        }

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `User` SET
                name = :name,
                companyName = :cn,
                phone = :phone,
                country = :country,
                timezone = :tz,
                recoveryEmail = :re,
                recoveryPhone = :rp,
                updatedAt = :now
             WHERE id = :id',
            [
                ':name'    => $fullName ?: ($oldName ?: null),
                ':cn'      => $companyName ?: null,
                ':phone'   => $phone ?: null,
                ':country' => $country ?: null,
                ':tz'      => $timezone ?: null,
                ':re'      => $recoveryEmail ?: null,
                ':rp'      => $recoveryPhone ?: null,
                ':now'     => $now,
                ':id'      => $userId,
            ]
        );

        // Sync to Google Workspace if relevant fields changed
        $wsEmail = self::getWorkspaceEmail($userId);
        if ($wsEmail) {
            if (isset($changes['name']) && ($firstName || $lastName)) {
                GoogleWorkspaceService::updateName($wsEmail, $firstName ?: explode('@', $wsEmail)[0], $lastName);
            }
            if (isset($changes['phone']) && $phone) {
                GoogleWorkspaceService::updatePhone($wsEmail, $phone);
            }
            if (isset($changes['recoveryEmail']) || isset($changes['recoveryPhone'])) {
                GoogleWorkspaceService::updateRecovery($wsEmail, $recoveryEmail ?: null, $recoveryPhone ?: null);
            }
        }

        // Sync to ExistingUser record if present
        $eu = Database::queryOne('SELECT id FROM `ExistingUser` WHERE linkedUserId = :uid OR username = :em', [':uid' => $userId, ':em' => $user['email']]);
        if ($eu) {
            $euSql = 'UPDATE `ExistingUser` SET recoveryEmail = :re, recoveryPhone = :rp, updatedAt = :now';
            $euParams = [':re' => $recoveryEmail ?: null, ':rp' => $recoveryPhone ?: null, ':now' => $now, ':euid' => $eu['id']];
            if ($firstName || $lastName) {
                $euSql .= ', firstName = :fn, lastName = :ln';
                $euParams[':fn'] = $firstName ?: explode('@', $user['email'])[0];
                $euParams[':ln'] = $lastName;
            }
            $euSql .= ' WHERE id = :euid';
            Database::execute($euSql, $euParams);
        }

        $summaryText = implode('; ', $logParts);

        // Record in AuditLog table
        AuditService::log(
            'USER_PROFILE_UPDATED',
            $userId,
            $req->ip,
            [
                'targetUserId' => $userId,
                'email'        => $user['email'],
                'name'         => $fullName ?: $oldName,
                'companyName'  => $companyName,
                'actor'        => $displayName,
                'summary'      => $summaryText,
                'changes'      => $changes,
            ]
        );

        // Record in UserFollowupNote for Admin CRM timeline
        try {
            $fup = Database::queryOne('SELECT id FROM `UserFollowup` WHERE userId = :uid', [':uid' => $userId]);
            $followupId = $fup ? (int)$fup['id'] : null;
            if (!$followupId) {
                $followupId = Database::insert(
                    'INSERT INTO `UserFollowup` (userId, status, contactMethod, notes, lastContactedAt, createdAt, updatedAt)
                     VALUES (:uid, \'ACTIVE\', \'PORTAL\', :notes, NOW(), NOW(), NOW())',
                    [':uid' => $userId, ':notes' => $summaryText]
                );
            } else {
                Database::execute(
                    'UPDATE `UserFollowup` SET lastContactedAt = NOW(), notes = :notes, updatedAt = NOW() WHERE id = :id',
                    [':notes' => $summaryText, ':id' => $followupId]
                );
            }

            Database::insert(
                'INSERT INTO `UserFollowupNote` (followupId, userId, adminName, note, status, contactMethod, createdAt)
                 VALUES (:fid, :uid, :adminName, :note, \'PROFILE_UPDATE\', \'PORTAL_SELF\', NOW())',
                [
                    ':fid'       => $followupId,
                    ':uid'       => $userId,
                    ':adminName' => 'System (Self-Service)',
                    ':note'      => $summaryText,
                ]
            );
        } catch (Throwable $fupEx) {
            Logger::warn("[updateProfileDetails] Failed to insert UserFollowupNote: " . $fupEx->getMessage());
        }

        Response::json([
            'success' => true,
            'message' => 'Profile updated successfully',
            'summary' => $summaryText,
            'changes' => $changes,
            'user'    => [
                'name'          => $fullName ?: $oldName,
                'companyName'   => $companyName ?: null,
                'phone'         => $phone ?: null,
                'country'       => $country ?: null,
                'timezone'      => $timezone ?: null,
                'recoveryEmail' => $recoveryEmail ?: null,
                'recoveryPhone' => $recoveryPhone ?: null,
            ],
        ]);
    }

    public function updateName(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        $oldName = trim((string)($user['name'] ?? ''));

        $firstName = trim((string) ($req->body['firstName'] ?? ''));
        $lastName  = trim((string) ($req->body['lastName']  ?? ''));
        $fullName  = trim("$firstName $lastName");

        Database::execute(
            'UPDATE `User` SET name = :name, updatedAt = :now WHERE id = :id',
            [':name' => $fullName ?: null, ':now' => date('Y-m-d H:i:s'), ':id' => $userId]
        );

        if ($fullName !== $oldName) {
            $displayName = $oldName ?: ($user['email'] ? explode('@', $user['email'])[0] : 'User');
            $msg = "{$displayName} changed name from '{$oldName}' to '{$fullName}'";
            AuditService::log('USER_PROFILE_UPDATED', $userId, $req->ip, [
                'targetUserId' => $userId,
                'email'        => $user['email'] ?? '',
                'summary'      => $msg,
                'changes'      => ['name' => ['old' => $oldName, 'new' => $fullName]]
            ]);
        }

        // Sync to Google Workspace (non-blocking — DB update already succeeded)
        $wsEmail = self::getWorkspaceEmail($userId);
        if ($wsEmail) GoogleWorkspaceService::updateName($wsEmail, $firstName, $lastName);

        Response::json(['success' => true]);
    }

    public function updateContact(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        $oldPhone = trim((string)($user['phone'] ?? ''));

        $phone    = trim((string) ($req->body['phone']    ?? '')) ?: null;
        $country  = trim((string) ($req->body['country']  ?? '')) ?: null;
        $timezone = trim((string) ($req->body['timezone'] ?? '')) ?: null;

        Database::execute(
            'UPDATE `User` SET phone = :phone, country = :country, timezone = :tz, updatedAt = :now WHERE id = :id',
            [':phone' => $phone, ':country' => $country, ':tz' => $timezone, ':now' => date('Y-m-d H:i:s'), ':id' => $userId]
        );

        if ($phone !== $oldPhone) {
            $displayName = $user['name'] ?: ($user['email'] ? explode('@', $user['email'])[0] : 'User');
            $msg = "{$displayName} changed phone number from '{$oldPhone}' to '{$phone}'";
            AuditService::log('USER_PROFILE_UPDATED', $userId, $req->ip, [
                'targetUserId' => $userId,
                'email'        => $user['email'] ?? '',
                'summary'      => $msg,
                'changes'      => ['phone' => ['old' => $oldPhone, 'new' => $phone]]
            ]);
        }

        // Sync phone to Google Workspace (country/timezone are portal-only fields)
        if ($phone) {
            $wsEmail = self::getWorkspaceEmail($userId);
            if ($wsEmail) GoogleWorkspaceService::updatePhone($wsEmail, $phone);
        }

        Response::json(['success' => true]);
    }

    public function updateRecovery(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        $oldRecEmail = trim((string)($user['recoveryEmail'] ?? ''));
        $oldRecPhone = trim((string)($user['recoveryPhone'] ?? ''));

        $recoveryEmail = trim((string) ($req->body['recoveryEmail'] ?? '')) ?: null;
        $recoveryPhone = trim((string) ($req->body['recoveryPhone'] ?? '')) ?: null;

        if ($recoveryEmail && !filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid recovery email address', 400);
        }

        Database::execute(
            'UPDATE `User` SET recoveryEmail = :re, recoveryPhone = :rp, updatedAt = :now WHERE id = :id',
            [':re' => $recoveryEmail, ':rp' => $recoveryPhone, ':now' => date('Y-m-d H:i:s'), ':id' => $userId]
        );

        $parts = [];
        $displayName = $user['name'] ?: ($user['email'] ? explode('@', $user['email'])[0] : 'User');
        if ($recoveryEmail !== $oldRecEmail) {
            $parts[] = "{$displayName} changed recovery email from '{$oldRecEmail}' to '{$recoveryEmail}'";
        }
        if ($recoveryPhone !== $oldRecPhone) {
            $parts[] = "{$displayName} changed recovery phone from '{$oldRecPhone}' to '{$recoveryPhone}'";
        }
        if (!empty($parts)) {
            AuditService::log('USER_PROFILE_UPDATED', $userId, $req->ip, [
                'targetUserId' => $userId,
                'email'        => $user['email'] ?? '',
                'summary'      => implode('; ', $parts),
            ]);
        }

        // Sync recovery info to Google Workspace
        $wsEmail = self::getWorkspaceEmail($userId);
        if ($wsEmail) GoogleWorkspaceService::updateRecovery($wsEmail, $recoveryEmail, $recoveryPhone);

        Response::json(['success' => true]);
    }

    public function getStorage(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        // Resolve user's actual subscribed plan storage limit
        $planRow = Database::queryOne(
            'SELECT p.storageGB, p.name AS planName FROM `Workspace` w
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE w.userId = :uid AND w.status = \'ACTIVE\'
             ORDER BY w.createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        $userRow = Database::queryOne(
            'SELECT storageUsed, storageLimit FROM `User` WHERE id = :id',
            [':id' => $userId]
        );

        $planGb = (int)($planRow['storageGB'] ?? 0);
        $planLimitBytes = $planGb > 0
            ? ($planGb * 1024 * 1024 * 1024)
            : ((int)($userRow['storageLimit'] ?? (500 * 1024 * 1024 * 1024)));

        // Try Google Drive API for real user quota
        $wsEmail = $this->resolveWorkspaceEmailForUser((int)$userId);
        if ($wsEmail && GoogleWorkspaceService::isProvisioned($wsEmail)) {
            $info = GoogleWorkspaceService::getStorageInfo($wsEmail);
            $drives = GoogleWorkspaceService::getSharedDrives($wsEmail);
            $sharedStorage = 0;
            if (is_array($drives)) {
                foreach ($drives as $d) {
                    $sharedStorage += (int) ($d['storageUsed'] ?? 0);
                }
            }
            if ($info) {
                $totalUsed = (int) $info['used'] + $sharedStorage;
                Database::execute(
                    'UPDATE `User` SET storageUsed = :used, sharedDrivesCount = :sdc, sharedDrivesStorage = :sds WHERE id = :id',
                    [
                        ':used' => $totalUsed,
                        ':sdc'  => is_array($drives) ? count($drives) : 0,
                        ':sds'  => $sharedStorage,
                        ':id'   => $userId,
                    ]
                );

                Response::json([
                    'used'                => $totalUsed,
                    'personalUsed'        => $info['used'],
                    'sharedDrivesStorage' => $sharedStorage,
                    'sharedDrivesCount'   => is_array($drives) ? count($drives) : 0,
                    'limit'               => $planLimitBytes,
                    'planLimit'           => $planLimitBytes,
                    'planStorageGB'       => $planGb ?: 500,
                    'planName'            => $planRow['planName'] ?? '500GB Cloud Storage',
                    'breakdown'           => [
                        'drive'        => $info['drive'],
                        'driveTrash'   => $info['driveTrash'],
                        'mail'         => $info['mail'],
                        'sharedDrives' => $sharedStorage,
                    ],
                    'source'              => 'google',
                ]);
                return;
            }
        }

        // Fallback: DB-stored values
        Response::json([
            'used'          => (int) ($userRow['storageUsed'] ?? 0),
            'limit'         => $planLimitBytes,
            'planLimit'     => $planLimitBytes,
            'planStorageGB' => $planGb ?: 500,
            'planName'      => $planRow['planName'] ?? '500GB Cloud Storage',
            'breakdown'     => ['drive' => 0, 'driveTrash' => 0, 'mail' => 0],
            'source'        => 'db',
        ]);
    }

    public function getLoginHistory(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $logs = Database::query(
            'SELECT ip, details, createdAt FROM `AuditLog`
             WHERE userId = :uid AND action = \'LOGIN\'
             ORDER BY createdAt DESC LIMIT 20',
            [':uid' => $userId]
        );

        $history = array_map(function (array $row): array {
            return [
                'ip'   => $row['ip'] ?? '—',
                'date' => $row['createdAt'],
            ];
        }, $logs);

        Response::json(['history' => $history]);
    }

    public function getSessions(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        // Sessions within the JWT expiry window (7 days), not revoked
        $rows = Database::query(
            'SELECT id, ipAddress, userAgent, createdAt FROM "UserSession"
             WHERE userId = :uid AND revokedAt IS NULL
               AND createdAt > DATE_SUB(NOW(), INTERVAL 7 DAY)
             ORDER BY createdAt DESC LIMIT 20',
            [':uid' => $userId]
        );

        $sessions = array_map(function (array $r): array {
            return [
                'id'        => (int) $r['id'],
                'ip'        => $r['ipAddress'] ?? '—',
                'device'    => self::parseUserAgent($r['userAgent'] ?? ''),
                'createdAt' => $r['createdAt'],
            ];
        }, $rows);

        Response::json(['sessions' => $sessions]);
    }

    public function revokeSession(Request $req): void
    {
        $userId    = $req->user['userId'] ?? null;
        $sessionId = (int) ($req->params['id'] ?? 0);
        if (!$userId || !$sessionId) Response::error('Invalid request', 400);

        Database::execute(
            'UPDATE "UserSession" SET revokedAt = NOW() WHERE id = :sid AND userId = :uid',
            [':sid' => $sessionId, ':uid' => $userId]
        );

        Response::json(['success' => true]);
    }

    private function resolveWorkspaceEmailForUser(int $userId): ?string
    {
        $ws = Database::queryOne(
            'SELECT googleCustomerId, metadata FROM `Workspace`
             WHERE userId = :uid AND status = \'ACTIVE\'
             ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $email = $meta['email'] ?? null;
            if (!$email && !empty($ws['googleCustomerId']) && str_contains((string)$ws['googleCustomerId'], '@')) {
                $email = (string)$ws['googleCustomerId'];
            }
            if ($email && GoogleWorkspaceService::isProvisioned($email)) {
                return $email;
            }
        }
        $user = Database::queryOne('SELECT email FROM `User` WHERE id = :id', [':id' => $userId]);
        if ($user && GoogleWorkspaceService::isProvisioned($user['email'])) {
            return $user['email'];
        }
        return null;
    }

    public function getSharedDrives(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->resolveWorkspaceEmailForUser((int)$userId);
        if (!$wsEmail || !GoogleWorkspaceService::isProvisioned($wsEmail)) {
            Response::json(['drives' => [], 'provisioned' => false]);
            return;
        }

        $drives = GoogleWorkspaceService::getSharedDrives($wsEmail);

        Response::json(['drives' => $drives ?? [], 'provisioned' => true]);
    }

    public function createSharedDrive(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->resolveWorkspaceEmailForUser((int)$userId);
        if (!$wsEmail || !GoogleWorkspaceService::isProvisioned($wsEmail)) {
            Response::error('Google Workspace account is not provisioned or active yet', 400);
            return;
        }

        $body = $req->body;
        $name = trim($body['name'] ?? '');
        if ($name === '') {
            Response::error('Drive name is required', 422);
            return;
        }
        if (mb_strlen($name) > 100) {
            Response::error('Drive name cannot exceed 100 characters', 422);
            return;
        }

        $members = is_array($body['members'] ?? null) ? $body['members'] : [];

        try {
            $drive = GoogleWorkspaceService::createSharedDrive($wsEmail, $name, $members);
            AuditService::log('SHARED_DRIVE_CREATED', $userId, $req->ip, [
                'driveId'   => $drive['id'] ?? '',
                'driveName' => $drive['name'] ?? $name,
                'email'     => $wsEmail,
            ]);
            Response::json([
                'success' => true,
                'drive'   => $drive,
                'message' => 'Shared drive created successfully',
            ]);
        } catch (Throwable $e) {
            Logger::error("[UserController] createSharedDrive failed for $wsEmail: " . $e->getMessage());
            $msg = $e->getMessage();
            if (str_contains($msg, 'unauthorized_client') || str_contains($msg, 'not authorized for any of the scopes requested')) {
                Response::error('Google Workspace API scope not authorized. Please add https://www.googleapis.com/auth/drive to Domain-Wide Delegation for Client ID 104526546478900286213 in Google Admin Console.', 403);
                return;
            }
            if (str_contains($msg, 'userCannotCreateTeamDrives')) {
                Response::error('Shared drive creation is currently disabled in your Google Workspace. To enable it, go to Google Admin Console > Apps > Google Workspace > Drive and Docs > Sharing settings > Shared drive creation and allow users to create shared drives.', 403);
                return;
            }
            Response::error('Failed to create shared drive: ' . $msg, 500);
        }
    }

    public function refreshWorkspaceData(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $rights = ConfigService::getUserRightsConfig();
        if (!($rights['canRefreshStorage'] ?? true)) {
            Response::error('Storage refresh has been disabled by the administrator.', 403);
        }

        $limit = 3;
        $refreshCount = Database::count(
            '`AuditLog`',
            "userId = :uid AND action = 'WORKSPACE_REFRESH' AND createdAt > DATE_SUB(NOW(), INTERVAL 24 HOUR)",
            [':uid' => $userId]
        );

        if ($refreshCount >= $limit) {
            http_response_code(429);
            Response::json([
                'error'        => 'Refresh limit reached. You can refresh up to 3 times per 24 hours.',
                'refreshCount' => $refreshCount,
                'refreshLimit' => $limit,
            ]);
            return;
        }

        $ws = Database::queryOne(
            'SELECT googleCustomerId, metadata FROM `Workspace`
             WHERE userId = :uid AND status = \'ACTIVE\'
             ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );

        $storageInfo = null;
        if ($ws) {
            $meta    = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $wsEmail = $meta['email'] ?? $ws['googleCustomerId'] ?? null;
            if (GoogleWorkspaceService::isProvisioned($wsEmail)) {
                $storageInfo = GoogleWorkspaceService::getStorageInfo($wsEmail);
                if ($storageInfo) {
                    Database::execute(
                        'UPDATE `User` SET storageUsed = :used WHERE id = :id',
                        [':used' => $storageInfo['used'], ':id' => $userId]
                    );
                }
            }
        }

        AuditService::log('WORKSPACE_REFRESH', $userId, $req->ip, []);

        $newCount = $refreshCount + 1;
        Response::json([
            'success'      => true,
            'refreshCount' => $newCount,
            'refreshLimit' => $limit,
            'storage'      => $storageInfo,
        ]);
    }

    public function getWorkspaceSecurity(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $ws = Database::queryOne(
            'SELECT googleCustomerId, metadata FROM `Workspace`
             WHERE userId = :uid AND status = \'ACTIVE\'
             ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );

        if (!$ws) {
            Response::json(['provisioned' => false, 'twoFAEnabled' => null]);
            return;
        }

        $meta    = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $wsEmail = $meta['email'] ?? $ws['googleCustomerId'] ?? null;

        if (!GoogleWorkspaceService::isProvisioned($wsEmail)) {
            Response::json(['provisioned' => false, 'twoFAEnabled' => null]);
            return;
        }

        $twoFA = GoogleWorkspaceService::get2FAStatus($wsEmail);
        Response::json([
            'provisioned'    => true,
            'twoFAEnabled'   => $twoFA,
            'workspaceEmail' => $wsEmail,
        ]);
    }

    // ── Plan lifecycle helpers ─────────────────────────────────────────────────

    /**
     * Fetch active Workspace + joined Plan for the authenticated user.
     * Also lazy-processes any pending downgrade if renewalDate has passed.
     */
    private function getActiveWorkspacePlan(int $userId): ?array
    {
        $ws = Database::queryOne(
            'SELECT w.*, p.name AS planName, p.monthlyPrice, p.yearlyPrice,
                    p.storageGB, p.features,
                    np.name AS nextPlanName
             FROM `Workspace` w
             LEFT JOIN "Plan" p  ON p.id  = w.planId
             LEFT JOIN "Plan" np ON np.id = w.nextPlanId
             WHERE w.userId = :uid AND w.status = \'ACTIVE\'
             ORDER BY w.createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if (!$ws) return null;

        // Lazy downgrade: if renewalDate has passed and a downgrade is pending, apply it now
        if ($ws['nextPlanId'] && $ws['renewalDate'] && strtotime($ws['renewalDate']) < time()) {
            $meta    = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $wsEmail = $meta['email'] ?? $ws['googleCustomerId'] ?? null;

            $nextPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $ws['nextPlanId']]);
            if ($nextPlan) {
                $newOrgUnit = $nextPlan['googleOrgUnit'] ?? '';
                if ($newOrgUnit) GoogleWorkspaceService::moveUserToOrgUnit($wsEmail, $newOrgUnit);

                $billingDays = ($ws['billingPeriod'] === 'monthly') ? 30 : 365;
                $newRenewal  = date('Y-m-d H:i:s', strtotime($ws['renewalDate']) + $billingDays * 86400);

                $newBase = ($ws['billingPeriod'] === 'monthly')
                    ? (float)($nextPlan['monthlyPrice'] ?? 0)
                    : (float)($nextPlan['yearlyPrice'] ?? 0) * 12;

                Database::execute(
                    'UPDATE `Workspace` SET planId = :pid, nextPlanId = NULL, renewalDate = :rd,
                     baseAmountPaid = :base, updatedAt = NOW() WHERE id = :id',
                    [':pid' => $ws['nextPlanId'], ':rd' => $newRenewal,
                     ':base' => round($newBase, 2), ':id' => $ws['id']]
                );
                Database::execute(
                    'UPDATE "Subscription" SET plan_name = :pn, planId = :pid, end_date = :ed,
                     updated_at = NOW() WHERE user_id = :uid',
                    [':pn' => $nextPlan['name'], ':pid' => $nextPlan['id'],
                     ':ed' => $newRenewal, ':uid' => $userId]
                );
                AuditService::log('PLAN_DOWNGRADE_ACTIVATED', $userId, '', ['fromPlanId' => $ws['planId'], 'toPlanId' => $ws['nextPlanId']]);
                // Re-fetch updated workspace
                return $this->getActiveWorkspacePlan($userId);
            }
        }
        return $ws;
    }

    /** Resolve promo discount % from PromoCode table. Returns 0–100. */
    private function resolvePromoDiscount(string $code, int $planId = 0): float
    {
        if (!$code) return 0.0;
        $row = Database::queryOne(
            'SELECT discountPercent, applicablePlans FROM `PromoCode`
             WHERE code = :c AND status = \'ACTIVE\'
             AND (expiresAt IS NULL OR expiresAt > NOW())
             AND (usesLimit IS NULL OR usesCount < usesLimit)
             LIMIT 1',
            [':c' => strtoupper($code)]
        );
        if (!$row) return 0.0;
        // Check plan applicability
        if ($row['applicablePlans'] !== null) {
            $applicable = json_decode($row['applicablePlans'], true) ?: [];
            if ($planId && !in_array($planId, $applicable, false)) return 0.0;
        }
        return (float)($row['discountPercent'] ?? 0);
    }

    // ── Plan endpoints ─────────────────────────────────────────────────────────

    public function getCurrentPlan(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $ws = $this->getActiveWorkspacePlan($userId);
        if (!$ws || !$ws['planId']) {
            Response::json(['hasPlan' => false]);
            return;
        }

        $start = $ws['createdAt'] ?? null;
        $renewal = $ws['renewalDate'] ?? null;
        $daysRemaining = $renewal ? max(0, (int) ceil((strtotime($renewal) - time()) / 86400)) : null;

        Response::json([
            'hasPlan'         => true,
            'planId'          => (int) $ws['planId'],
            'planName'        => $ws['planName'],
            'billingPeriod'   => $ws['billingPeriod'] ?? 'yearly',
            'startDate'       => $start,
            'renewalDate'     => $renewal,
            'daysRemaining'   => $daysRemaining,
            'baseAmountPaid'  => $ws['baseAmountPaid'] ? (float)$ws['baseAmountPaid'] : null,
            'monthlyPrice'    => (float)($ws['monthlyPrice'] ?? 0),
            'yearlyPrice'     => (float)($ws['yearlyPrice'] ?? 0),
            'storageGB'       => (int)($ws['storageGB'] ?? 0),
            'nextPlanId'      => $ws['nextPlanId'] ? (int)$ws['nextPlanId'] : null,
            'nextPlanName'    => $ws['nextPlanName'] ?? null,
        ]);
    }

    public function getUpgradePreview(Request $req): void
    {
        $userId       = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $targetPlanId  = (int)($req->query['planId'] ?? 0);
        $billingPeriod = in_array($req->query['billingPeriod'] ?? 'yearly', ['monthly', 'yearly'])
            ? $req->query['billingPeriod']
            : 'yearly';
        $promoCode     = strtoupper(trim($req->query['promoCode'] ?? ''));

        if (!$targetPlanId) Response::error('planId required', 400);

        $ws = $this->getActiveWorkspacePlan($userId);
        if (!$ws || !$ws['planId']) Response::error('No active plan found', 400);

        $targetPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id AND isActive = 1', [':id' => $targetPlanId]);
        if (!$targetPlan) Response::error('Plan not found', 404);

        $billingDays   = ($billingPeriod === 'monthly') ? 30 : 365;
        $renewalTs     = $ws['renewalDate'] ? strtotime($ws['renewalDate']) : (time() + $billingDays * 86400);
        $daysRemaining = max(0, (int)ceil(($renewalTs - time()) / 86400));

        // Locked referral discount from workspace (grandfathered)
        $lockedDiscountPct = (float)($ws['discount_percent'] ?? 0);
        $promoDiscountPct  = $this->resolvePromoDiscount($promoCode, $targetPlanId);
        $effectiveDiscount = max($lockedDiscountPct, $promoDiscountPct);

        // Current plan remaining value (back out from stored base amount)
        $currentBase = (float)($ws['baseAmountPaid'] ?? 0);
        if ($currentBase <= 0) {
            $currentPlanRow = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $ws['planId']]);
            if ($currentPlanRow) {
                $currentBase = ($ws['billingPeriod'] === 'monthly')
                    ? (float)($currentPlanRow['priceMonthlyINR'] ?? $currentPlanRow['monthlyPrice'] ?? ((float)($currentPlanRow['priceINR'] ?? $currentPlanRow['price'] ?? 0) / 12))
                    : (float)($currentPlanRow['priceYearlyINR'] ?? $currentPlanRow['priceINR'] ?? $currentPlanRow['price'] ?? 0);
            }
        }
        $currentBillingDays = ($ws['billingPeriod'] === 'monthly') ? 30 : 365;
        $currentDailyRate   = $currentBase > 0 ? $currentBase / $currentBillingDays : 0;
        $remainingValue     = round($currentDailyRate * $daysRemaining, 2);

        // New plan cost: if switching from monthly -> yearly, bill a full new yearly cycle minus remaining credit; otherwise prorate remaining days
        $newPlanFullBase = ($billingPeriod === 'monthly')
            ? (float)($targetPlan['priceMonthlyINR'] ?? $targetPlan['monthlyPrice'] ?? ((float)($targetPlan['priceINR'] ?? $targetPlan['price'] ?? 0) / 12))
            : (float)($targetPlan['priceYearlyINR'] ?? $targetPlan['priceINR'] ?? $targetPlan['price'] ?? ((float)($targetPlan['yearlyPrice'] ?? 0) * 12));

        $switchingMonthlyToYearly = (strtolower((string) ($ws['billingPeriod'] ?? 'yearly')) === 'monthly' && $billingPeriod === 'yearly');
        $newPlanRemainingFull = $switchingMonthlyToYearly
            ? round($newPlanFullBase, 2)
            : round(($newPlanFullBase / $billingDays) * $daysRemaining, 2);
        $discountAmt          = round($newPlanRemainingFull * ($effectiveDiscount / 100), 2);
        $newPlanRemaining     = max(0.0, round($newPlanRemainingFull - $discountAmt, 2));

        $upgradeBase  = max(0.0, round($newPlanRemaining - $remainingValue, 2));
        $upgradeGST   = round($upgradeBase * 0.18, 2);
        $upgradeTotal = max(1.0, round($upgradeBase * 1.18, 2));

        $userRow = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id', [':id' => $userId]);
        $walletBalance = (float)($userRow['walletBalance'] ?? 0);
        $maxWalletDeduction = min($walletBalance, $upgradeTotal);
        $totalAfterWallet   = max(0.0, round($upgradeTotal - $maxWalletDeduction, 2));

        Response::json([
            'daysRemaining'       => $daysRemaining,
            'currentPlanName'     => $ws['planName'],
            'targetPlanName'      => $targetPlan['name'],
            'billingPeriod'       => $billingPeriod,
            'lockedDiscountPct'   => $lockedDiscountPct,
            'discountPct'         => $effectiveDiscount,
            'discountAmt'         => $discountAmt,
            'promoValid'          => ($promoDiscountPct > 0),
            'newPlanRemaining'    => $newPlanRemaining,
            'remainingValue'      => $remainingValue,
            'upgradeBase'         => $upgradeBase,
            'upgradeGST'          => $upgradeGST,
            'upgradeTotal'        => $upgradeTotal,
            'walletBalance'       => $walletBalance,
            'maxWalletDeduction'  => $maxWalletDeduction,
            'totalAfterWallet'    => $totalAfterWallet,
        ]);
    }

    public function initiateUpgrade(Request $req): void
    {
        $userId        = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $targetPlanId  = (int)($req->body['planId'] ?? 0);
        $billingPeriod = in_array($req->body['billingPeriod'] ?? 'yearly', ['monthly', 'yearly'])
            ? $req->body['billingPeriod'] : 'yearly';

        if (!$targetPlanId) Response::error('planId required', 400);

        $ws = $this->getActiveWorkspacePlan($userId);
        if (!$ws) Response::error('No active workspace', 400);

        $targetPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id AND isActive = 1', [':id' => $targetPlanId]);
        if (!$targetPlan) Response::error('Plan not found', 404);

        // Build preview data using locked discount or applied promo
        $promoCode     = strtoupper(trim($req->body['promoCode'] ?? ''));
        $billingDays   = ($billingPeriod === 'monthly') ? 30 : 365;
        $renewalTs     = $ws['renewalDate'] ? strtotime($ws['renewalDate']) : (time() + $billingDays * 86400);
        $daysRemaining = max(0, (int)ceil(($renewalTs - time()) / 86400));
        $lockedDisc    = (float)($ws['discount_percent'] ?? 0);
        $promoDisc     = $this->resolvePromoDiscount($promoCode, $targetPlanId);
        $effectiveDisc = max($lockedDisc, $promoDisc);

        $currentBase = (float)($ws['baseAmountPaid'] ?? 0);
        if ($currentBase <= 0) {
            $currentPlanRow = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $ws['planId']]);
            if ($currentPlanRow) {
                $currentBase = ($ws['billingPeriod'] === 'monthly')
                    ? (float)($currentPlanRow['priceMonthlyINR'] ?? $currentPlanRow['monthlyPrice'] ?? ((float)($currentPlanRow['priceINR'] ?? $currentPlanRow['price'] ?? 0) / 12))
                    : (float)($currentPlanRow['priceYearlyINR'] ?? $currentPlanRow['priceINR'] ?? $currentPlanRow['price'] ?? 0);
            }
        }
        $currentBillingD   = ($ws['billingPeriod'] === 'monthly') ? 30 : 365;
        $remainingValue    = $currentBase > 0 ? round(($currentBase / $currentBillingD) * $daysRemaining, 2) : 0;

        $newPlanFull       = ($billingPeriod === 'monthly')
            ? (float)($targetPlan['priceMonthlyINR'] ?? $targetPlan['monthlyPrice'] ?? ((float)($targetPlan['priceINR'] ?? $targetPlan['price'] ?? 0) / 12))
            : (float)($targetPlan['priceYearlyINR'] ?? $targetPlan['priceINR'] ?? $targetPlan['price'] ?? ((float)($targetPlan['yearlyPrice'] ?? 0) * 12));
        $newPlanDiscounted = round($newPlanFull * (1 - $effectiveDisc / 100), 2);
        $switchingMonthlyToYearly = (strtolower((string) ($ws['billingPeriod'] ?? 'yearly')) === 'monthly' && $billingPeriod === 'yearly');
        $newPlanRemaining  = $switchingMonthlyToYearly
            ? $newPlanDiscounted
            : round(($newPlanDiscounted / $billingDays) * $daysRemaining, 2);

        $upgradeBase  = max(0.0, round($newPlanRemaining - $remainingValue, 2));
        $upgradeGST   = round($upgradeBase * 0.18, 2);
        $upgradeTotal = max(1.0, round($upgradeBase * 1.18, 2));

        $useWallet = !empty($req->body['useWallet']);
        $userRow = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id', [':id' => $userId]);
        $walletBalance = (float)($userRow['walletBalance'] ?? 0);

        $walletDeduction = 0.0;
        if ($useWallet && $walletBalance > 0) {
            $requestedWallet = isset($req->body['walletAmount']) ? (float)$req->body['walletAmount'] : null;
            if ($requestedWallet !== null && $requestedWallet > 0) {
                $walletDeduction = round(min($requestedWallet, min($walletBalance, $upgradeTotal)), 2);
            } else {
                $walletDeduction = min($walletBalance, $upgradeTotal);
            }
        }
        $amountToPay = round($upgradeTotal - $walletDeduction, 2);

        $now = date('Y-m-d H:i:s');
        $newRenewal = $switchingMonthlyToYearly
            ? date('Y-m-d H:i:s', strtotime('+1 year'))
            : ($ws['renewalDate'] ?? date('Y-m-d H:i:s', strtotime('+1 year')));

        // 100% Paid with wallet credits!
        if ($useWallet && $amountToPay <= 0 && $walletDeduction > 0) {
            Database::beginTransaction();
            try {
                // Ensure sufficient wallet balance atomically with row lock
                $u = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id FOR UPDATE', [':id' => $userId]);
                $currentBal = (float)($u['walletBalance'] ?? 0);
                if ($currentBal < $walletDeduction) {
                    Database::rollback();
                    Response::error('Insufficient wallet balance to complete this purchase', 400);
                }

                $baseAmt = round($upgradeTotal / 1.18, 2);
                $gstAmt  = round($upgradeTotal - $baseAmt, 2);
                $orderId = Database::insert(
                    'INSERT INTO `Order` (userId, planId, amount, baseAmount, gstAmount, currency, status, paymentId,
                     orderType, billingPeriod, fromPlanId, gatewayTxId, promoCode, createdAt, updatedAt)
                     VALUES (:uid, :pid, :amt, :base, :gst, \'INR\', \'COMPLETED\', \'WALLET\',
                     \'UPGRADE\', :bp, :fpid, \'WALLET_PAYMENT\', :promo, :now1, :now2)',
                    [':uid' => $userId, ':pid' => $targetPlanId, ':amt' => $upgradeTotal,
                     ':base' => $baseAmt, ':gst' => $gstAmt, ':bp' => $billingPeriod,
                     ':fpid' => $ws['planId'], ':promo' => $promoCode ?: null, ':now1' => $now, ':now2' => $now]
                );

                Database::insert(
                    "INSERT INTO `WalletTransaction`
                     (userId, amount, type, source, description, orderId, createdAt)
                     VALUES (:uid, :amt, 'DEBIT', 'SPEND', :desc, :oid, :now)",
                    [':uid' => $userId, ':amt' => $walletDeduction,
                     ':desc' => "Wallet used for upgrade to {$targetPlan['name']}",
                     ':oid' => $orderId, ':now' => $now]
                );
                $affected = Database::execute(
                    'UPDATE `User` SET walletBalance = walletBalance - :amt, updatedAt = :now WHERE id = :id AND walletBalance >= :amt',
                    [':amt' => $walletDeduction, ':now' => $now, ':id' => $userId]
                );
                if ($affected === 0) {
                    Database::rollback();
                    Response::error('Insufficient wallet balance to complete this purchase', 400);
                }

                if (!empty($promoCode)) {
                    Database::execute(
                        'UPDATE `PromoCode` SET usesCount = usesCount + 1, updatedAt = NOW() WHERE code = :c',
                        [':c' => $promoCode]
                    );
                }

                $meta    = @json_decode($ws['metadata'] ?? '', true) ?: [];
                $wsEmail = $meta['email'] ?? $ws['googleCustomerId'] ?? null;
                $orgUnit = $targetPlan['googleOrgUnit'] ?? '';
                if ($orgUnit && $wsEmail) {
                    try {
                        GoogleWorkspaceService::moveUserToOrgUnit($wsEmail, $orgUnit);
                    } catch (Throwable $e) {
                        Logger::error("[Plans] moveUserToOrgUnit error: " . $e->getMessage());
                    }
                }

                Database::execute(
                    'UPDATE `Workspace` SET planId = :pid, billingPeriod = :bp,
                     renewalDate = :rd, baseAmountPaid = :base, nextPlanId = NULL, updatedAt = NOW() WHERE id = :wid',
                    [':pid' => $targetPlan['id'], ':bp' => $billingPeriod,
                     ':rd' => $newRenewal, ':base' => $newPlanDiscounted, ':wid' => $ws['id']]
                );

                Database::execute(
                    'UPDATE "Subscription" SET plan_name = :pn, planId = :pid, billingPeriod = :bp,
                     end_date = :ed, updated_at = NOW() WHERE user_id = :uid',
                    [':pn' => $targetPlan['name'], ':pid' => $targetPlan['id'],
                     ':bp' => $billingPeriod, ':ed' => $newRenewal, ':uid' => $userId]
                );

                Database::commit();

                AuditService::log('PLAN_UPGRADED_VIA_WALLET', $userId, $req->ip,
                    ['fromPlanId' => $ws['planId'], 'toPlanId' => $targetPlanId, 'walletDeduction' => $walletDeduction]);

                Response::json([
                    'success'            => true,
                    'paidWithWallet'     => true,
                    'walletDeduction'    => $walletDeduction,
                    'newPlanName'        => $targetPlan['name'],
                    'message'            => "Upgraded to {$targetPlan['name']} successfully using ₹" . number_format($walletDeduction, 2) . " wallet credits!"
                ]);
                return;
            } catch (Throwable $e) {
                Database::rollback();
                Logger::error("[initiateUpgrade] Wallet upgrade failed: " . $e->getMessage());
                Response::error("Failed to process wallet upgrade: " . $e->getMessage(), 500);
            }
        }

        // Partial payment via Zoho gateway
        $amountINR = max(1.0, $amountToPay);

        // Create Zoho payment session
        $referenceNumber = 'WMD-UPG-' . strtoupper(bin2hex(random_bytes(4)));
        $session = ZohoPaymentService::createSession(
            $amountINR,
            $referenceNumber,
            "Upgrade to {$targetPlan['name']}"
        );
        $zohoSessionId = $session['payments_session_id'] ?? ($session['id'] ?? '');

        $gatewayTxId = $walletDeduction > 0 ? ('WD:' . $walletDeduction . '|' . $zohoSessionId) : $zohoSessionId;

        // Create pending Order record
        $baseAmt = round($amountINR / 1.18, 2);
        $gstAmt  = round($amountINR - $baseAmt, 2);
        $orderId = Database::insert(
            'INSERT INTO `Order` (userId, planId, amount, baseAmount, gstAmount, currency, status,
             orderType, billingPeriod, fromPlanId, gatewayTxId, promoCode, createdAt, updatedAt)
             VALUES (:uid, :pid, :amt, :base, :gst, \'INR\', \'PENDING\',
             \'UPGRADE\', :bp, :fpid, :sid, :promo, NOW(), NOW())',
            [':uid' => $userId, ':pid' => $targetPlanId, ':amt' => $amountINR,
             ':base' => $baseAmt, ':gst' => $gstAmt, ':bp' => $billingPeriod,
             ':fpid' => $ws['planId'], ':sid' => $gatewayTxId, ':promo' => $promoCode ?: null]
        );

        $preview = [
            'upgradeBase'        => $upgradeBase,
            'upgradeGST'         => $upgradeGST,
            'upgradeTotal'       => $upgradeTotal,
            'walletDeduction'    => $walletDeduction,
            'amountToPay'        => $amountINR,
            'lockedDiscountPct'  => $lockedDisc,
            'remainingValue'     => $remainingValue,
            'newPlanRemaining'   => $newPlanRemaining
        ];

        AuditService::log('PLAN_UPGRADE_INITIATED', $userId, $req->ip,
            ['fromPlanId' => $ws['planId'], 'toPlanId' => $targetPlanId, 'amount' => $amountINR, 'walletDeduction' => $walletDeduction]);

        Response::json([
            'orderId'            => $orderId,
            'payments_session_id'=> $zohoSessionId,
            'account_id'         => ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'            => ZOHO_PAYMENTS_API_KEY,
            'referenceNumber'    => $referenceNumber,
            'amount'             => $amountINR,
            'walletDeduction'    => $walletDeduction,
            'breakdown'          => $preview,
        ]);
    }

    public function confirmUpgrade(Request $req): void
    {
        $userId    = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $orderId = (int)($req->body['orderId'] ?? 0);
        if (!$orderId) Response::error('orderId required', 400);

        // Check if already completed
        $checkOrder = Database::queryOne(
            'SELECT * FROM `Order` WHERE id = :id AND userId = :uid AND orderType = \'UPGRADE\'',
            [':id' => $orderId, ':uid' => $userId]
        );
        if (!$checkOrder) Response::error('Order not found', 404);
        if ($checkOrder['status'] === 'COMPLETED') {
            Response::json(['success' => true, 'alreadyCompleted' => true]);
            return;
        }

        // Parse gatewayTxId and wallet deduction
        $rawTx = $checkOrder['gatewayTxId'] ?? '';
        $walletDeduction = 0.0;
        $sessionId = $rawTx;
        if (str_starts_with($rawTx, 'WD:')) {
            $parts = explode('|', substr($rawTx, 3), 2);
            $walletDeduction = (float)($parts[0] ?? 0);
            $sessionId = $parts[1] ?? '';
        }

        if (!$sessionId) Response::error('No payment session found for this order', 400);
        $sessionStatus = ZohoPaymentService::getSessionStatus($sessionId);
        if ($sessionStatus !== 'paid') Response::error('Payment not completed (status: ' . $sessionStatus . ')', 402);

        $paymentId = $sessionId;

        $targetPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $checkOrder['planId']]);
        if (!$targetPlan) Response::error('Target plan not found', 404);

        $ws = $this->getActiveWorkspacePlan($userId);
        if (!$ws) Response::error('No active workspace', 400);

        Database::beginTransaction();
        try {
            // Lock order row and verify still PENDING
            $order = Database::queryOne(
                'SELECT * FROM `Order` WHERE id = :id AND userId = :uid FOR UPDATE',
                [':id' => $orderId, ':uid' => $userId]
            );
            if (!$order) {
                Database::rollback();
                Response::error('Order not found', 404);
            }
            if ($order['status'] === 'COMPLETED') {
                Database::rollback();
                Response::json(['success' => true, 'alreadyCompleted' => true]);
                return;
            }

            // Debit wallet if partial deduction was used
            if ($walletDeduction > 0) {
                $u = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id FOR UPDATE', [':id' => $userId]);
                $currentBal = (float)($u['walletBalance'] ?? 0);
                $actualDed = min($walletDeduction, $currentBal);
                if ($actualDed > 0) {
                    $affected = Database::execute(
                        'UPDATE `User` SET walletBalance = walletBalance - :amt, updatedAt = NOW() WHERE id = :id AND walletBalance >= :amt',
                        [':amt' => $actualDed, ':id' => $userId]
                    );
                    if ($affected > 0) {
                        Database::insert(
                            "INSERT INTO `WalletTransaction`
                             (userId, amount, type, source, description, orderId, createdAt)
                             VALUES (:uid, :amt, 'DEBIT', 'SPEND', :desc, :oid, NOW())",
                            [':uid' => $userId, ':amt' => $actualDed,
                             ':desc' => "Wallet used for upgrade to {$targetPlan['name']}",
                             ':oid' => $orderId]
                        );
                    }
                }
            }

            // Mark order complete
            Database::execute(
                'UPDATE `Order` SET status = \'COMPLETED\', paymentId = :pid, updatedAt = NOW() WHERE id = :id',
                [':pid' => $paymentId, ':id' => $orderId]
            );

            // Increment promo code usage counter if one was used
            if (!empty($order['promoCode'])) {
                Database::execute(
                    'UPDATE `PromoCode` SET usesCount = usesCount + 1, updatedAt = NOW() WHERE code = :c',
                    [':c' => $order['promoCode']]
                );
            }

            // Move Google Workspace user to new OU
            $meta    = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $wsEmail = $meta['email'] ?? $ws['googleCustomerId'] ?? null;
            $orgUnit = $targetPlan['googleOrgUnit'] ?? '';
            if ($orgUnit) {
                GoogleWorkspaceService::moveUserToOrgUnit($wsEmail, $orgUnit);
            } else {
                Logger::error("[Plans] confirmUpgrade: Plan {$targetPlan['id']} has no googleOrgUnit set — OU not changed");
            }

            // Update Workspace — keep renewalDate unchanged for same-cycle pro-rata, or set +1 year when upgrading monthly -> yearly
            $billingPeriod   = $order['billingPeriod'] ?? 'yearly';
            $switchingMonthlyToYearly = (strtolower((string) ($ws['billingPeriod'] ?? 'yearly')) === 'monthly' && strtolower((string) $billingPeriod) === 'yearly');
            $newRenewal      = $switchingMonthlyToYearly
                ? date('Y-m-d H:i:s', strtotime('+1 year'))
                : ($ws['renewalDate'] ?? date('Y-m-d H:i:s', strtotime('+1 year')));
            $lockedDisc      = (float)($ws['discount_percent'] ?? 0);
            $newPeriodBase   = ($billingPeriod === 'monthly')
                ? (float)($targetPlan['priceMonthlyINR'] ?? $targetPlan['monthlyPrice'] ?? ((float)($targetPlan['priceINR'] ?? $targetPlan['price'] ?? 0) / 12))
                : (float)($targetPlan['priceYearlyINR'] ?? $targetPlan['priceINR'] ?? $targetPlan['price'] ?? ((float)($targetPlan['yearlyPrice'] ?? 0) * 12));
            $discountedBase  = round($newPeriodBase * (1 - $lockedDisc / 100), 2);

            Database::execute(
                'UPDATE `Workspace` SET planId = :pid, billingPeriod = :bp,
                 renewalDate = :rd, baseAmountPaid = :base, nextPlanId = NULL, updatedAt = NOW() WHERE id = :wid',
                [':pid' => $targetPlan['id'], ':bp' => $billingPeriod,
                 ':rd' => $newRenewal, ':base' => $discountedBase, ':wid' => $ws['id']]
            );

            // Update Subscription
            Database::execute(
                'UPDATE "Subscription" SET plan_name = :pn, planId = :pid, billingPeriod = :bp,
                 end_date = :ed, updated_at = NOW() WHERE user_id = :uid',
                [':pn' => $targetPlan['name'], ':pid' => $targetPlan['id'],
                 ':bp' => $billingPeriod, ':ed' => $newRenewal, ':uid' => $userId]
            );

            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Logger::error("[confirmUpgrade] failed: " . $e->getMessage());
            Response::error("Failed to confirm upgrade: " . $e->getMessage(), 500);
        }

        AuditService::log('PLAN_UPGRADED', $userId, $req->ip,
            ['fromPlanId' => $order['fromPlanId'], 'toPlanId' => $targetPlan['id'],
             'amount' => $order['amount'], 'paymentId' => $paymentId]);

        Response::json([
            'success'     => true,
            'newPlanName' => $targetPlan['name'],
            'renewalDate' => $newRenewal,
        ]);
    }

    public function scheduleDowngrade(Request $req): void
    {
        $userId       = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $targetPlanId = (int)($req->body['planId'] ?? 0);
        if (!$targetPlanId) Response::error('planId required', 400);

        $ws = $this->getActiveWorkspacePlan($userId);
        if (!$ws || !$ws['planId']) Response::error('No active plan found', 400);

        $targetPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id AND isActive = 1', [':id' => $targetPlanId]);
        if (!$targetPlan) Response::error('Plan not found', 404);

        // Verify it is actually a downgrade
        $currentMonthly = (float)($ws['monthlyPrice'] ?? 0);
        $targetMonthly  = (float)($targetPlan['monthlyPrice'] ?? 0);
        if ($targetMonthly >= $currentMonthly) {
            Response::error('Use upgrade flow for same or higher plans', 400);
        }

        Database::execute(
            'UPDATE `Workspace` SET nextPlanId = :nid, updatedAt = NOW() WHERE userId = :uid AND status = \'ACTIVE\'',
            [':nid' => $targetPlanId, ':uid' => $userId]
        );

        AuditService::log('PLAN_DOWNGRADE_SCHEDULED', $userId, $req->ip,
            ['fromPlanId' => $ws['planId'], 'toPlanId' => $targetPlanId]);

        Response::json([
            'success'       => true,
            'nextPlanName'  => $targetPlan['name'],
            'effectiveDate' => $ws['renewalDate'],
        ]);
    }

    public function cancelDowngrade(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        Database::execute(
            'UPDATE `Workspace` SET nextPlanId = NULL, updatedAt = NOW() WHERE userId = :uid AND status = \'ACTIVE\'',
            [':uid' => $userId]
        );

        AuditService::log('PLAN_DOWNGRADE_CANCELLED', $userId, $req->ip, []);
        Response::json(['success' => true]);
    }

    // ── Auto-Renewal: status ──────────────────────────────────────────────────

    public function getAutoRenewalStatus(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $ws = Database::queryOne(
            'SELECT autoRenew, mandateId FROM `Workspace` WHERE userId = :uid AND status = \'ACTIVE\'',
            [':uid' => $userId]
        );
        if (!$ws) Response::error('No active workspace', 404);

        $autoRenew = (bool)($ws['autoRenew'] ?? false);
        $mandateRaw = $ws['mandateId'] ?? '';

        // Distinguish between pending session and confirmed mandate
        $mandateStatus = 'none';
        if ($mandateRaw) {
            $mandateStatus = str_starts_with($mandateRaw, 'SESSION:') ? 'pending' : 'active';
        }

        Response::json([
            'autoRenew'     => $autoRenew,
            'mandateStatus' => $mandateStatus,
        ]);
    }

    // ── Auto-Renewal: enable (creates mandate session) ────────────────────────

    public function enableAutoRenewal(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $ws = Database::queryOne(
            'SELECT w.id, w.mandateId, p.price, p.monthlyPrice, w.billingPeriod
               FROM `Workspace` w JOIN "Plan" p ON p.id = w.planId
              WHERE w.userId = :uid AND w.status = \'ACTIVE\'',
            [':uid' => $userId]
        );
        if (!$ws) Response::error('No active workspace', 404);

        $billingPeriod = strtolower($ws['billingPeriod'] ?? 'yearly');
        $planAmt = ($billingPeriod === 'monthly')
            ? (float)($ws['monthlyPrice'] ?? round((float)$ws['price'] / 12, 2))
            : (float)($ws['price'] ?? 0);
        $maxAmount  = round($planAmt * 1.5, 2);
        $mandateRef = 'WMD-MND-' . strtoupper(bin2hex(random_bytes(4)));

        try {
            $session = ZohoMandateService::createMandateSession($maxAmount, $mandateRef, 'WebMyDrive Auto-Renewal');
        } catch (Throwable $e) {
            Response::error('Could not create mandate session: ' . $e->getMessage(), 502);
        }

        $sessionId = $session['id'] ?? ($session['mandate_session_id'] ?? '');
        if (!$sessionId) Response::error('Mandate session creation returned no ID', 502);

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `Workspace` SET autoRenew=1, mandateId=:mid, updatedAt=:now WHERE id=:id',
            [':mid' => 'SESSION:' . $sessionId, ':now' => $now, ':id' => (int)$ws['id']]
        );

        AuditService::log('AUTO_RENEWAL_ENABLED', $userId, $req->ip, ['sessionId' => $sessionId]);

        Response::json([
            'success'           => true,
            'mandate_session_id'=> $sessionId,
            'account_id'        => ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'           => ZOHO_PAYMENTS_API_KEY,
            'max_amount'        => $maxAmount,
        ]);
    }

    // ── Auto-Renewal: confirm mandate after widget authorization ──────────────

    public function confirmMandate(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $ws = Database::queryOne(
            'SELECT id, mandateId FROM `Workspace` WHERE userId = :uid AND status = \'ACTIVE\'',
            [':uid' => $userId]
        );
        if (!$ws) Response::error('No active workspace', 404);

        $mandateRaw = $ws['mandateId'] ?? '';
        if (!str_starts_with($mandateRaw, 'SESSION:')) {
            Response::json(['success' => true, 'mandateStatus' => 'active']);
            return;
        }

        $sessionId = substr($mandateRaw, strlen('SESSION:'));
        $mandateId = ZohoMandateService::getMandateIdFromSession($sessionId);

        if (!$mandateId) {
            Response::json(['success' => false, 'mandateStatus' => 'pending', 'message' => 'Mandate not yet authorized']);
            return;
        }

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `Workspace` SET mandateId=:mid, updatedAt=:now WHERE id=:id',
            [':mid' => $mandateId, ':now' => $now, ':id' => (int)$ws['id']]
        );

        AuditService::log('MANDATE_CONFIRMED', $userId, $req->ip, ['mandateId' => $mandateId]);
        Response::json(['success' => true, 'mandateStatus' => 'active']);
    }

    // ── Auto-Renewal: disable ─────────────────────────────────────────────────

    public function disableAutoRenewal(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $ws = Database::queryOne(
            'SELECT id, mandateId FROM `Workspace` WHERE userId = :uid AND status = \'ACTIVE\'',
            [':uid' => $userId]
        );
        if (!$ws) Response::error('No active workspace', 404);

        $mandateRaw = $ws['mandateId'] ?? '';
        // Only cancel if it's a confirmed mandate (not a pending session)
        if ($mandateRaw && !str_starts_with($mandateRaw, 'SESSION:')) {
            ZohoMandateService::cancelMandate($mandateRaw);
        }

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `Workspace` SET autoRenew=0, mandateId=NULL, graceExpiry=NULL, updatedAt=:now WHERE id=:id',
            [':now' => $now, ':id' => (int)$ws['id']]
        );

        AuditService::log('AUTO_RENEWAL_DISABLED', $userId, $req->ip, []);
        Response::json(['success' => true]);
    }

    // ── Wallet: preview voucher ───────────────────────────────────────────────

    public function previewVoucher(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $code = strtoupper(trim((string)($req->query['code'] ?? $req->body['code'] ?? '')));
        if (!$code) Response::error('Voucher code required', 400);

        $now = date('Y-m-d H:i:s');
        $voucher = Database::queryOne(
            "SELECT id, code, value, status, expires_at, description, used_at, used_by FROM `Voucher` WHERE code = :code",
            [':code' => $code]
        );

        if (!$voucher) {
            Response::error('Invalid voucher code. Please check the code and try again.', 404);
        }

        if ($voucher['status'] === 'USED' || !empty($voucher['used_by'])) {
            Response::error('This voucher has already been redeemed', 409);
        }

        if ($voucher['status'] === 'INACTIVE') {
            Response::error('This voucher has been deactivated', 400);
        }

        if (!empty($voucher['expires_at']) && strtotime($voucher['expires_at']) < strtotime($now)) {
            Response::error('This voucher has expired', 410);
        }

        if ($voucher['status'] !== 'ACTIVE') {
            Response::error('This voucher is not active', 400);
        }

        Response::json([
            'valid' => true,
            'code' => $voucher['code'],
            'value' => (float)$voucher['value'],
            'expires_at' => $voucher['expires_at'],
            'description' => $voucher['description'],
            'status' => 'ACTIVE',
        ]);
    }

    // ── Wallet: redeem voucher ────────────────────────────────────────────────

    public function redeemVoucher(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $code = strtoupper(trim((string)($req->body['code'] ?? '')));
        if (!$code) Response::error('Voucher code required', 400);

        $now = date('Y-m-d H:i:s');
        $creditExpiry = date('Y-m-d H:i:s', strtotime('+24 months'));

        Database::beginTransaction();
        try {
            // Lock voucher row to prevent simultaneous redemption race conditions
            $voucher = Database::queryOne(
                "SELECT * FROM `Voucher` WHERE code = :code FOR UPDATE",
                [':code' => $code]
            );

            if (!$voucher) {
                Database::rollback();
                Response::error('Invalid voucher code', 404);
            }

            if ($voucher['status'] === 'USED' || !empty($voucher['used_by'])) {
                Database::rollback();
                Response::error('This voucher has already been redeemed', 409);
            }

            if ($voucher['status'] === 'INACTIVE') {
                Database::rollback();
                Response::error('This voucher has been deactivated', 400);
            }

            if (!empty($voucher['expires_at']) && strtotime($voucher['expires_at']) < strtotime($now)) {
                Database::rollback();
                Response::error('This voucher has expired', 410);
            }

            if ($voucher['status'] !== 'ACTIVE') {
                Database::rollback();
                Response::error('This voucher is not active', 400);
            }

            $value = (float) $voucher['value'];
            if ($value <= 0) {
                Database::rollback();
                Response::error('Voucher has invalid value', 400);
            }

            // Atomic conditional update ensuring single-use execution
            $affected = Database::execute(
                "UPDATE `Voucher` SET status='USED', used_by=:uid, used_at=:now WHERE id=:id AND status='ACTIVE' AND used_by IS NULL",
                [':uid' => $userId, ':now' => $now, ':id' => $voucher['id']]
            );

            if ($affected === 0) {
                Database::rollback();
                Response::error('This voucher has already been redeemed', 409);
            }

            Database::insert(
                "INSERT INTO `WalletTransaction`
                 (userId, amount, type, source, description, orderId, expires_at, createdAt)
                 VALUES (:uid, :amt, 'CREDIT', 'VOUCHER', :desc, NULL, :exp, :now)",
                [':uid' => $userId, ':amt' => $value,
                 ':desc' => "Voucher redeemed: {$code}",
                 ':exp' => $creditExpiry, ':now' => $now]
            );

            Database::execute(
                'UPDATE `User` SET walletBalance = walletBalance + :amt, updatedAt = :now WHERE id = :id',
                [':amt' => $value, ':now' => $now, ':id' => $userId]
            );

            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Logger::error('[redeemVoucher] failed: ' . $e->getMessage());
            Response::error('Could not redeem voucher. Please try again.', 500);
        }

        AuditService::log('VOUCHER_REDEEMED', $userId, $req->ip ?? '', [
            'code' => $code, 'value' => $value, 'expiresAt' => $creditExpiry
        ]);

        $user = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id', [':id' => $userId]);
        Response::json([
            'success'        => true,
            'credited'       => $value,
            'walletBalance'  => (float) $user['walletBalance'],
            'expiresAt'      => $creditExpiry,
        ]);
    }

    // ── Wallet: transaction history ───────────────────────────────────────────

    public function getWalletTransactions(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $limit = min(200, max(1, (int)($req->query['limit'] ?? 100)));
        $type = strtoupper(trim((string)($req->query['type'] ?? '')));

        $where = 'WHERE userId = :uid';
        $params = [':uid' => $userId];
        if (in_array($type, ['CREDIT', 'DEBIT'], true)) {
            $where .= ' AND type = :type';
            $params[':type'] = $type;
        }

        $txs = Database::query(
            "SELECT id, amount, type, source, description, orderId, expires_at, createdAt
             FROM `WalletTransaction`
             $where
             ORDER BY createdAt DESC, id DESC LIMIT $limit",
            $params
        );

        $user = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id', [':id' => $userId]);

        Response::json([
            'walletBalance' => (float) ($user['walletBalance'] ?? 0),
            'transactions'  => $txs,
        ]);
    }

    public function updateReferralCode(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        if (!$userId) Response::error('Unauthorized', 401);

        $body = $req->body;
        $newCode = strtoupper(trim((string)($body['code'] ?? '')));

        if (!$newCode || !preg_match('/^[A-Z0-9]{8}$/', $newCode)) {
            Response::error('User referral code must be exactly 8 alphanumeric characters.', 422);
        }

        $user = Database::queryOne(
            'SELECT id, referralCode, referralCodeChanges FROM `User` WHERE id = :id',
            [':id' => $userId]
        );
        if (!$user) Response::error('User not found', 404);

        $changesUsed = (int)($user['referralCodeChanges'] ?? 0);
        $maxChanges  = 2;

        if ($changesUsed >= $maxChanges) {
            Response::error('You have reached the maximum number of referral code changes (2).', 422);
        }

        // Check uniqueness across User and Distributor tables
        $existingUser = Database::queryOne(
            'SELECT id FROM `User` WHERE referralCode = :code AND id != :uid',
            [':code' => $newCode, ':uid' => $userId]
        );
        if ($existingUser) Response::error('This code is already taken. Please choose a different one.', 409);

        $existingDist = Database::queryOne(
            'SELECT id FROM `Distributor` WHERE referralCode = :code',
            [':code' => $newCode]
        );
        if ($existingDist) Response::error('This code is already taken. Please choose a different one.', 409);

        Database::execute(
            'UPDATE `User` SET referralCode = :code, referralCodeChanges = referralCodeChanges + 1, updatedAt = NOW() WHERE id = :id',
            [':code' => $newCode, ':id' => $userId]
        );

        // Update the ReferralLink record so the new code takes effect immediately
        Database::execute(
            'UPDATE `ReferralLink` SET code = :code, updatedAt = NOW() WHERE referrerId = :uid AND role = \'USER\'',
            [':code' => $newCode, ':uid' => $userId]
        );

        AuditService::log('REFERRAL_CODE_CHANGED', $userId, $req->ip ?? '', [
            'oldCode' => $user['referralCode'],
            'newCode' => $newCode,
        ]);

        Response::json([
            'success'          => true,
            'newCode'          => $newCode,
            'changesUsed'      => $changesUsed + 1,
            'changesRemaining' => $maxChanges - ($changesUsed + 1),
        ]);
    }

    private static function parseUserAgent(string $ua): string
    {
        if (!$ua) return 'Unknown Device';

        if (str_contains($ua, 'iPhone') || str_contains($ua, 'iPad')) $os = 'iOS';
        elseif (str_contains($ua, 'Android')) $os = 'Android';
        elseif (str_contains($ua, 'Windows')) $os = 'Windows';
        elseif (str_contains($ua, 'Macintosh') || str_contains($ua, 'Mac OS')) $os = 'macOS';
        elseif (str_contains($ua, 'Linux')) $os = 'Linux';
        else $os = 'Unknown OS';

        if (str_contains($ua, 'Edg/') || str_contains($ua, 'EdgA/')) $browser = 'Edge';
        elseif (str_contains($ua, 'OPR/') || str_contains($ua, 'Opera')) $browser = 'Opera';
        elseif (str_contains($ua, 'Chrome/') && !str_contains($ua, 'Chromium')) $browser = 'Chrome';
        elseif (str_contains($ua, 'Firefox/')) $browser = 'Firefox';
        elseif (str_contains($ua, 'Safari/') && !str_contains($ua, 'Chrome')) $browser = 'Safari';
        else $browser = 'Browser';

        return "$browser / $os";
    }

    public function updateProfile(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        $webMyDriveId = strtolower(trim((string) ($req->body['webMyDriveId'] ?? '')));
        $password = (string) ($req->body['password'] ?? '');

        if (!$userId)
            Response::error('Unauthorized', 401);
        if (!$webMyDriveId)
            Response::json(['success' => true]);

        // Check for conflict
        $conflict = Database::queryOne(
            'SELECT id FROM `User` WHERE id != :uid AND (email = :e1 OR displayEmail = :e2)',
            [':uid' => $userId, ':e1' => $webMyDriveId, ':e2' => $webMyDriveId]
        );
        if ($conflict)
            Response::error('That ID is no longer available', 400);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user)
            Response::error('User not found', 404);
        $now = date('Y-m-d H:i:s');

        $updateDisplay = null;
        if ($user && !str_contains($user['email'], '@' . APP_DOMAIN)) {
            $updateDisplay = $user['email'];
        }

        $setClauses = ['email = :e', 'updatedAt = :now'];
        $params = [':e' => $webMyDriveId, ':now' => $now, ':id' => $userId];

        if ($updateDisplay !== null) {
            $setClauses[] = 'displayEmail = :de';
            $params[':de'] = $updateDisplay;
        }

        if ($password) {
            $setClauses[] = 'passwordHash = :hash';
            $setClauses[] = 'passwordResetRequired = 0';
            $setClauses[] = 'first_login = 0';
            $params[':hash'] = password_hash($password, PASSWORD_BCRYPT);
        }

        $sql = 'UPDATE `User` SET ' . implode(', ', $setClauses) . ' WHERE id = :id';
        Database::execute($sql, $params);

        // Provision or sync Google Workspace only when activating with a password on a paid account
        $googleSynced = false;
        if ($password !== '' && GoogleWorkspaceService::isProvisioned($webMyDriveId)) {
            $hasPaidOrder = (bool) Database::queryOne(
                'SELECT id FROM `Order` WHERE userId = :uid AND status IN (\'COMPLETED\', \'PAID\') LIMIT 1',
                [':uid' => $userId]
            );
            $hasActiveWs = (bool) Database::queryOne(
                'SELECT id FROM `Workspace` WHERE userId = :uid AND status = \'ACTIVE\' LIMIT 1',
                [':uid' => $userId]
            );
            $hasActiveSub = (bool) Database::queryOne(
                'SELECT id FROM `Subscription` WHERE user_id = :uid AND status = \'active\' LIMIT 1',
                [':uid' => $userId]
            );

            if ($hasPaidOrder || $hasActiveWs || $hasActiveSub) {
                try {
                    if (GoogleWorkspaceService::userExists($webMyDriveId)) {
                        $googleSynced = GoogleWorkspaceService::updatePassword($webMyDriveId, $password);
                    } else {
                        $wsPlan = Database::queryOne(
                            'SELECT p.googleOrgUnit FROM `Workspace` w LEFT JOIN `Plan` p ON p.id = w.planId WHERE w.userId = :uid ORDER BY w.id DESC LIMIT 1',
                            [':uid' => $userId]
                        );
                        $parts = explode(' ', trim((string) ($user['name'] ?? '')), 2);
                        $firstName = $parts[0] ?: explode('@', $webMyDriveId)[0];
                        $lastName  = $parts[1] ?? '.';
                        $orgUnit   = $wsPlan['googleOrgUnit'] ?? '/';
                        GoogleWorkspaceService::createUser($webMyDriveId, $firstName, $lastName, $orgUnit, $password);
                        $googleSynced = true;
                    }
                } catch (Throwable $ge) {
                    Logger::warn("[updateProfile] Google Workspace sync failed for {$webMyDriveId}: " . $ge->getMessage());
                }
            }
        }

        $updated = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        if ($updated) {
            unset($updated['passwordHash']);
        }
        Response::json(['success' => true, 'user' => $updated, 'googleSynced' => $googleSynced]);
    }

    public function renameAccount(Request $req): void
    {
        $id = $req->user['userId'] ?? 0;
        if (!$id) Response::error('Unauthorized', 401);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);
        if ($user['role'] === 'SUPERADMIN') Response::error('Cannot rename a SUPERADMIN account', 403);

        $rights = ConfigService::getUserRightsConfig();
        if (!($rights['canRenameId'] ?? true)) {
            Response::error('Account ID renaming has been disabled by the administrator.', 403);
        }

        $renameCount = (int) ($user['idRenameCount'] ?? 0);
        if ($renameCount >= 1) {
            Response::error('You have already used your one-time Account ID rename limit. Account ID cannot be changed again.', 422);
        }

        $newEmail = strtolower(trim((string) ($req->body['newEmail'] ?? '')));
        if (!$newEmail || !filter_var($newEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid new email address is required', 400);
        }

        $oldEmail = strtolower(trim($user['email']));
        if ($newEmail === $oldEmail) {
            Response::error('New email must be different from current email', 400);
        }

        // Check if email already in use
        $conflict = Database::queryOne(
            'SELECT id FROM `User` WHERE (email = :e1 OR displayEmail = :e2) AND id != :id',
            [':e1' => $newEmail, ':e2' => $newEmail, ':id' => $id]
        );
        if ($conflict) {
            Response::error('Another user already has this email address', 409);
        }

        $existingConflict = Database::queryOne(
            'SELECT id FROM `ExistingUser` WHERE username = :e',
            [':e' => $newEmail]
        );
        if ($existingConflict && (int)($existingConflict['linkedUserId'] ?? 0) !== $id) {
            Response::error('An imported account with this username already exists', 409);
        }

        // Attempt Google Workspace rename if provisioned
        $googleSyncResult = GoogleWorkspaceService::renameUser($oldEmail, $newEmail);

        // Update database records and increment one-time rename count
        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `User` SET email = :newEmail1, displayEmail = :newEmail2, idRenameCount = idRenameCount + 1, updatedAt = :now WHERE id = :id',
            [':newEmail1' => $newEmail, ':newEmail2' => $newEmail, ':now' => $now, ':id' => $id]
        );

        // Update ExistingUser if linked
        Database::execute(
            'UPDATE `ExistingUser` SET username = :newEmail, updatedAt = :now WHERE linkedUserId = :id OR username = :oldEmail',
            [':newEmail' => $newEmail, ':oldEmail' => $oldEmail, ':now' => $now, ':id' => $id]
        );

        // Record old email as a temporary alias in UserAlias
        try {
            $aliasExists = Database::queryOne('SELECT id FROM `UserAlias` WHERE aliasEmail = :a', [':a' => $oldEmail]);
            if (!$aliasExists) {
                Database::insert(
                    'INSERT INTO `UserAlias` (userId, aliasEmail, createdAt, updatedAt) VALUES (:uid, :a, :now1, :now2)',
                    [':uid' => $id, ':a' => $oldEmail, ':now1' => $now, ':now2' => $now]
                );
            }
        } catch (Throwable $ignore) {}

        // Schedule automatic deletion of the old email alias after 3 minutes (180s)
        try {
            self::ensurePendingAliasDeletionTable();
            $scheduledAt = date('Y-m-d H:i:s', time() + 180);
            Database::execute(
                "INSERT INTO `PendingAliasDeletion` (userId, workspaceEmail, aliasEmail, scheduledAt, status, createdAt, updatedAt)
                 VALUES (:uid, :ws, :alias, :sched, 'PENDING', :now1, :now2)",
                [
                    ':uid'   => $id,
                    ':ws'    => $newEmail,
                    ':alias' => $oldEmail,
                    ':sched' => $scheduledAt,
                    ':now1'  => $now,
                    ':now2'  => $now,
                ]
            );

            // Detached worker execution
            $workerPath = dirname(__DIR__) . '/cron/delayed_alias_worker.php';
            if (file_exists($workerPath)) {
                $cmd = sprintf(
                    'nohup php %s --workspaceEmail=%s --aliasEmail=%s --delay=180 > /dev/null 2>&1 &',
                    escapeshellarg($workerPath),
                    escapeshellarg($newEmail),
                    escapeshellarg($oldEmail)
                );
                @exec($cmd);
            }
        } catch (Throwable $pe) {
            Logger::error("Failed to schedule pending alias deletion: " . $pe->getMessage());
        }

        AuditService::log('USER_RENAMED_SELF', $id, $req->ip, [
            'oldEmail'     => $oldEmail,
            'newEmail'     => $newEmail,
            'googleStatus' => $googleSyncResult,
        ]);

        Response::json([
            'success'      => true,
            'oldEmail'     => $oldEmail,
            'newEmail'     => $newEmail,
            'googleSynced' => (bool) ($googleSyncResult['success'] ?? false),
            'googleNote'   => $googleSyncResult['error'] ?? null,
            'message'      => "Account ID successfully renamed to $newEmail. Previous address alias will be automatically removed after 3 minutes.",
        ]);
    }

    public function deleteAccount(Request $req): void
    {
        $id = $req->user['userId'] ?? 0;
        if (!$id) Response::error('Unauthorized', 401);

        $callerRole = strtoupper($req->user['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            Response::error('Forbidden: Only SUPERADMIN can delete or suspend accounts', 403);
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);
        if ($user['role'] === 'SUPERADMIN') Response::error('Cannot delete a SUPERADMIN account', 403);
        if (!empty($user['deletedAt'])) Response::error('User is already pending deletion', 409);

        // Suspend Google Workspace account immediately (non-fatal)
        GoogleWorkspaceService::suspendUser($user['email']);

        // Soft-delete: disable portal account + schedule GWS hard-delete in 32 days
        $schedDate = date('Y-m-d H:i:s', strtotime('+32 days'));
        Database::execute(
            'UPDATE `User` SET isDisabled = 1, deletedAt = NOW(), scheduledGwsDeleteAt = :sd WHERE id = :id',
            [':sd' => $schedDate, ':id' => $id]
        );
        Database::execute(
            "UPDATE `Workspace` SET status = 'SUSPENDED' WHERE userId = :id",
            [':id' => $id]
        );

        AuditService::log('USER_DELETED_SELF', $id, $req->ip, [
            'email'              => $user['email'],
            'scheduledGwsDelete' => $schedDate,
        ]);
        Response::json(['success' => true, 'scheduledDeleteAt' => $schedDate]);
    }

    public function getAliases(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        try {
            Database::execute(
                'CREATE TABLE IF NOT EXISTS `UserAlias` (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    userId INT NOT NULL,
                    aliasEmail VARCHAR(255) NOT NULL,
                    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY unique_alias_email (aliasEmail),
                    FOREIGN KEY (userId) REFERENCES `User`(id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
            );
        } catch (Throwable $e) {
            Logger::error("Failed to ensure UserAlias table: " . $e->getMessage());
        }

        try {
            self::processPendingAliasDeletions();
        } catch (Throwable $ignore) {}

        $aliases = Database::query('SELECT * FROM `UserAlias` WHERE userId = :uid ORDER BY createdAt DESC', [':uid' => $userId]);
        Response::json(['aliases' => $aliases]);
    }

    public static function ensurePendingAliasDeletionTable(): void
    {
        try {
            Database::execute(
                "CREATE TABLE IF NOT EXISTS `PendingAliasDeletion` (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    userId INT NOT NULL,
                    workspaceEmail VARCHAR(255) NOT NULL,
                    aliasEmail VARCHAR(255) NOT NULL,
                    scheduledAt DATETIME NOT NULL,
                    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
                    attempts INT NOT NULL DEFAULT 0,
                    error TEXT NULL,
                    createdAt DATETIME NOT NULL,
                    updatedAt DATETIME NOT NULL,
                    INDEX idx_pad_status_sched (status, scheduledAt)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            );
        } catch (Throwable $ignore) {}
    }

    public static function processPendingAliasDeletions(): void
    {
        try {
            self::ensurePendingAliasDeletionTable();
            $matured = Database::query(
                "SELECT id, workspaceEmail, aliasEmail FROM `PendingAliasDeletion`
                 WHERE status = 'PENDING' AND scheduledAt <= NOW()
                 LIMIT 10"
            );
            if (empty($matured)) return;

            foreach ($matured as $item) {
                $wsEmail = $item['workspaceEmail'];
                $aEmail  = $item['aliasEmail'];
                $gwsResult = GoogleWorkspaceService::deleteUserAlias($wsEmail, $aEmail);
                $now = date('Y-m-d H:i:s');
                $errMsg = $gwsResult['error'] ?? '';
                $isSuccess = $gwsResult['success']
                    || ($gwsResult['skipped'] ?? false)
                    || str_contains(strtolower($errMsg), 'not found')
                    || str_contains(strtolower($errMsg), 'does not exist');

                if ($isSuccess) {
                    Database::execute(
                        "UPDATE `PendingAliasDeletion` SET status = 'COMPLETED', updatedAt = :now WHERE id = :id",
                        [':now' => $now, ':id' => $item['id']]
                    );
                    Database::execute("DELETE FROM `UserAlias` WHERE aliasEmail = :a", [':a' => $aEmail]);
                    Logger::info("[PendingAliasDeletion] Cleaned up matured alias $aEmail from $wsEmail");
                } else {
                    Database::execute(
                        "UPDATE `PendingAliasDeletion` SET status = 'FAILED', attempts = attempts + 1, error = :err, updatedAt = :now WHERE id = :id",
                        [':err' => $errMsg ?: 'Unknown error', ':now' => $now, ':id' => $item['id']]
                    );
                }
            }
        } catch (Throwable $e) {
            // Non-fatal
        }
    }

    public function createAlias(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $rights = ConfigService::getUserRightsConfig();
        if (!($rights['canManageAliases'] ?? true)) {
            Response::error('Email alias management has been disabled by the administrator.', 403);
        }

        $user = Database::queryOne('SELECT email FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) Response::error('User not found', 404);

        $aliasEmail = strtolower(trim((string)($req->body['aliasEmail'] ?? '')));
        if (!$aliasEmail || !filter_var($aliasEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid alias email is required', 400);
        }

        $existing = Database::queryOne('SELECT id FROM `UserAlias` WHERE aliasEmail = :e', [':e' => $aliasEmail]);
        if ($existing) Response::error('This alias is already assigned', 409);

        $existingInUsers = Database::queryOne('SELECT id FROM `User` WHERE email = :e OR displayEmail = :e', [':e' => $aliasEmail]);
        if ($existingInUsers) Response::error('This email is already in use as a primary ID', 409);

        $googleSyncResult = GoogleWorkspaceService::addAlias($user['email'], $aliasEmail);
        
        $aliasId = Database::insert(
            'INSERT INTO `UserAlias` (userId, aliasEmail, createdAt, updatedAt) VALUES (:uid, :e, NOW(), NOW())',
            [':uid' => $userId, ':e' => $aliasEmail]
        );

        AuditService::log('USER_ADDED_ALIAS', $userId, $req->ip, [
            'aliasEmail' => $aliasEmail,
            'googleStatus' => $googleSyncResult
        ]);

        Response::json([
            'success' => true,
            'alias' => [
                'id' => $aliasId,
                'userId' => $userId,
                'aliasEmail' => $aliasEmail,
                'googleSynced' => (bool)($googleSyncResult['success'] ?? false)
            ]
        ], 201);
    }

    public function deleteAlias(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        $aliasId = (int)($req->params['id'] ?? 0);
        if (!$userId || !$aliasId) Response::error('Invalid request', 400);

        $user = Database::queryOne('SELECT email FROM `User` WHERE id = :id', [':id' => $userId]);
        $alias = Database::queryOne('SELECT * FROM `UserAlias` WHERE id = :aid AND userId = :uid', [
            ':aid' => $aliasId,
            ':uid' => $userId
        ]);

        if (!$alias) Response::error('Alias not found', 404);

        $googleSyncResult = GoogleWorkspaceService::removeAlias($user['email'], $alias['aliasEmail']);
        Database::execute('DELETE FROM `UserAlias` WHERE id = :id', [':id' => $aliasId]);

        AuditService::log('USER_REMOVED_ALIAS', $userId, $req->ip, [
            'aliasEmail' => $alias['aliasEmail'],
            'googleStatus' => $googleSyncResult
        ]);

        Response::json(['success' => true]);
    }

    // ── Workspace Email Helper ────────────────────────────────────────────────

    private function getWorkspaceEmailForUser(int $userId): ?string
    {
        $ws = Database::queryOne(
            'SELECT googleCustomerId, metadata FROM `Workspace`
             WHERE userId = :uid AND status = \'ACTIVE\'
             ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $email = $meta['email'] ?? $ws['googleCustomerId'] ?? null;
        if ($email && GoogleWorkspaceService::isProvisioned($email)) {
            return $email;
        }
        $user = Database::queryOne('SELECT email, displayEmail FROM `User` WHERE id = :uid', [':uid' => $userId]);
        if ($user) {
            if (!empty($user['displayEmail']) && GoogleWorkspaceService::isProvisioned($user['displayEmail'])) {
                return $user['displayEmail'];
            }
            if (!empty($user['email']) && GoogleWorkspaceService::isProvisioned($user['email'])) {
                return $user['email'];
            }
        }
        return null;
    }

    // ── Task 34: 2FA Backup Codes ─────────────────────────────────────────────

    public function getBackupCodes(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['codes' => [], 'provisioned' => false]);
            return;
        }

        $res = GoogleWorkspaceService::listBackupCodes($wsEmail);
        Response::json([
            'codes'       => $res['codes'] ?? [],
            'provisioned' => true,
            'success'     => $res['success'] ?? false,
            'error'       => $res['error'] ?? null,
        ]);
    }

    public function generateBackupCodes(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not active or provisioned', 400);
            return;
        }

        $res = GoogleWorkspaceService::generateBackupCodes($wsEmail);
        if (!($res['success'] ?? false)) {
            Response::error($res['error'] ?? 'Failed to generate backup codes in Google Workspace', 500);
            return;
        }

        AuditService::log('USER_GENERATED_BACKUP_CODES', $userId, $req->ip, [
            'workspaceEmail' => $wsEmail,
            'count'          => count($res['codes'] ?? []),
        ]);

        Response::json([
            'success' => true,
            'codes'   => $res['codes'] ?? [],
        ]);
    }

    // ── Task 36: Drive Trash / Bin Restoration ────────────────────────────────

    public function getDriveTrash(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['files' => [], 'provisioned' => false]);
            return;
        }

        $pageSize = (int)($req->query['pageSize'] ?? 50);
        $res = GoogleWorkspaceService::getDriveTrash($wsEmail, $pageSize);

        Response::json([
            'provisioned' => true,
            'success'     => $res['success'] ?? false,
            'files'       => $res['files'] ?? [],
            'error'       => $res['error'] ?? null,
        ]);
    }

    public function restoreDriveTrashFile(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $fileId = trim((string)($req->body['fileId'] ?? ''));
        if (!$fileId) {
            Response::error('File ID is required', 400);
            return;
        }

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $res = GoogleWorkspaceService::restoreDriveTrashFile($wsEmail, $fileId);
        if (!($res['success'] ?? false)) {
            Response::error($res['error'] ?? 'Failed to restore file from Google Drive', 500);
            return;
        }

        AuditService::log('USER_RESTORED_DRIVE_FILE', $userId, $req->ip, [
            'workspaceEmail' => $wsEmail,
            'fileId'         => $fileId,
            'fileName'       => $res['name'] ?? null,
        ]);

        Response::json([
            'success' => true,
            'fileId'  => $fileId,
            'name'    => $res['name'] ?? null,
        ]);
    }

    // ── Tasks 11 & 12: Gmail Signature ────────────────────────────────────────

    public function getGmailSignature(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['signature' => '', 'provisioned' => false]);
            return;
        }

        $res = GoogleWorkspaceService::getGmailSignature($wsEmail);
        Response::json([
            'provisioned'    => true,
            'success'        => $res['success'] ?? false,
            'signature'      => $res['signature'] ?? '',
            'displayName'    => $res['displayName'] ?? '',
            'sendAsEmail'    => $res['sendAsEmail'] ?? $wsEmail,
            'replyToAddress' => $res['replyToAddress'] ?? '',
            'error'          => $res['error'] ?? null,
        ]);
    }

    public function updateGmailSignature(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $signatureHtml = (string)($req->body['signature'] ?? '');
        $displayName   = isset($req->body['displayName']) ? (string)$req->body['displayName'] : null;

        $res = GoogleWorkspaceService::updateGmailSignature($wsEmail, $signatureHtml, $displayName);
        if (!($res['success'] ?? false)) {
            Response::error($res['error'] ?? 'Failed to update Gmail signature', 500);
            return;
        }

        AuditService::log('USER_UPDATED_GMAIL_SIGNATURE', $userId, $req->ip, [
            'workspaceEmail' => $wsEmail,
        ]);

        Response::json([
            'success'     => true,
            'signature'   => $res['signature'] ?? $signatureHtml,
            'displayName' => $res['displayName'] ?? $displayName,
        ]);
    }

    // ── Task 28: Email Forwarding ─────────────────────────────────────────────

    public function getEmailForwarding(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['addresses' => [], 'provisioned' => false]);
            return;
        }

        $res = GoogleWorkspaceService::getEmailForwarding($wsEmail);

        // Retrieve metadata cache/store
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $savedAddresses = $meta['forwardingAddresses'] ?? [];
        $savedAutoFw    = $meta['autoForwarding'] ?? null;

        $addresses = $res['addresses'] ?? [];
        if (empty($addresses) && !empty($savedAddresses)) {
            $addresses = $savedAddresses;
        }

        $autoForwarding = $res['autoForwarding'] ?? $savedAutoFw;

        // If autoForwarding exists and has an email, that email is verified
        if (!empty($autoForwarding['email'])) {
            foreach ($addresses as &$addr) {
                if (strtolower($addr['forwardingEmail'] ?? '') === strtolower($autoForwarding['email'])) {
                    $addr['verificationStatus'] = 'accepted';
                }
            }
            unset($addr);
        }

        Response::json([
            'provisioned'    => true,
            'success'        => true,
            'addresses'      => $addresses,
            'autoForwarding' => $autoForwarding,
            'error'          => null,
        ]);
    }

    public function addEmailForwarding(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $rights = ConfigService::getUserRightsConfig();
        if (!($rights['canManageForwarding'] ?? true)) {
            Response::error('Email forwarding management has been disabled by the administrator.', 403);
        }

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $forwardingEmail = strtolower(trim((string)($req->body['forwardingEmail'] ?? '')));
        if (!$forwardingEmail || !filter_var($forwardingEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid forwarding email is required', 400);
            return;
        }

        $res = GoogleWorkspaceService::addForwardingAddress($wsEmail, $forwardingEmail);
        $liveSuccess = ($res['success'] ?? false);

        // Persist in Workspace metadata
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if (!$ws) {
            Database::execute(
                'INSERT INTO `Workspace` (userId, planId, status, metadata, createdAt) VALUES (:uid, 1, \'ACTIVE\', :m, NOW())',
                [
                    ':uid' => $userId,
                    ':m'   => json_encode(['email' => $wsEmail, 'forwardingAddresses' => []])
                ]
            );
            $ws = Database::queryOne(
                'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
                [':uid' => $userId]
            );
        }

        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $currentAddresses = $meta['forwardingAddresses'] ?? [];
            $currentAddresses = array_values(array_filter($currentAddresses, fn($a) => strtolower($a['forwardingEmail'] ?? '') !== $forwardingEmail));
            $currentAddresses[] = [
                'forwardingEmail'    => $forwardingEmail,
                'verificationStatus' => $res['verificationStatus'] ?? 'pending',
                'createdAt'          => date('Y-m-d H:i:s'),
            ];
            $meta['forwardingAddresses'] = $currentAddresses;
            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        AuditService::log('USER_ADDED_EMAIL_FORWARDING', $userId, $req->ip, [
            'workspaceEmail'  => $wsEmail,
            'forwardingEmail' => $forwardingEmail,
            'liveSynced'      => $liveSuccess,
        ]);

        Response::json([
            'success'            => true,
            'forwardingEmail'    => $forwardingEmail,
            'verificationStatus' => $res['verificationStatus'] ?? 'pending',
            'liveSynced'         => $liveSuccess,
        ]);
    }

    public function updateAutoForwarding(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $rights = ConfigService::getUserRightsConfig();
        if (!($rights['canManageForwarding'] ?? true)) {
            Response::error('Email forwarding management has been disabled by the administrator.', 403);
        }

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $enabled         = (bool)($req->body['enabled'] ?? false);
        $forwardingEmail = strtolower(trim((string)($req->body['forwardingEmail'] ?? '')));
        $disposition     = trim((string)($req->body['disposition'] ?? 'leaveInInbox'));
        if (!in_array($disposition, ['leaveInInbox', 'archive', 'markRead', 'trash'], true)) {
            $disposition = 'leaveInInbox';
        }

        if ($enabled && (!$forwardingEmail || !filter_var($forwardingEmail, FILTER_VALIDATE_EMAIL))) {
            Response::error('Valid forwarding email is required to enable auto-forwarding', 400);
            return;
        }

        $res = GoogleWorkspaceService::updateAutoForwarding($wsEmail, $enabled, $forwardingEmail ?: null, $disposition);
        $liveSuccess = ($res['success'] ?? false);

        // Persist autoForwarding configuration in Workspace metadata
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $meta['autoForwarding'] = [
                'enabled'     => $enabled,
                'email'       => $forwardingEmail,
                'disposition' => $disposition,
                'updatedAt'   => date('Y-m-d H:i:s'),
                'liveSynced'  => $liveSuccess,
            ];
            // If liveSynced is true and verified, mark address as accepted
            if ($liveSuccess && $forwardingEmail && !empty($meta['forwardingAddresses'])) {
                foreach ($meta['forwardingAddresses'] as &$addr) {
                    if (strtolower($addr['forwardingEmail'] ?? '') === $forwardingEmail) {
                        $addr['verificationStatus'] = 'accepted';
                    }
                }
                unset($addr);
            }
            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        AuditService::log('USER_UPDATED_AUTO_FORWARDING', $userId, $req->ip, [
            'workspaceEmail'  => $wsEmail,
            'enabled'         => $enabled,
            'forwardingEmail' => $forwardingEmail,
            'disposition'     => $disposition,
            'liveSynced'      => $liveSuccess,
        ]);

        Response::json([
            'success'        => true,
            'autoForwarding' => [
                'enabled'     => $enabled,
                'email'       => $forwardingEmail,
                'disposition' => $disposition,
                'liveSynced'  => $liveSuccess,
            ],
        ]);
    }

    public function deleteEmailForwarding(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $forwardingEmail = strtolower(trim((string)($req->body['forwardingEmail'] ?? $req->query['email'] ?? '')));
        if (!$forwardingEmail) {
            Response::error('forwardingEmail required', 400);
            return;
        }

        GoogleWorkspaceService::deleteForwardingAddress($wsEmail, $forwardingEmail);

        // Remove from metadata
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $currentAddresses = $meta['forwardingAddresses'] ?? [];
            $currentAddresses = array_values(array_filter($currentAddresses, fn($a) => strtolower($a['forwardingEmail'] ?? '') !== $forwardingEmail));
            $meta['forwardingAddresses'] = $currentAddresses;

            if (isset($meta['autoForwarding']) && strtolower($meta['autoForwarding']['email'] ?? '') === $forwardingEmail) {
                $meta['autoForwarding']['enabled'] = false;
                GoogleWorkspaceService::updateAutoForwarding($wsEmail, false, null, 'leaveInInbox');
            }

            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        AuditService::log('USER_DELETED_EMAIL_FORWARDING', $userId, $req->ip, [
            'workspaceEmail'  => $wsEmail,
            'forwardingEmail' => $forwardingEmail,
        ]);

        Response::json(['success' => true]);
    }

    // ── Task 31: Send-As Account Setup ───────────────────────────────────────

    public function listSendAs(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['sendAs' => [], 'provisioned' => false]);
            return;
        }

        $res = GoogleWorkspaceService::listSendAsAddresses($wsEmail);

        if ($res['success'] ?? false) {
            Response::json([
                'provisioned' => true,
                'success'     => true,
                'sendAs'      => $res['sendAs'] ?? [],
                'email'       => $wsEmail,
                'scopeNeeded' => false,
            ]);
            return;
        }

        // Fallback: Retrieve configured Send-As from Workspace metadata if Google scope pending
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $savedSendAs = $meta['sendAs'] ?? [];

        if (empty($savedSendAs)) {
            $savedSendAs = [
                [
                    'sendAsEmail'        => $wsEmail,
                    'displayName'        => explode('@', $wsEmail)[0],
                    'replyToAddress'     => '',
                    'isDefault'          => true,
                    'isPrimary'          => true,
                    'treatAsAlias'       => true,
                    'verificationStatus' => 'accepted',
                ],
            ];
        }

        Response::json([
            'provisioned' => true,
            'success'     => true,
            'sendAs'      => $savedSendAs,
            'email'       => $wsEmail,
            'scopeNeeded' => true,
            'error'       => $res['error'] ?? null,
            'note'        => 'Showing configured addresses.',
        ]);
    }

    public function createSendAs(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $sendAsEmail = strtolower(trim((string)($req->body['sendAsEmail'] ?? '')));
        $displayName = trim((string)($req->body['displayName'] ?? ''));
        $replyTo     = isset($req->body['replyTo']) ? trim((string)$req->body['replyTo']) : null;
        $treatAsAlias = (bool)($req->body['treatAsAlias'] ?? true);

        if (!$sendAsEmail || !filter_var($sendAsEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid email address is required', 400);
            return;
        }
        if (!$displayName) {
            Response::error('Display name is required', 400);
            return;
        }

        $res = GoogleWorkspaceService::createSendAsAddress(
            $wsEmail,
            $sendAsEmail,
            $displayName,
            $replyTo,
            $treatAsAlias
        );
        $liveSuccess = ($res['success'] ?? false);

        // Persist in Workspace metadata for resilience and immediate availability
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if (!$ws) {
            Database::execute(
                'INSERT INTO `Workspace` (userId, planId, status, metadata, createdAt) VALUES (:uid, 1, \'ACTIVE\', :m, NOW())',
                [
                    ':uid' => $userId,
                    ':m'   => json_encode(['email' => $wsEmail, 'sendAs' => []])
                ]
            );
            $ws = Database::queryOne(
                'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
                [':uid' => $userId]
            );
        }

        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $currentSendAs = $meta['sendAs'] ?? [];
            $currentSendAs = array_values(array_filter($currentSendAs, fn($s) => strtolower($s['sendAsEmail'] ?? '') !== $sendAsEmail));
            $currentSendAs[] = [
                'sendAsEmail'        => $sendAsEmail,
                'displayName'        => $displayName,
                'replyToAddress'     => $replyTo ?? '',
                'isDefault'          => false,
                'isPrimary'          => false,
                'treatAsAlias'       => $treatAsAlias,
                'verificationStatus' => 'accepted',
                'liveSynced'         => $liveSuccess,
            ];
            $meta['sendAs'] = $currentSendAs;
            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        AuditService::log('USER_CREATED_SEND_AS', $userId, $req->ip, [
            'workspaceEmail' => $wsEmail,
            'sendAsEmail'    => $sendAsEmail,
            'displayName'    => $displayName,
            'liveSynced'     => $liveSuccess,
        ]);

        Response::json([
            'success'     => true,
            'sendAsEmail' => $sendAsEmail,
            'displayName' => $displayName,
            'isDefault'   => false,
            'liveSynced'  => $liveSuccess,
            'warning'     => $liveSuccess ? null : 'Send-As saved in WebMyDrive. Note: Live Gmail sync requires gmail.settings.sharing domain-wide delegation scope.',
        ]);
    }

    public function deleteSendAs(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $sendAsEmail = strtolower(trim((string)($req->body['sendAsEmail'] ?? $req->query['email'] ?? '')));
        if (!$sendAsEmail) {
            Response::error('sendAsEmail required', 400);
            return;
        }

        // Try live delete
        GoogleWorkspaceService::deleteSendAsAddress($wsEmail, $sendAsEmail);

        // Remove from metadata
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $currentSendAs = $meta['sendAs'] ?? [];
            $currentSendAs = array_values(array_filter($currentSendAs, fn($s) => strtolower($s['sendAsEmail'] ?? '') !== $sendAsEmail));
            $meta['sendAs'] = $currentSendAs;
            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        AuditService::log('USER_DELETED_SEND_AS', $userId, $req->ip, [
            'workspaceEmail' => $wsEmail,
            'sendAsEmail'    => $sendAsEmail,
        ]);

        Response::json(['success' => true]);
    }

    public function setDefaultSendAs(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $wsEmail = $this->getWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('Workspace account not provisioned', 400);
            return;
        }

        $sendAsEmail = strtolower(trim((string)($req->body['sendAsEmail'] ?? '')));
        if (!$sendAsEmail) {
            Response::error('sendAsEmail required', 400);
            return;
        }

        // Try live default
        GoogleWorkspaceService::setDefaultSendAsAddress($wsEmail, $sendAsEmail);

        // Update in metadata
        $ws = Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $currentSendAs = $meta['sendAs'] ?? [];
            foreach ($currentSendAs as &$item) {
                $item['isDefault'] = (strtolower($item['sendAsEmail'] ?? '') === $sendAsEmail);
            }
            $meta['sendAs'] = $currentSendAs;
            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        AuditService::log('USER_SET_DEFAULT_SEND_AS', $userId, $req->ip, [
            'workspaceEmail' => $wsEmail,
            'sendAsEmail'    => $sendAsEmail,
        ]);

        Response::json(['success' => true]);
    }

    public function getAuditLogs(Request $req): void
    {
        $userId = $req->user['userId'] ?? 0;
        if (!$userId) Response::error('Unauthorized', 401);

        $user = Database::queryOne('SELECT id, name, email FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) Response::error('User not found', 404);

        $page     = max(1, (int)($req->query['page'] ?? 1));
        $limit    = min(100, max(10, (int)($req->query['limit'] ?? 50)));
        $offset   = ($page - 1) * $limit;
        $category = trim((string)($req->query['category'] ?? ''));
        $search   = trim((string)($req->query['search'] ?? ''));

        $conditions = ['(a.userId = :uid OR a.details LIKE :uidPattern OR a.details LIKE :emailPattern)'];
        $params = [
            ':uid'          => $userId,
            ':uidPattern'   => '%"targetUserId":' . $userId . '%',
            ':emailPattern' => '%' . $user['email'] . '%',
        ];

        // Category filter
        if ($category === 'auth') {
            $conditions[] = "(a.action LIKE '%LOGIN%' OR a.action LIKE '%REGISTER%' OR a.action LIKE '%AUTH%' OR a.action LIKE '%PASSKEY%' OR a.action LIKE '%LOGOUT%')";
        } elseif ($category === 'billing') {
            $conditions[] = "(a.action LIKE '%PAYMENT%' OR a.action LIKE '%PLAN%' OR a.action LIKE '%RENEWAL%' OR a.action LIKE '%VOUCHER%' OR a.action LIKE '%MANDATE%')";
        } elseif ($category === 'workspace') {
            $conditions[] = "(a.action LIKE '%WORKSPACE%' OR a.action LIKE '%DRIVE%' OR a.action LIKE '%ALIAS%' OR a.action LIKE '%SIGNATURE%' OR a.action LIKE '%FORWARDING%' OR a.action LIKE '%SEND_AS%')";
        } elseif ($category === 'security') {
            $conditions[] = "(a.action LIKE '%PASSWORD%' OR a.action LIKE '%BACKUP_CODES%' OR a.action LIKE '%2FA%' OR a.action LIKE '%REVOKE%')";
        }

        if ($search !== '') {
            $conditions[] = "(a.action LIKE :s1 OR a.details LIKE :s2 OR a.ip LIKE :s3)";
            $params[':s1'] = '%' . $search . '%';
            $params[':s2'] = '%' . $search . '%';
            $params[':s3'] = '%' . $search . '%';
        }

        $whereClause = implode(' AND ', $conditions);

        $total = (int) Database::scalar(
            "SELECT COUNT(*) FROM `AuditLog` a WHERE $whereClause",
            $params
        );

        $sql = "SELECT 
                    a.id,
                    a.userId,
                    a.action,
                    a.action AS actionName,
                    a.details,
                    a.details AS payloadJson,
                    a.ip,
                    a.ip AS ipAddress,
                    a.createdAt
                FROM `AuditLog` a
                WHERE $whereClause
                ORDER BY a.createdAt DESC
                LIMIT $limit OFFSET $offset";

        $logs = Database::query($sql, $params);

        Response::json([
            'success' => true,
            'logs'    => $logs,
            'total'   => $total,
            'page'    => $page,
            'limit'   => $limit,
            'pages'   => ceil($total / $limit),
        ]);
    }
}

