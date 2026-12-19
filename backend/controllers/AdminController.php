<?php
/**
 * AdminController — Mirrors src/controllers/AdminController.ts
 *
 * All routes require ADMIN or SUPERADMIN role.
 *
 * Routes:
 *   GET    /api/admin/config
 *   POST   /api/admin/config
 *   GET    /api/admin/kpis
 *   GET    /api/admin/users
 *   GET    /api/admin/users/:id
 *   POST   /api/admin/users
 *   POST   /api/admin/users/:id/reset-password
 *   DELETE /api/admin/users/:id
 *   POST   /api/admin/users/:id/adjust-wallet
 *   POST   /api/admin/users/:id/toggle-status
 *   GET    /api/admin/orders
 *   GET    /api/admin/distributors
 *   POST   /api/admin/distributors
 *   POST   /api/admin/distributors/:id/reset-password
 *   POST   /api/admin/distributors/:id/adjust-wallet
 *   GET    /api/admin/referrals
 *   PATCH  /api/admin/referrals/:id/override-commission
 *   GET    /api/admin/audit-logs
 *   GET    /api/admin/referral-analytics
 *   GET    /api/admin/plans
 *   POST   /api/admin/plans
 *   DELETE /api/admin/plans/:id
 *   PATCH  /api/admin/plans/:id/toggle
 */

declare(strict_types=1);

class AdminController
{
    // ── Config ────────────────────────────────────────────────────────────────

    public function getConfig(Request $req): void
    {
        $type = (string) ($req->query['type'] ?? '');

        switch ($type) {
            case 'USER_REFERRAL_SETTINGS':
                Response::json(ConfigService::getUserReferralConfig());
                break;
            case 'DISTRIBUTOR_SETTINGS':
                Response::json(ConfigService::getDistributorConfig());
                break;
            case 'WALLET_SETTINGS':
                Response::json(ConfigService::getWalletConfig());
                break;
            case 'GLOBAL_PLAN_SETTINGS':
                Response::json(ConfigService::getGlobalPlanConfig());
                break;
            case 'ROLE_PERMISSIONS':
                Response::json(ConfigService::getRolePermissions());
                break;
            case 'USER_RIGHTS_SETTINGS':
                Response::json(ConfigService::getUserRightsConfig());
                break;
            case 'PORTAL_UI_SETTINGS':
                Response::json(ConfigService::getPortalUiConfig());
                break;
            case 'PLATFORM_SETTINGS':
                Response::json(ConfigService::getPlatformConfig());
                break;
            default:
                Response::json([
                    'USER_REFERRAL_SETTINGS' => ConfigService::getUserReferralConfig(),
                    'DISTRIBUTOR_SETTINGS'   => ConfigService::getDistributorConfig(),
                    'WALLET_SETTINGS'        => ConfigService::getWalletConfig(),
                    'GLOBAL_PLAN_SETTINGS'   => ConfigService::getGlobalPlanConfig(),
                    'ROLE_PERMISSIONS'       => ConfigService::getRolePermissions(),
                    'USER_RIGHTS_SETTINGS'   => ConfigService::getUserRightsConfig(),
                    'PORTAL_UI_SETTINGS'     => ConfigService::getPortalUiConfig(),
                    'PLATFORM_SETTINGS'      => ConfigService::getPlatformConfig(),
                ]);
        }
    }

    public function updateConfig(Request $req): void
    {
        $type = (string) ($req->body['type'] ?? '');
        $data = $req->body['data'] ?? null;

        if (!$type || !$data)
            Response::error('Missing type or data', 400);
        if (!is_array($data))
            Response::error('data must be an object', 400);

        $callerRole = strtoupper((string) ($req->user['role'] ?? ''));
        if (in_array($type, ['USER_RIGHTS_SETTINGS', 'ROLE_PERMISSIONS', 'FEATURES', 'GOOGLE_PROVISIONING', 'PORTAL_UI_SETTINGS', 'PLATFORM_SETTINGS'], true) && $callerRole !== 'SUPERADMIN') {
            Response::error('Forbidden: Only SUPERADMIN can modify rights, permissions, or system/UI configuration', 403);
        }

        ConfigService::setConfig($type, $data);
        AuditService::log('ADMIN_CONFIG_UPDATED', $req->user['userId'] ?? null, $req->ip, ['type' => $type]);
        Response::json(['success' => true, 'message' => "$type updated."]);
    }

    /**
     * Enforce a granular or master Google Workspace right for non-SUPERADMIN callers.
     */
    private function requireRight(Request $req, string $rightKey, ?string $message = null): void
    {
        $caller = $req->user;
        $callerRole = strtoupper((string) ($caller['role'] ?? ''));
        if ($callerRole === 'SUPERADMIN') {
            return;
        }
        $rights = ConfigService::getEffectiveUserRights((int) ($caller['userId'] ?? 0), $callerRole);
        if (in_array($rightKey, ConfigService::googleWorkspaceRightKeys(), true) && empty($rights['googleWorkspaceMasterEnabled'])) {
            Response::error('Forbidden: Google Workspace operations are disabled by the Superadmin', 403);
        }
        if (empty($rights[$rightKey])) {
            Response::error($message ?: "Forbidden: You do not have the '{$rightKey}' permission", 403);
        }
    }

    // ── KPIs ──────────────────────────────────────────────────────────────────

    public function getKpis(Request $req): void
    {
        $now = date('Y-m-d H:i:s');
        $in7days = date('Y-m-d H:i:s', strtotime('+7 days'));
        $in15days = date('Y-m-d H:i:s', strtotime('+15 days'));
        $in30days = date('Y-m-d H:i:s', strtotime('+30 days'));
        $som = date('Y-m-01 00:00:00');

        // Single-pass consolidated query for lightning fast execution
        $c = Database::queryOne(
            "SELECT 
                (SELECT COUNT(*) FROM `User` WHERE role != 'SUPERADMIN' AND deletedAt IS NULL) AS userCount,
                (SELECT COUNT(DISTINCT u.id) FROM `User` u JOIN `Workspace` w ON w.userId = u.id WHERE u.role != 'SUPERADMIN' AND u.deletedAt IS NULL AND u.isDisabled = 0 AND w.status = 'ACTIVE' AND LOWER(u.email) LIKE '%@webmydrive.com') AS activeWorkspaceUsers,
                (SELECT COUNT(*) FROM `User` u WHERE u.role != 'SUPERADMIN' AND u.deletedAt IS NULL AND NOT EXISTS (SELECT 1 FROM `Workspace` w WHERE w.userId = u.id AND w.status = 'ACTIVE' AND LOWER(u.email) LIKE '%@webmydrive.com')) AS otherPortalUsers,
                (SELECT COUNT(*) FROM `Distributor` WHERE status = 'ACTIVE') AS distCount,
                (SELECT COUNT(*) FROM `Order` WHERE status = 'PENDING') AS pendingOrders,
                (SELECT COUNT(*) FROM `DistributorWalletTx` WHERE type = 'PAYOUT' AND status = 'PENDING') AS pendingPayouts,
                (SELECT SUM(amount) FROM `Order` WHERE status = 'PAID') AS totalRevenue,
                (SELECT COUNT(*) FROM `Order` WHERE status = 'PAID') AS totalOrders,
                (SELECT SUM(amount) FROM `Order` WHERE status = 'PAID' AND createdAt >= :som) AS monthRevenue,
                (SELECT SUM(walletBalance) FROM `User` WHERE deletedAt IS NULL) AS walletTotal,
                (SELECT COUNT(*) FROM `Workspace` w JOIN `User` u ON u.id = w.userId WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate BETWEEN '$now' AND '$in7days') AS renewalsIn7,
                (SELECT COUNT(*) FROM `Workspace` w JOIN `User` u ON u.id = w.userId WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate BETWEEN '$now' AND '$in15days') AS renewalsIn15,
                (SELECT COUNT(*) FROM `Workspace` w JOIN `User` u ON u.id = w.userId WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate BETWEEN '$now' AND '$in30days') AS renewalsIn30",
            [':som' => $som]
        );

        // Live Google Workspace @webmydrive.com counts (cached 5 minutes unless ?refreshGws=1)
        $gwsActiveUsers = null;
        $gwsSuspendedUsers = null;
        $gwsTotalUsers = null;
        $gwsSyncedAt = null;
        $cacheFile = BASE_PATH . '/logs/gws_kpis_cache.json';
        $forceRefresh = !empty($req->query['refreshGws']);

        if (!$forceRefresh && file_exists($cacheFile) && (time() - filemtime($cacheFile)) < 300) {
            $cached = @json_decode((string) @file_get_contents($cacheFile), true);
            if (is_array($cached) && isset($cached['active'])) {
                $gwsActiveUsers = (int) $cached['active'];
                $gwsSuspendedUsers = (int) ($cached['suspended'] ?? 0);
                $gwsTotalUsers = (int) ($cached['total'] ?? ($gwsActiveUsers + $gwsSuspendedUsers));
                $gwsSyncedAt = $cached['syncedAt'] ?? null;
            }
        }

        if ($gwsActiveUsers === null) {
            try {
                $gwsUsers = GoogleWorkspaceService::listAllDomainUsers();
                $active = 0;
                $suspended = 0;
                foreach ($gwsUsers as $gu) {
                    if (($gu['status'] ?? '') === 'SUSPENDED') {
                        $suspended++;
                    } else {
                        $active++;
                    }
                }
                $gwsActiveUsers = $active;
                $gwsSuspendedUsers = $suspended;
                $gwsTotalUsers = count($gwsUsers);
                $gwsSyncedAt = date('c');
                @file_put_contents($cacheFile, json_encode([
                    'active'    => $gwsActiveUsers,
                    'suspended' => $gwsSuspendedUsers,
                    'total'     => $gwsTotalUsers,
                    'syncedAt'  => $gwsSyncedAt,
                ]));
            } catch (\Throwable $e) {
                Logger::warn('[getKpis] GoogleWorkspaceService::listAllDomainUsers failed: ' . $e->getMessage());
            }
        }

        Response::json([
            'totalUsers'                => (int) ($c['userCount'] ?? 0),
            'activeWorkspaceUsers'      => (int) ($c['activeWorkspaceUsers'] ?? 0),
            'otherPortalUsers'          => (int) ($c['otherPortalUsers'] ?? 0),
            'gwsActiveUsers'            => $gwsActiveUsers,
            'gwsSuspendedUsers'         => $gwsSuspendedUsers,
            'gwsTotalUsers'             => $gwsTotalUsers,
            'gwsSyncedAt'               => $gwsSyncedAt,
            'activeDistributors'        => (int) ($c['distCount'] ?? 0),
            'totalRevenue'              => (float) ($c['totalRevenue'] ?? 0),
            'totalOrders'               => (int) ($c['totalOrders'] ?? 0),
            'pendingOrders'             => (int) ($c['pendingOrders'] ?? 0),
            'pendingDistributorPayouts' => (int) ($c['pendingPayouts'] ?? 0),
            'monthRevenue'              => (float) ($c['monthRevenue'] ?? 0),
            'totalWalletBalance'        => (float) ($c['walletTotal'] ?? 0),
            'renewalsIn7'               => (int) ($c['renewalsIn7'] ?? 0),
            'renewalsIn15'              => (int) ($c['renewalsIn15'] ?? 0),
            'renewalsIn30'              => (int) ($c['renewalsIn30'] ?? 0),
        ]);
    }

    public function getRevenueTimeline(Request $req): void
    {
        $months = max(3, min(36, (int) ($req->query['months'] ?? 6)));
        $userId = !empty($req->query['userId']) ? (int) $req->query['userId'] : null;

        // Start from first day of N months ago
        $startDate = date('Y-m-01 00:00:00', strtotime('-' . ($months - 1) . ' months'));

        $where = "status = 'PAID' AND createdAt >= :since";
        $params = [':since' => $startDate];

        if ($userId) {
            $where .= " AND userId = :uid";
            $params[':uid'] = $userId;
        }

        $rows = Database::query(
            "SELECT 
                DATE_FORMAT(createdAt, '%Y-%m') AS monthKey,
                SUM(amount) AS revenue,
                COUNT(*) AS orderCount
             FROM `Order`
             WHERE $where
             GROUP BY DATE_FORMAT(createdAt, '%Y-%m')
             ORDER BY monthKey ASC",
            $params
        );

        $lookup = [];
        foreach ($rows as $r) {
            $lookup[$r['monthKey']] = [
                'revenue' => (float) ($r['revenue'] ?? 0),
                'orders'  => (int) ($r['orderCount'] ?? 0),
            ];
        }

        // Build continuous month timeline
        $timeline = [];
        $totalRevenue = 0.0;
        $totalOrders = 0;

        for ($i = $months - 1; $i >= 0; $i--) {
            $ts = strtotime("-{$i} months");
            $mKey = date('Y-m', $ts);
            $mLabel = date('M Y', $ts);
            $mRev = $lookup[$mKey]['revenue'] ?? 0.0;
            $mOrders = $lookup[$mKey]['orders'] ?? 0;

            $totalRevenue += $mRev;
            $totalOrders += $mOrders;

            $timeline[] = [
                'monthKey' => $mKey,
                'month'    => $mLabel,
                'revenue'  => $mRev,
                'orders'   => $mOrders,
            ];
        }

        $selectedUser = null;
        if ($userId) {
            $u = Database::queryOne('SELECT id, name, email FROM `User` WHERE id = :id', [':id' => $userId]);
            if ($u) {
                $selectedUser = [
                    'id'    => (int) $u['id'],
                    'name'  => $u['name'] ?: explode('@', $u['email'])[0],
                    'email' => $u['email'],
                ];
            }
        }

        // Fetch recent active customers who have paid orders
        $recentUsers = Database::query(
            "SELECT DISTINCT u.id, u.name, u.email
             FROM `Order` o
             JOIN `User` u ON u.id = o.userId
             WHERE o.status = 'PAID'
             ORDER BY o.createdAt DESC
             LIMIT 50"
        );

        Response::json([
            'timeline'       => $timeline,
            'totalRevenue'   => $totalRevenue,
            'totalOrders'    => $totalOrders,
            'avgMonthly'     => $months > 0 ? round($totalRevenue / $months, 2) : 0,
            'months'         => $months,
            'selectedUser'   => $selectedUser,
            'availableUsers' => array_map(fn($u) => [
                'id'    => (int) $u['id'],
                'name'  => $u['name'] ?: explode('@', $u['email'])[0],
                'email' => $u['email'],
            ], $recentUsers),
        ]);
    }

    // ── Users ─────────────────────────────────────────────────────────────────

    public function getUsers(Request $req): void
    {
        $limit  = min(500, max(1, (int) ($req->query['limit'] ?? 100)));
        $skip   = max(0, (int) ($req->query['skip'] ?? 0));
        $search = (string) ($req->query['search'] ?? '');

        $callerUser = $req->user;
        $callerId   = (int) ($callerUser['userId'] ?? 0);
        $callerRole = (string) ($callerUser['role'] ?? '');

        $callerRights      = ConfigService::getEffectiveUserRights($callerId, $callerRole);
        $callerPermissions = ConfigService::getEffectiveRolePermissions($callerId, $callerRole);

        $userWhere = 'u.role != \'SUPERADMIN\'';
        $params = [];

        if ($search) {
            $userWhere .= ' AND (u.email LIKE :s1 OR u.name LIKE :s2 OR u.phone LIKE :s3 OR u.recoveryEmail LIKE :s4 OR u.recoveryPhone LIKE :s5 OR u.referralCode LIKE :s6 OR p.name LIKE :s7 OR u.id LIKE :s8 OR u.role LIKE :s9)';
            $params[':s1'] = "%$search%";
            $params[':s2'] = "%$search%";
            $params[':s3'] = "%$search%";
            $params[':s4'] = "%$search%";
            $params[':s5'] = "%$search%";
            $params[':s6'] = "%$search%";
            $params[':s7'] = "%$search%";
            $params[':s8'] = "%$search%";
            $params[':s9'] = "%$search%";
        }

        // Get total count for pagination
        $totalUsers = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE $userWhere",
            $params
        );

        GoogleWorkspaceService::ensureSharedDriveMembersTable();

        $users = Database::query(
            "SELECT u.*, w.status AS wsStatus, w.planId AS wsPlanId, w.renewalDate AS wsRenewalDate,
                    w.billingPeriod AS wsBillingPeriod, w.autoRenew AS wsAutoRenew, w.graceExpiry AS wsGraceExpiry,
                    p.name AS planName, p.storageGB AS planStorageGB,
                    COALESCE(sdm_agg.sd_count, u.sharedDrivesCount, 0) AS calculatedSharedDrivesCount,
                    COALESCE(sdm_agg.sd_bytes, u.sharedDrivesStorage, 0) AS calculatedSharedDrivesStorage,
                    COALESCE(inv_agg.inv_total, 0) AS invTotal,
                    COALESCE(inv_agg.inv_attached, 0) AS invAttached,
                    COALESCE(inv_agg.inv_missing, 0) AS invMissing,
                    (SELECT COUNT(*) FROM `ReferralLog` rl WHERE rl.refereeId = u.id LIMIT 1) AS wasReferred,
                    (SELECT uf.status FROM `UserFollowup` uf WHERE uf.userId = u.id LIMIT 1) AS followupStatus,
                    (SELECT uf.contactMethod FROM `UserFollowup` uf WHERE uf.userId = u.id LIMIT 1) AS followupMethod,
                    (SELECT uf.nextFollowupDate FROM `UserFollowup` uf WHERE uf.userId = u.id LIMIT 1) AS nextFollowupDate,
                    (SELECT uf.lastContactedAt FROM `UserFollowup` uf WHERE uf.userId = u.id LIMIT 1) AS lastContactedAt,
                    (SELECT uf.notes FROM `UserFollowup` uf WHERE uf.userId = u.id LIMIT 1) AS latestFollowupNote
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             LEFT JOIN (
                 SELECT sdm.user_email,
                        COUNT(sd.id) AS sd_count,
                        COALESCE(SUM(GREATEST(COALESCE(sd.storage_bytes, 0), COALESCE(sd.storage_mb, 0) * 1048576)), 0) AS sd_bytes
                 FROM shared_drive_members sdm
                 JOIN shared_drives sd ON sd.id = sdm.drive_id
                 WHERE (sd.status IS NULL OR sd.status = '' OR sd.status != 'deleted')
                 GROUP BY sdm.user_email
             ) sdm_agg ON LOWER(sdm_agg.user_email) = LOWER(u.email)
             LEFT JOIN (
                 SELECT userId,
                        COUNT(*) AS inv_total,
                        SUM(CASE WHEN pdfPath IS NOT NULL AND pdfPath != '' THEN 1 ELSE 0 END) AS inv_attached,
                        SUM(CASE WHEN pdfPath IS NULL OR pdfPath = '' THEN 1 ELSE 0 END) AS inv_missing
                 FROM `invoices`
                 GROUP BY userId
             ) inv_agg ON inv_agg.userId = u.id
             WHERE $userWhere
             ORDER BY u.createdAt DESC
             LIMIT :lim OFFSET :skip",
            array_merge($params, [':lim' => $limit, ':skip' => $skip])
        );

        $distParams = [];
        $distWhere = '1=1';
        if ($search) {
            $distWhere = '(email LIKE :ds1 OR name LIKE :ds2 OR displayEmail LIKE :ds3 OR referralCode LIKE :ds4 OR tier LIKE :ds5 OR gstin LIKE :ds6 OR id LIKE :ds7)';
            $distParams[':ds1'] = "%$search%";
            $distParams[':ds2'] = "%$search%";
            $distParams[':ds3'] = "%$search%";
            $distParams[':ds4'] = "%$search%";
            $distParams[':ds5'] = "%$search%";
            $distParams[':ds6'] = "%$search%";
            $distParams[':ds7'] = "%$search%";
        }

        $distributors = Database::query(
            "SELECT * FROM `Distributor` WHERE $distWhere ORDER BY createdAt DESC LIMIT 500",
            $distParams
        );

        $combined = [];
        foreach ($users as $u) {
            // Plan mismatch: wsPlanId in Workspace vs latest Order planId
            $latestOrder = Database::queryOne(
                'SELECT planId FROM `Order` WHERE userId = :uid AND status = \'PAID\' ORDER BY createdAt DESC LIMIT 1',
                [':uid' => $u['id']]
            );
            $planMismatch = $latestOrder && $latestOrder['planId'] && (int)$latestOrder['planId'] !== (int)($u['wsPlanId'] ?? 0);

            $planGb = (int) ($u['planStorageGB'] ?? 0);
            $storageLimitBytes = (int) ($u['storageLimit'] ?: ($planGb > 0 ? $planGb * 1024 * 1024 * 1024 : 500 * 1024 * 1024 * 1024));
            $rawStorageUsed   = (int) ($u['storageUsed'] ?? 0);
            $sharedDriveBytes = (int) ($u['calculatedSharedDrivesStorage'] ?? $u['sharedDrivesStorage'] ?? 0);
            $sharedDriveCount = (int) ($u['calculatedSharedDrivesCount'] ?? $u['sharedDrivesCount'] ?? 0);
            $storageUsedBytes = max($rawStorageUsed, $rawStorageUsed + $sharedDriveBytes);
            $storagePct = $storageLimitBytes > 0 ? round(($storageUsedBytes / $storageLimitBytes) * 100, 2) : 0;

            $daysUntil = null;
            $isOverdue = false;
            if (!empty($u['wsRenewalDate'])) {
                $renTime = strtotime($u['wsRenewalDate']);
                $diffSec = $renTime - time();
                $daysUntil = (int) round($diffSec / 86400);
                $isOverdue = $diffSec < 0;
            }

            $decodedRights = !empty($u['rights']) ? json_decode((string) $u['rights'], true) : null;
            $decodedPerms  = !empty($u['permissions']) ? json_decode((string) $u['permissions'], true) : null;
            if (!is_array($decodedRights)) {
                $decodedRights = null;
            }
            if (!is_array($decodedPerms)) {
                $decodedPerms = null;
            }

            $combined[] = [
                'id'                 => (int) $u['id'],
                'name'               => $u['name'],
                'email'              => $u['email'],
                'role'               => $u['role'],
                'walletBalance'      => (float) $u['walletBalance'],
                'referralCode'       => $u['referralCode'],
                'plan'               => $u['planName'] ?? 'None',
                'planStorageGB'      => $planGb ?: 500,
                'storageUsed'        => $storageUsedBytes,
                'storageLimit'       => $storageLimitBytes,
                'storagePercent'     => $storagePct,
                'sharedDrivesCount'  => $sharedDriveCount,
                'sharedDrivesStorage'=> $sharedDriveBytes,
                'invoicesTotal'      => (int) ($u['invTotal'] ?? 0),
                'invoicesAttached'   => (int) ($u['invAttached'] ?? 0),
                'invoicesMissing'    => (int) ($u['invMissing'] ?? 0),
                'renewalDate'        => $u['wsRenewalDate'] ?? null,
                'daysUntilRenewal'   => $daysUntil,
                'isOverdue'          => $isOverdue,
                'billingPeriod'      => $u['wsBillingPeriod'] ?? 'yearly',
                'autoRenew'          => (bool) ($u['wsAutoRenew'] ?? false),
                'graceExpiry'        => $u['wsGraceExpiry'] ?? null,
                'followupStatus'     => $u['followupStatus'] ?? 'PENDING',
                'followupMethod'     => $u['followupMethod'] ?? null,
                'nextFollowupDate'   => $u['nextFollowupDate'] ?? null,
                'lastContactedAt'    => $u['lastContactedAt'] ?? null,
                'latestFollowupNote' => $u['latestFollowupNote'] ?? null,
                'wsPlanId'           => (int) ($u['wsPlanId'] ?? 0),
                'orderPlanId'        => $latestOrder ? (int)$latestOrder['planId'] : null,
                'planMismatch'       => $planMismatch,
                'status'             => $u['wsStatus'] ?? 'NO_WORKSPACE',
                'isDisabled'         => (bool) ($u['isDisabled'] ?? false),
                'hasAdminAccess'     => (bool) ($u['hasAdminAccess'] ?? false),
                'rights'             => $decodedRights,
                'permissions'        => $decodedPerms,
                'portalOnly'         => !empty($decodedRights['portalOnly']),
                'viewOnly'           => !empty($decodedRights['viewOnly']),
                'expiresAt'          => $decodedRights['expiresAt'] ?? null,
                'effectiveRights'    => ConfigService::getEffectiveUserRights((int)$u['id'], (string)($u['role'] ?? 'USER')),
                'effectivePermissions'=> ConfigService::getEffectiveRolePermissions((int)$u['id'], (string)($u['role'] ?? 'ADMIN')),
                'deletedAt'          => $u['deletedAt'] ?? null,
                'phone'              => $u['phone'] ?? null,
                'recoveryEmail'      => $u['recoveryEmail'] ?? null,
                'recoveryPhone'      => $u['recoveryPhone'] ?? null,
                'createdAt'          => $u['createdAt'],
                'distributorId'      => $u['distributorId'] ?? null,
                'source'             => ($u['distributorId'] ?? null) ? 'Distributor'
                    : ($u['wasReferred'] ? 'User Referral' : 'Direct'),
            ];
        }
        // Build lookup of user storage by lowercase email for distributors sharing the same mailbox
        $userStorageByEmail = [];
        foreach ($users as $u) {
            $e = strtolower(trim((string)$u['email']));
            if ($e !== '') {
                $rawUStorage   = (int) ($u['storageUsed'] ?? 0);
                $sharedDBytes  = (int) ($u['calculatedSharedDrivesStorage'] ?? $u['sharedDrivesStorage'] ?? 0);
                $sharedDCount  = (int) ($u['calculatedSharedDrivesCount'] ?? $u['sharedDrivesCount'] ?? 0);
                $planGbVal     = (int) ($u['planStorageGB'] ?? 0);
                $uLimit        = (int) ($u['storageLimit'] ?: ($planGbVal > 0 ? $planGbVal * 1024 * 1024 * 1024 : 500 * 1024 * 1024 * 1024));
                $userStorageByEmail[$e] = [
                    'storageUsed'         => max($rawUStorage, $rawUStorage + $sharedDBytes),
                    'storageLimit'        => $uLimit,
                    'sharedDrivesCount'   => $sharedDCount,
                    'sharedDrivesStorage' => $sharedDBytes,
                ];
            }
        }

        foreach ($distributors as $d) {
            $dEmail = strtolower(trim((string)($d['email'] ?? '')));
            $dStorage = $userStorageByEmail[$dEmail] ?? null;
            $combined[] = [
                'id'                  => (int) $d['id'] + 1000000,
                'name'                => $d['name'],
                'email'               => $d['email'],
                'role'                => 'DISTRIBUTOR',
                'walletBalance'       => (float) $d['walletBalance'],
                'referralCode'        => $d['referralCode'],
                'plan'                => $d['tier'],
                'planMismatch'        => false,
                'storageUsed'         => $dStorage['storageUsed'] ?? 0,
                'storageLimit'        => $dStorage['storageLimit'] ?? (500 * 1024 * 1024 * 1024),
                'storagePercent'      => !empty($dStorage['storageLimit']) ? round(($dStorage['storageUsed'] / $dStorage['storageLimit']) * 100, 2) : 0,
                'sharedDrivesCount'   => $dStorage['sharedDrivesCount'] ?? 0,
                'sharedDrivesStorage' => $dStorage['sharedDrivesStorage'] ?? 0,
                'status'              => $d['status'],
                'createdAt'           => $d['createdAt'],
                'distributorId'       => (int) $d['id'],
                'source'              => 'Distributor',
            ];
        }

        usort($combined, fn($a, $b) => strtotime($b['createdAt']) <=> strtotime($a['createdAt']));

        $invStatsRow = Database::queryOne(
            "SELECT COUNT(*) AS totalCount,
                    COALESCE(SUM(CASE WHEN pdfPath IS NOT NULL AND pdfPath != '' THEN 1 ELSE 0 END), 0) AS attachedCount,
                    COALESCE(SUM(CASE WHEN pdfPath IS NULL OR pdfPath = '' THEN 1 ELSE 0 END), 0) AS missingAttachmentCount,
                    COALESCE(SUM(CASE WHEN invoiceDate < '2021-01-01' OR (renewalDate IS NOT NULL AND renewalDate < '2021-01-01') THEN 1 ELSE 0 END), 0) AS pre2021Count,
                    COALESCE(SUM(CASE WHEN renewalDate IS NULL THEN 1 ELSE 0 END), 0) AS noRenewalCount,
                    MIN(invoiceDate) AS earliestInvoiceDate,
                    COUNT(DISTINCT userId) AS usersWithInvoices,
                    COUNT(DISTINCT CASE WHEN pdfPath IS NULL OR pdfPath = '' THEN userId END) AS usersMissingAttachment
             FROM `invoices`"
        );

        $invoiceStats = [
            'totalCount'             => (int) ($invStatsRow['totalCount'] ?? 0),
            'attachedCount'          => (int) ($invStatsRow['attachedCount'] ?? 0),
            'missingAttachmentCount' => (int) ($invStatsRow['missingAttachmentCount'] ?? 0),
            'pre2021Count'           => (int) ($invStatsRow['pre2021Count'] ?? 0),
            'noRenewalCount'         => (int) ($invStatsRow['noRenewalCount'] ?? 0),
            'earliestInvoiceDate'    => $invStatsRow['earliestInvoiceDate'] ?? null,
            'usersWithInvoices'      => (int) ($invStatsRow['usersWithInvoices'] ?? 0),
            'usersMissingAttachment' => (int) ($invStatsRow['usersMissingAttachment'] ?? 0),
        ];

        Response::json([
            'users'             => $combined,
            'total'             => $totalUsers + count($distributors),
            'page'              => (int) floor($skip / $limit) + 1,
            'totalPages'        => (int) ceil(($totalUsers) / $limit),
            'callerRole'        => $callerRole,
            'userRights'        => $callerRights,
            'rolePermissions'   => $callerPermissions,
            'invoiceStats'      => $invoiceStats,
            'portalUiConfig'    => ConfigService::getPortalUiConfig(),
        ]);
    }

    public function getUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user)
            Response::error('User not found', 404);

        $workspaces = Database::query(
            'SELECT w.*, p.id AS planId, p.name AS planName, p.price AS planPrice FROM `Workspace` w LEFT JOIN "Plan" p ON p.id = w.planId WHERE w.userId = :uid',
            [':uid' => $id]
        );
        $orders = Database::query(
            'SELECT * FROM `Order` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 10',
            [':uid' => $id]
        );
        $referrals = Database::query(
            'SELECT rl.*, u.email AS refereeEmail FROM `ReferralLog` rl LEFT JOIN `User` u ON u.id = rl.refereeId WHERE rl.referrerId = :uid',
            [':uid' => $id]
        );

        Response::json(array_merge($user, [
            'workspaces' => $workspaces,
            'orders' => $orders,
            'referralsMade' => $referrals,
        ]));
    }

    public function createUser(Request $req): void
    {
        $this->requireRight($req, 'canCreateGoogleUser', 'Forbidden: You do not have permission to create Google Workspace users');
        $name = (string) ($req->body['name'] ?? '');
        $rawEmail = strtolower(trim((string) ($req->body['email'] ?? '')));
        $password = (string) ($req->body['password'] ?? '');
        $requestedRole = strtoupper((string) ($req->body['role'] ?? 'USER'));
        $callerRole = strtoupper((string) ($req->user['role'] ?? ''));

        $portalOnly     = filter_var($req->body['portalOnly'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $viewOnly       = filter_var($req->body['viewOnly'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $expiresAtRaw   = trim((string) ($req->body['expiresAt'] ?? ''));
        $allowedModules = $req->body['allowedModules'] ?? null;

        if (!$rawEmail) {
            Response::error('Email or username is required', 400);
        }

        // Only SUPERADMIN may create ADMIN-role (support) users
        if ($requestedRole === 'ADMIN' && $callerRole !== 'SUPERADMIN') {
            Response::error('Only SUPERADMIN can create support users', 403);
        }

        // Validate and normalize optional temporary access expiry
        $expiresAt = null;
        if ($expiresAtRaw !== '') {
            if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $expiresAtRaw, $m)) {
                if (!checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
                    Response::error('Invalid expiresAt date', 400);
                }
                $expiresAt = $expiresAtRaw . ' 23:59:59';
            } else {
                $ts = strtotime($expiresAtRaw);
                if ($ts === false) {
                    Response::error('Invalid expiresAt date/time', 400);
                }
                $expiresAt = date('Y-m-d H:i:s', $ts);
            }
            if (strtotime($expiresAt) <= time()) {
                Response::error('expiresAt must be in the future', 400);
            }
        }

        // Auto-normalize email (portal-only ADMIN accepts any valid external or internal email untouched)
        $recoveryEmail = null;
        if ($requestedRole === 'ADMIN' && $portalOnly) {
            if (!filter_var($rawEmail, FILTER_VALIDATE_EMAIL)) {
                Response::error('Please provide a valid email address for a portal-only admin', 400);
            }
            $email = $rawEmail;
        } else {
            if (!str_contains($rawEmail, '@')) {
                $email = $rawEmail . '@' . APP_DOMAIN;
            } elseif (str_ends_with($rawEmail, '@' . APP_DOMAIN) || str_ends_with($rawEmail, '@webmydrive.com')) {
                $email = $rawEmail;
            } else {
                // External email provided (e.g. user@gmail.com):
                // The Google Workspace account is user@APP_DOMAIN, and external email is recoveryEmail
                $recoveryEmail = $rawEmail;
                $email = explode('@', $rawEmail)[0] . '@' . APP_DOMAIN;
            }

            // Standard ADMIN portal accounts must use @APP_DOMAIN or @webmydrive.com
            if ($requestedRole === 'ADMIN' && !str_ends_with($email, '@' . APP_DOMAIN) && !str_ends_with($email, '@webmydrive.com')) {
                Response::error('Support admin accounts must use an @' . APP_DOMAIN . ' or @webmydrive.com email', 400);
            }
        }

        // Never allow creating another SUPERADMIN via this endpoint
        $role = in_array($requestedRole, ['USER', 'ADMIN'], true) ? $requestedRole : 'USER';

        $existing = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $email]);
        if ($existing)
            Response::error('User with this email already exists: ' . $email, 409);

        $src = trim($name) ?: explode('@', $email)[0];
        $firstWord = preg_split('/\s+/', $src)[0];
        $basePass = preg_replace('/[^a-z0-9]/i', '', $firstWord);
        $defaultPass = ucfirst(strtolower($basePass)) . date('Y') . '!';
        $plainPassword = $password ?: $defaultPass;
        $passwordHash = password_hash($plainPassword, PASSWORD_BCRYPT);
        // ADMIN portal users don't participate in referrals — use NULL to avoid UNIQUE collisions
        $referralCode = null;
        if ($role === 'USER') {
            $baseRef = strtoupper(preg_replace('/[^A-Z0-9]/', '', $basePass));
            if (strlen($baseRef) < 4) {
                $baseRef = str_pad($baseRef, 4, 'U');
            } else {
                $baseRef = substr($baseRef, 0, 4);
            }
            $referralCode = $baseRef . date('Y');
            for ($attempt = 1; $attempt <= 10; $attempt++) {
                $conflict = Database::queryOne('SELECT id FROM `User` WHERE referralCode = :code', [':code' => $referralCode]);
                if (!$conflict) break;
                $referralCode = $baseRef . mt_rand(1000, 9999);
            }
        }
        $now = date('Y-m-d H:i:s');

        // ── Direct Google Workspace Provisioning ──────────────────────────
        $nameParts = explode(' ', trim($name ?: explode('@', $email)[0]), 2);
        $firstName = $nameParts[0] ?? '';
        $lastName  = $nameParts[1] ?? '.';

        if ($role === 'ADMIN') {
            if (!$portalOnly) {
                // Portal admin: try Google Workspace if configured, but do not fail if unprovisioned
                try {
                    GoogleWorkspaceService::createUser($email, $firstName, $lastName, '/', $plainPassword);
                    Logger::info("[AdminController] Google Workspace account created for admin: $email");
                } catch (Throwable $ge) {
                    Logger::warn("[AdminController] Google Workspace provisioning bypassed for admin $email: " . $ge->getMessage());
                }
            }
        } else {
            try {
                GoogleWorkspaceService::createUser($email, $firstName, $lastName, '/', $plainPassword);
                Logger::info("[AdminController] Google Workspace account created successfully: $email");

                if ($recoveryEmail) {
                    try {
                        GoogleWorkspaceService::updateRecovery($email, $recoveryEmail, null);
                    } catch (Throwable $re) {
                        Logger::warn("[AdminController] Failed to set recovery email on Google account: " . $re->getMessage());
                    }
                }
            } catch (Throwable $ge) {
                $msg = $ge->getMessage();
                Logger::error("[AdminController] Google Workspace creation failed for $email: " . $msg);
                if (str_contains($msg, 'Entity already exists') || str_contains($msg, 'duplicate')) {
                    Logger::info("[AdminController] User $email already exists in Google Workspace, proceeding to link in DB.");
                } else {
                    Response::error('Google Workspace creation failed: ' . $msg, 400);
                }
            }
        }

        $rightsJson = null;
        $permsJson  = null;
        if ($role === 'ADMIN') {
            if ($viewOnly) {
                $scopedModules = (is_array($allowedModules) && count($allowedModules) > 0) ? $allowedModules : null;
                $rightsJson = json_encode(ConfigService::viewOnlyRights($portalOnly, $expiresAt));
                $permsJson  = json_encode(ConfigService::viewOnlyPermissions($scopedModules));
            } elseif ($portalOnly || $expiresAt !== null) {
                $rightsArr = ['portalOnly' => $portalOnly];
                if ($expiresAt !== null) {
                    $rightsArr['expiresAt'] = $expiresAt;
                }
                $rightsJson = json_encode($rightsArr);
            }
        }

        $id = Database::insert(
            'INSERT INTO `User` (name, email, passwordHash, role, recoveryEmail, referralCode, walletBalance, rights, permissions, createdAt, updatedAt)
             VALUES (:name, :email, :hash, :role, :recEmail, :code, 0, :rights, :perms, :now1, :now2)',
            [
                ':name'     => $name,
                ':email'    => $email,
                ':hash'     => $passwordHash,
                ':role'     => $role,
                ':recEmail' => $recoveryEmail,
                ':code'     => $referralCode,
                ':rights'   => $rightsJson,
                ':perms'    => $permsJson,
                ':now1'     => $now,
                ':now2'     => $now,
            ]
        );

        if ($role === 'USER') {
            Database::insert(
                'INSERT INTO `Workspace` (userId, planId, status, createdAt, updatedAt)
                 VALUES (:uid, 1, \'ACTIVE\', :now1, :now2)',
                [
                    ':uid'  => $id,
                    ':now1' => $now,
                    ':now2' => $now,
                ]
            );
        }

        AuditService::log(
            ($role === 'ADMIN' && $portalOnly) ? 'CREATE_PORTAL_ADMIN' : 'CREATE_USER_AND_GOOGLE_WORKSPACE',
            $req->user['userId'] ?? null,
            $req->ip,
            [
                'userId'     => $id,
                'email'      => $email,
                'role'       => $role,
                'portalOnly' => $portalOnly,
                'viewOnly'   => $viewOnly,
                'expiresAt'  => $expiresAt,
            ]
        );

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if ($user) {
            $decodedR = !empty($user['rights']) ? json_decode((string) $user['rights'], true) : null;
            $decodedP = !empty($user['permissions']) ? json_decode((string) $user['permissions'], true) : null;
            $user['rights']      = is_array($decodedR) ? $decodedR : null;
            $user['permissions'] = is_array($decodedP) ? $decodedP : null;
            $user['portalOnly']  = is_array($decodedR) && !empty($decodedR['portalOnly']);
            $user['viewOnly']    = is_array($decodedR) && !empty($decodedR['viewOnly']);
            $user['expiresAt']   = is_array($decodedR) ? ($decodedR['expiresAt'] ?? null) : null;
        }

        // Dispatch welcome email with login credentials (non-fatal for portal-only accounts)
        try {
            EmailService::sendAccountCreatedEmail(
                $recoveryEmail ?: $email,
                $name,
                $plainPassword,
                $recoveryEmail
            );
        } catch (Throwable $emailErr) {
            Logger::warn('[AdminController] Welcome email failed for ' . $email . ': ' . $emailErr->getMessage());
        }

        Response::json([
            'user'          => $user,
            'plainPassword' => $plainPassword,
            'googleAccount' => ($role === 'ADMIN' && $portalOnly) ? null : $email,
            'message'       => ($role === 'ADMIN' && $portalOnly)
                ? 'Portal-only admin account created successfully.'
                : 'User and Google Workspace account created successfully.',
        ]);
    }

    public function resetUserPassword(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $user = Database::queryOne('SELECT id, email, name, recoveryEmail, role, rights FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user)
            Response::error('User not found', 404);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canGenerateResetLink'])) {
                Response::error('Forbidden: You do not have permission to generate reset links', 403);
            }
        }

        $targetRights = !empty($user['rights']) ? json_decode((string) $user['rights'], true) : [];
        $isPortalOnly = is_array($targetRights) && !empty($targetRights['portalOnly']);

        $token = bin2hex(random_bytes(14));
        $expiresAt = date('Y-m-d H:i:s', strtotime('+24 hours'));
        $now = date('Y-m-d H:i:s');

        Database::insert(
            'INSERT INTO "SecurityLink" (token, userId, role, type, status, expiresAt, createdAt)
             VALUES (:token, :uid, \'USER\', \'PASSWORD_RESET\', \'ACTIVE\', :exp, :now)',
            [':token' => $token, ':uid' => $id, ':exp' => $expiresAt, ':now' => $now]
        );

        $resetLink = SITE_URL . '/reset-password?token=' . $token;

        // Dispatch reset link email (non-fatal)
        try {
            EmailService::sendPasswordResetLinkEmail(
                $user['email'],
                $user['name'] ?? '',
                $resetLink,
                $user['recoveryEmail'] ?? null
            );
        } catch (Throwable $e) {
            Logger::warn('[AdminController] Reset link email failed for ' . $user['email'] . ': ' . $e->getMessage());
        }

        Response::json([
            'plainPassword' => $resetLink,
            'portalOnly'    => $isPortalOnly,
            'message'       => $isPortalOnly
                ? 'Portal password reset link generated (Google Workspace untouched). Valid for 24 hours.'
                : 'Security link generated and emailed to user. Valid for 24 hours.',
        ]);
    }

    public function forceLogoutUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT id, email, role, rights FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canForceLogout'])) {
                Response::error('Forbidden: You do not have permission to force logout users', 403);
            }
        }

        $targetRights = !empty($user['rights']) ? json_decode((string) $user['rights'], true) : [];
        $isPortalOnly = is_array($targetRights) && !empty($targetRights['portalOnly']);

        // Revoke Google Workspace sessions if provisioned and not portal-only
        if (!$isPortalOnly) {
            try {
                if (GoogleWorkspaceService::isProvisioned($user['email'])) {
                    GoogleWorkspaceService::signOutUser($user['email']);
                }
            } catch (Throwable $e) {}
        }

        // Revoke local tokens/sessions
        try {
            Database::execute('DELETE FROM `RefreshToken` WHERE userId = :id', [':id' => $id]);
        } catch (Throwable $e) {}

        AuditService::log('ADMIN_FORCE_LOGOUT', $caller['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
            'portalOnly'   => $isPortalOnly,
        ]);

        Response::json([
            'success' => true,
            'message' => "All active sessions revoked for {$user['email']}",
        ]);
    }

    public function deleteUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id)
            Response::error('User ID required', 400);

        $this->requireRight($req, 'canDeleteGoogleUser', 'Forbidden: You do not have permission to delete Google Workspace accounts');
        $this->requireRight($req, 'canDeleteUser', 'Forbidden: You do not have permission to delete users');

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user)
            Response::error('User not found', 404);

        if ($user['role'] === 'SUPERADMIN')
            Response::error('Cannot delete a SUPERADMIN account', 403);
        if ($user['role'] === 'ADMIN' && $callerRole !== 'SUPERADMIN')
            Response::error('Only SUPERADMIN can delete an ADMIN account', 403);
        if (!empty($user['deletedAt']))
            Response::error('User is already pending deletion', 409);

        $targetRights = !empty($user['rights']) ? json_decode((string) $user['rights'], true) : [];
        $isPortalOnlyAdmin = strtoupper((string) ($user['role'] ?? '')) === 'ADMIN'
            && is_array($targetRights)
            && !empty($targetRights['portalOnly']);

        if ($isPortalOnlyAdmin) {
            try {
                Database::execute(
                    'UPDATE `User` SET isDisabled = 1, deletedAt = NOW(), scheduledGwsDeleteAt = NULL WHERE id = :id',
                    [':id' => $id]
                );
            } catch (Throwable $e) {
                Database::execute(
                    'UPDATE `User` SET isDisabled = 1 WHERE id = :id',
                    [':id' => $id]
                );
            }

            AuditService::log('[Admin] SOFT_DELETE_PORTAL_ADMIN', $req->user['userId'] ?? null, $req->ip, [
                'targetUserId' => $id,
                'email'        => $user['email'],
                'portalOnly'   => true,
            ]);
            Response::json(['success' => true, 'portalOnly' => true, 'scheduledDeleteAt' => null]);
        }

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

        AuditService::log('[Admin] SOFT_DELETE_USER', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId'       => $id,
            'email'              => $user['email'],
            'scheduledGwsDelete' => $schedDate,
        ]);
        Response::json(['success' => true, 'scheduledDeleteAt' => $schedDate]);
    }

    public function reactivateUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id)
            Response::error('User ID required', 400);

        $this->requireRight($req, 'canDeleteGoogleUser', 'Forbidden: You do not have permission to reactivate deleted Google Workspace accounts');
        $this->requireRight($req, 'canDeleteUser', 'Forbidden: You do not have permission to reactivate deleted accounts');

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user)
            Response::error('User not found', 404);
        if (empty($user['deletedAt']))
            Response::error('User is not pending deletion', 400);

        // Enforce 30-day reactivation window
        $deadline = strtotime($user['deletedAt']) + (30 * 86400);
        if (time() > $deadline)
            Response::error('Reactivation window has expired. This account cannot be restored.', 403);

        // Unsuspend Google Workspace account (non-fatal)
        GoogleWorkspaceService::unsuspendUser($user['email']);

        // Re-enable portal account
        Database::execute(
            'UPDATE `User` SET isDisabled = 0, deletedAt = NULL, scheduledGwsDeleteAt = NULL WHERE id = :id',
            [':id' => $id]
        );
        Database::execute(
            "UPDATE `Workspace` SET status = 'ACTIVE' WHERE userId = :id AND status = 'SUSPENDED'",
            [':id' => $id]
        );

        AuditService::log('[Admin] REACTIVATE_USER', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
        ]);
        Response::json(['success' => true]);
    }

    public function sendReactivationLink(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user)           Response::error('User not found', 404);
        if (empty($user['deletedAt'])) Response::error('User is not pending deletion', 400);

        $deadline = strtotime($user['deletedAt']) + (30 * 86400);
        if (time() > $deadline) Response::error('Reactivation window has expired', 403);

        // Invalidate any previous reactivation tokens for this user
        Database::execute(
            "UPDATE `SecurityLink` SET status='EXPIRED' WHERE userId = :uid AND type = 'REACTIVATION' AND status = 'ACTIVE'",
            [':uid' => $id]
        );

        $token     = bin2hex(random_bytes(32));
        $expiresAt = date('Y-m-d H:i:s', min($deadline, strtotime('+30 days')));

        Database::insert(
            "INSERT INTO `SecurityLink` (userId, token, role, type, status, expiresAt, createdAt)
             VALUES (:uid, :tok, 'REACTIVATION', 'REACTIVATION', 'ACTIVE', :exp, NOW())",
            [':uid' => $id, ':tok' => $token, ':exp' => $expiresAt]
        );

        $link      = SITE_URL . '/reactivate?token=' . $token;
        $name      = $user['name'] ?? explode('@', $user['email'])[0];
        $daysLeft  = max(1, ceil(($deadline - time()) / 86400));
        $subject   = "Reactivate your WebMyDrive account";
        $body      = "Hi {$name},\r\n\r\n"
                   . "Your WebMyDrive account is pending deletion. You can reactivate it by paying for your next subscription period.\r\n\r\n"
                   . "Click the link below to restore your account (valid for {$daysLeft} more days):\r\n"
                   . $link . "\r\n\r\n"
                   . "If you did not request this or no longer wish to reactivate, simply ignore this email.\r\n\r\n"
                   . "WebMyDrive Team\r\nsupport@webmydrive.com";
        $headers   = "From: WebMyDrive <support@webmydrive.com>\r\nReply-To: support@webmydrive.com\r\nX-Mailer: PHP/" . PHP_VERSION;

        @mail($user['email'], $subject, $body, $headers);

        AuditService::log('[Admin] SENT_REACTIVATION_LINK', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
            'expiresAt'    => $expiresAt,
        ]);

        Response::json(['success' => true]);
    }

    public function adjustWallet(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $amount = $req->body['amount'] ?? null;
        $reason = trim((string) ($req->body['reason'] ?? 'Manual admin adjustment'));
        $reqType = strtoupper(trim((string) ($req->body['type'] ?? '')));

        if (!is_numeric($amount))
            Response::error('amount must be a number (positive to credit, negative to deduct)', 400);
        $amount = round((float) $amount, 2);

        if ($amount == 0.0) {
            Response::error('amount cannot be zero', 400);
        }

        // Support both signed amount (e.g. -50) and positive amount with type='DEBIT'
        if ($reqType === 'DEBIT' && $amount > 0) {
            $amount = -$amount;
        } elseif ($reqType === 'CREDIT' && $amount < 0) {
            $amount = abs($amount);
        }

        $now = date('Y-m-d H:i:s');
        $creditExpiry = $amount > 0 ? date('Y-m-d H:i:s', strtotime('+24 months')) : null;

        Database::beginTransaction();
        try {
            $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id FOR UPDATE', [':id' => $id]);
            if (!$user) {
                Database::rollback();
                Response::error('User not found', 404);
            }

            $currentBal = (float) $user['walletBalance'];
            $newBalance = round($currentBal + $amount, 2);
            if ($newBalance < 0) {
                Database::rollback();
                Response::error("Deduction of ₹" . abs($amount) . " would result in negative balance (current: ₹{$currentBal})", 400);
            }

            $type = $amount > 0 ? 'CREDIT' : 'DEBIT';
            $desc = ($amount > 0 ? 'Admin credit: ' : 'Admin debit: ') . ($reason ?: 'Manual adjustment');

            Database::insert(
                "INSERT INTO `WalletTransaction`
                 (userId, amount, type, source, description, orderId, expires_at, createdAt)
                 VALUES (:uid, :amt, :type, 'ADMIN', :desc, NULL, :exp, :now)",
                [
                    ':uid'  => $id,
                    ':amt'  => abs($amount),
                    ':type' => $type,
                    ':desc' => $desc,
                    ':exp'  => $creditExpiry,
                    ':now'  => $now,
                ]
            );

            Database::execute(
                'UPDATE `User` SET walletBalance = :bal, updatedAt = :now WHERE id = :id',
                [':bal' => $newBalance, ':now' => $now, ':id' => $id]
            );

            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Logger::error('[adjustWallet] failed: ' . $e->getMessage());
            Response::error('Failed to adjust wallet balance: ' . $e->getMessage(), 500);
        }

        AuditService::log('ADMIN_WALLET_ADJUST', $req->user['userId'] ?? null, $req->ip, [
            'userId'     => $id,
            'email'      => $user['email'],
            'amount'     => $amount,
            'newBalance' => $newBalance,
            'reason'     => $reason,
        ]);

        Response::json([
            'success'    => true,
            'newBalance' => $newBalance,
            'message'    => 'Wallet ' . ($amount >= 0 ? 'credited' : 'debited') . " ₹" . abs($amount),
        ]);
    }

    public function toggleUserStatus(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $this->requireRight($req, 'canSuspendGoogleUser', 'Forbidden: You do not have permission to suspend/unsuspend Google Workspace accounts');
        $this->requireRight($req, 'canSuspendUser', 'Forbidden: You do not have permission to suspend/unsuspend users');

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user)
            Response::error('User not found', 404);
        if ($user['role'] === 'SUPERADMIN')
            Response::error('Cannot disable a SUPERADMIN account', 403);
        $callerRole = strtoupper($req->user['role'] ?? '');
        if ($user['role'] === 'ADMIN' && $callerRole !== 'SUPERADMIN')
            Response::error('Only SUPERADMIN can suspend or enable an ADMIN account', 403);

        $newStatus = !(bool) $user['isDisabled'];
        
        $googleNote = null;
        if ($newStatus) { // Disabling/Suspending
            $gwsResult = GoogleWorkspaceService::suspendUser($user['email']);
            if (!$gwsResult) $googleNote = 'Failed to sync suspension to Google Workspace';
        } else { // Enabling/Unsuspending
            $gwsResult = GoogleWorkspaceService::unsuspendUser($user['email']);
            if (!$gwsResult) $googleNote = 'Failed to sync unsuspension to Google Workspace';
        }

        Database::execute(
            'UPDATE `User` SET isDisabled = :s, updatedAt = :now WHERE id = :id',
            [':s' => (int) $newStatus, ':now' => date('Y-m-d H:i:s'), ':id' => $id]
        );
        
        // Also update Workspace status if relevant
        $wsStatus = $newStatus ? 'SUSPENDED' : 'ACTIVE';
        Database::execute(
            'UPDATE `Workspace` SET status = :s WHERE userId = :id',
            [':s' => $wsStatus, ':id' => $id]
        );

        $action = $newStatus ? 'ADMIN_USER_DISABLED' : 'ADMIN_USER_ENABLED';
        AuditService::log($action, $req->user['userId'] ?? null, $req->ip, ['email' => $user['email']]);

        Response::json([
            'success' => true,
            'isDisabled' => $newStatus,
            'googleNote' => $googleNote,
            'message' => 'Account ' . ($newStatus ? 'suspended' : 'enabled'),
        ]);
    }

    public function updateUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canEditProfile'])) {
                Response::error('Forbidden: You do not have permission to edit user profiles', 403);
            }
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $firstName = trim((string) ($req->body['firstName'] ?? ''));
        $lastName  = trim((string) ($req->body['lastName']  ?? ''));
        $fullName  = trim((string) ($req->body['name'] ?? "$firstName $lastName"));
        if (!$fullName && ($firstName || $lastName)) {
            $fullName = trim("$firstName $lastName");
        }
        $phone         = trim((string) ($req->body['phone'] ?? '')) ?: null;
        $recoveryEmail = trim((string) ($req->body['recoveryEmail'] ?? '')) ?: null;
        $recoveryPhone = trim((string) ($req->body['recoveryPhone'] ?? '')) ?: null;

        if ($recoveryEmail && !filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid recovery email address format', 400);
        }

        $planId      = !empty($req->body['planId']) ? (int) $req->body['planId'] : null;
        $renewalDate = !empty($req->body['renewalDate']) ? date('Y-m-d H:i:s', strtotime((string)$req->body['renewalDate'])) : null;
        $customPass  = trim((string) ($req->body['password'] ?? ''));
        $status      = isset($req->body['status']) ? (strtoupper(trim((string)$req->body['status'])) === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE') : null;
        if ($status === 'SUSPENDED') {
            $callerRole = strtoupper($req->user['role'] ?? '');
            if ($callerRole !== 'SUPERADMIN') {
                Response::error('Forbidden: Only SUPERADMIN can change status to SUSPENDED', 403);
            }
            if (strtoupper($user['role'] ?? '') === 'SUPERADMIN') {
                Response::error('Cannot suspend a SUPERADMIN account', 403);
            }
        }

        $now = date('Y-m-d H:i:s');
        $userUpdateSql = 'UPDATE `User` SET name = :name, phone = :phone, recoveryEmail = :re, recoveryPhone = :rp, updatedAt = :now';
        $userParams = [
            ':name'  => $fullName ?: $user['name'],
            ':phone' => $phone,
            ':re'    => $recoveryEmail,
            ':rp'    => $recoveryPhone,
            ':now'   => $now,
            ':id'    => $id,
        ];

        if ($status !== null) {
            $userUpdateSql .= ', isDisabled = :dis';
            $userParams[':dis'] = ($status === 'SUSPENDED') ? 1 : 0;
        }

        if ($customPass !== '' && strlen($customPass) >= 6) {
            $userUpdateSql .= ', passwordHash = :pass';
            $userParams[':pass'] = password_hash($customPass, PASSWORD_BCRYPT);
        }

        if ($planId) {
            $planRow = Database::queryOne('SELECT storageGB FROM `Plan` WHERE id = :pid', [':pid' => $planId]);
            if ($planRow && (int)$planRow['storageGB'] > 0) {
                $userUpdateSql .= ', storageLimit = :slim';
                $userParams[':slim'] = (int)$planRow['storageGB'] * 1024 * 1024 * 1024;
            }
        }

        $userUpdateSql .= ' WHERE id = :id';
        Database::execute($userUpdateSql, $userParams);

        // Update Workspace (planId, renewalDate, status)
        $ws = Database::queryOne('SELECT id FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1', [':uid' => $id]);
        if ($ws) {
            $wsSql = 'UPDATE `Workspace` SET updatedAt = :now';
            $wsParams = [':now' => $now, ':wid' => $ws['id']];
            if ($planId) {
                $wsSql .= ', planId = :pid';
                $wsParams[':pid'] = $planId;
            }
            if ($renewalDate) {
                $wsSql .= ', renewalDate = :rd';
                $wsParams[':rd'] = $renewalDate;
            }
            if ($status !== null) {
                $wsSql .= ', status = :st';
                $wsParams[':st'] = $status;
            }
            $wsSql .= ' WHERE id = :wid';
            Database::execute($wsSql, $wsParams);
        }

        // Sync to ExistingUser record if exists
        $eu = Database::queryOne('SELECT id FROM `ExistingUser` WHERE linkedUserId = :uid OR username = :em', [':uid' => $id, ':em' => $user['email']]);
        if ($eu) {
            $euSql = 'UPDATE `ExistingUser` SET recoveryEmail = :re, recoveryPhone = :rp, updatedAt = :now';
            $euParams = [':re' => $recoveryEmail, ':rp' => $recoveryPhone, ':now' => $now, ':euid' => $eu['id']];
            if ($firstName || $lastName) {
                $euSql .= ', firstName = :fn, lastName = :ln';
                $euParams[':fn'] = $firstName ?: explode('@', $user['email'])[0];
                $euParams[':ln'] = $lastName;
            }
            if ($planId) {
                $euSql .= ', activePlanId = :pid';
                $euParams[':pid'] = $planId;
            }
            if ($status !== null) {
                $euSql .= ', status = :st';
                $euParams[':st'] = $status;
            }
            $euSql .= ' WHERE id = :euid';
            Database::execute($euSql, $euParams);
        }

        // Sync to Google Workspace if provisioned
        $wsEmail = $user['email'];
        $googleSynced = false;
        if (GoogleWorkspaceService::isProvisioned($wsEmail)) {
            if ($firstName || $lastName) {
                GoogleWorkspaceService::updateName($wsEmail, $firstName ?: explode('@', $wsEmail)[0], $lastName);
            }
            if ($phone) {
                GoogleWorkspaceService::updatePhone($wsEmail, $phone);
            }
            if ($recoveryEmail || $recoveryPhone) {
                GoogleWorkspaceService::updateRecovery($wsEmail, $recoveryEmail, $recoveryPhone);
            }
            if ($customPass !== '' && strlen($customPass) >= 8) {
                GoogleWorkspaceService::updatePassword($wsEmail, $customPass);
            }
            if ($status !== null) {
                if ($status === 'SUSPENDED') {
                    GoogleWorkspaceService::suspendUser($wsEmail);
                } else {
                    GoogleWorkspaceService::unsuspendUser($wsEmail);
                }
            }
            $googleSynced = true;
        }

        AuditService::log('ADMIN_USER_UPDATED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
            'name'         => $fullName,
            'planId'       => $planId,
            'status'       => $status,
            'passwordReset'=> $customPass !== '',
            'googleSynced' => $googleSynced,
        ]);

        $updated = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        Response::json([
            'success'      => true,
            'user'         => $updated,
            'googleSynced' => $googleSynced,
            'message'      => 'User updated successfully',
        ]);
    }

    /** Update only Workspace.renewalDate (Renewals Due column inline edit). */
    public function updateUserRenewalDate(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions((int)$caller['userId'], $callerRole);
            $canRenewals = isset($callerPerms['renewals']) && in_array($callerPerms['renewals'], ['edit', 'full'], true);
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (!$canRenewals && empty($callerRights['canEditProfile'])) {
                Response::error('Forbidden: You do not have permission to edit renewal dates', 403);
            }
        }

        $user = Database::queryOne('SELECT id, email, name FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $raw = trim((string) ($req->body['renewalDate'] ?? ''));
        if ($raw === '') {
            Response::error('Renewal date is required', 400);
        }
        $ts = strtotime($raw);
        if ($ts === false) {
            Response::error('Invalid renewal date', 400);
        }
        $renewalDate = date('Y-m-d H:i:s', $ts);
        $now = date('Y-m-d H:i:s');

        $ws = Database::queryOne(
            'SELECT id FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $id]
        );
        if ($ws) {
            Database::execute(
                'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :wid',
                [':rd' => $renewalDate, ':now' => $now, ':wid' => $ws['id']]
            );
        } else {
            Database::insert(
                'INSERT INTO `Workspace` (userId, status, renewalDate, createdAt, updatedAt)
                 VALUES (:uid, \'ACTIVE\', :rd, :now1, :now2)',
                [':uid' => $id, ':rd' => $renewalDate, ':now1' => $now, ':now2' => $now]
            );
        }

        AuditService::log('ADMIN_RENEWAL_DATE_UPDATED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
            'renewalDate'  => $renewalDate,
        ]);

        $daysUntil = (int) round(($ts - time()) / 86400);
        Response::json([
            'success'          => true,
            'renewalDate'      => $renewalDate,
            'daysUntilRenewal' => $daysUntil,
            'isOverdue'        => $daysUntil < 0,
            'message'          => 'Renewal Due updated',
        ]);
    }

    public function toggleManagementAccess(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT id, email, hasAdminAccess FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $enabled = isset($req->body['enabled']) ? (bool) $req->body['enabled'] : !(bool) $user['hasAdminAccess'];

        Database::execute(
            'UPDATE `User` SET hasAdminAccess = :val WHERE id = :id',
            [':val' => $enabled ? 1 : 0, ':id' => $id]
        );

        AuditService::log('ADMIN_MANAGEMENT_ACCESS_TOGGLED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId'   => $id,
            'email'          => $user['email'],
            'hasAdminAccess' => $enabled,
        ]);

        Response::json([
            'success'        => true,
            'userId'         => $id,
            'hasAdminAccess' => $enabled,
            'message'        => $enabled ? 'Management access granted to user portal' : 'Management access revoked',
        ]);
    }

    public function getUserRights(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT id, name, email, role, rights, permissions, hasAdminAccess FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $customRights = !empty($user['rights']) ? json_decode($user['rights'], true) : null;
        $customPerms  = !empty($user['permissions']) ? json_decode($user['permissions'], true) : null;

        Response::json([
            'userId'            => (int) $user['id'],
            'name'              => $user['name'],
            'email'             => $user['email'],
            'role'              => $user['role'],
            'customRights'      => $customRights,
            'customPermissions' => $customPerms,
            'effectiveRights'   => ConfigService::getEffectiveUserRights((int)$user['id'], (string)$user['role']),
            'effectivePerms'    => ConfigService::getEffectiveRolePermissions((int)$user['id'], (string)$user['role']),
        ]);
    }

    public function updateUserRights(Request $req): void
    {
        $caller = $req->user;
        if (strtoupper($caller['role'] ?? '') !== 'SUPERADMIN') {
            Response::error('Only SUPERADMIN can configure admin rights and permissions', 403);
        }

        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT id, email, role FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $rights = null;
        if (isset($req->body['rights'])) {
            $rights = is_array($req->body['rights']) ? json_encode($req->body['rights']) : null;
        }

        $permissions = null;
        if (isset($req->body['permissions'])) {
            $permissions = is_array($req->body['permissions']) ? json_encode($req->body['permissions']) : null;
        }

        $updates = [];
        $params  = [':id' => $id];

        if (array_key_exists('rights', $req->body)) {
            $updates[] = '`rights` = :r';
            $params[':r'] = $rights;
        }
        if (array_key_exists('permissions', $req->body)) {
            $updates[] = '`permissions` = :p';
            $params[':p'] = $permissions;
        }

        if (!empty($updates)) {
            Database::execute(
                'UPDATE `User` SET ' . implode(', ', $updates) . ' WHERE id = :id',
                $params
            );
        }

        AuditService::log('ADMIN_RIGHTS_PERMISSIONS_UPDATED', $caller['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
            'hasRights'    => !empty($rights),
            'hasPerms'     => !empty($permissions),
        ]);

        Response::json([
            'success'          => true,
            'userId'           => $id,
            'customRights'     => $rights ? json_decode($rights, true) : null,
            'customPermissions'=> $permissions ? json_decode($permissions, true) : null,
            'effectiveRights'  => ConfigService::getEffectiveUserRights($id, (string)$user['role']),
            'effectivePerms'   => ConfigService::getEffectiveRolePermissions($id, (string)$user['role']),
            'message'          => 'Admin rights and permissions updated successfully',
        ]);
    }

    public function renameUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canRenameId'])) {
                Response::error('Forbidden: You do not have permission to rename user IDs', 403);
            }
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);
        if ($user['role'] === 'SUPERADMIN') Response::error('Cannot rename a SUPERADMIN account', 403);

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

        // Update database records
        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `User` SET email = :newEmail1, displayEmail = :newEmail2, updatedAt = :now WHERE id = :id',
            [':newEmail1' => $newEmail, ':newEmail2' => $newEmail, ':now' => $now, ':id' => $id]
        );

        // Update ExistingUser if linked
        Database::execute(
            'UPDATE `ExistingUser` SET username = :newEmail, updatedAt = :now WHERE linkedUserId = :id OR username = :oldEmail',
            [':newEmail' => $newEmail, ':oldEmail' => $oldEmail, ':now' => $now, ':id' => $id]
        );

        // Record old email as an alias in UserAlias if it was provisioned
        try {
            $aliasExists = Database::queryOne('SELECT id FROM `UserAlias` WHERE aliasEmail = :a', [':a' => $oldEmail]);
            if (!$aliasExists) {
                Database::insert(
                    'INSERT INTO `UserAlias` (userId, aliasEmail, createdAt, updatedAt) VALUES (:uid, :a, :now1, :now2)',
                    [':uid' => $id, ':a' => $oldEmail, ':now1' => $now, ':now2' => $now]
                );
            }
        } catch (Throwable $ignore) {}

        AuditService::log('ADMIN_USER_RENAMED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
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
            'message'      => "Account ID successfully renamed to $newEmail",
        ]);
    }

    public function changeUserPassword(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canSetNewPassword'])) {
                Response::error('Forbidden: You do not have permission to change user passwords', 403);
            }
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $targetRole = strtoupper((string) ($user['role'] ?? 'USER'));
        if (in_array($targetRole, ['ADMIN', 'SUPERADMIN'], true) && $callerRole !== 'SUPERADMIN') {
            Response::error('Forbidden: Only a SUPERADMIN can change administrator passwords', 403);
        }

        $newPassword  = (string) ($req->body['password'] ?? '');
        $requireReset = !empty($req->body['requireReset']);

        if (strlen($newPassword) < 8) {
            Response::error('Password must be at least 8 characters', 400);
        }

        $now = date('Y-m-d H:i:s');
        $hash = password_hash($newPassword, PASSWORD_BCRYPT);

        Database::execute(
            'UPDATE `User` SET passwordHash = :h, passwordResetRequired = :req, first_login = 0, updatedAt = :now WHERE id = :id',
            [':h' => $hash, ':req' => $requireReset ? 1 : 0, ':now' => $now, ':id' => $id]
        );

        // Sync to linked distributor row if same email exists
        try {
            Database::execute(
                'UPDATE `Distributor` SET passwordHash = :h, updatedAt = :now WHERE email = :e',
                [':h' => $hash, ':now' => $now, ':e' => $user['email']]
            );
        } catch (Throwable $e) {}

        // Sync to Google Workspace (skip for portal-only admins)
        $targetRights = !empty($user['rights']) ? json_decode((string) $user['rights'], true) : [];
        $isPortalOnly = is_array($targetRights) && !empty($targetRights['portalOnly']);
        $googleSynced = false;
        if (!$isPortalOnly) {
            try {
                if (GoogleWorkspaceService::isProvisioned($user['email'])) {
                    $googleSynced = GoogleWorkspaceService::updatePassword($user['email'], $newPassword);
                }
            } catch (Throwable $e) {
                Logger::error('[GWS] changeUserPassword sync failed: ' . $e->getMessage());
            }
        }

        AuditService::log('ADMIN_PASSWORD_CHANGED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'email'        => $user['email'],
            'googleSynced' => $googleSynced,
        ]);

        // Send email notification to user if possible
        try {
            EmailService::sendPasswordChangedEmail(
                $user['email'],
                $user['name'] ?? '',
                $newPassword,
                $user['recoveryEmail'] ?? null
            );
        } catch (Throwable $e) {}

        Response::json([
            'success'      => true,
            'googleSynced' => $googleSynced,
            'message'      => 'Password updated successfully and notification sent to user',
        ]);
    }

    public function suspendUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $this->requireRight($req, 'canSuspendGoogleUser', 'Forbidden: You do not have permission to suspend Google Workspace accounts');
        $this->requireRight($req, 'canSuspendUser', 'Forbidden: You do not have permission to suspend accounts');

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);
        if ($user['role'] === 'SUPERADMIN') Response::error('Cannot suspend a SUPERADMIN account', 403);
        if ($user['role'] === 'ADMIN' && $callerRole !== 'SUPERADMIN') Response::error('Only SUPERADMIN can suspend an ADMIN account', 403);

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `User` SET isDisabled = 1, updatedAt = :now WHERE id = :id',
            [':now' => $now, ':id' => $id]
        );
        Database::execute(
            "UPDATE \"Workspace\" SET status = 'SUSPENDED' WHERE userId = :id",
            [':id' => $id]
        );

        $googleSuspended = false;
        if (GoogleWorkspaceService::isProvisioned($user['email'])) {
            $googleSuspended = GoogleWorkspaceService::suspendUser($user['email']);
        }

        AuditService::log('ADMIN_USER_SUSPENDED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId'    => $id,
            'email'           => $user['email'],
            'googleSuspended' => $googleSuspended,
        ]);

        Response::json([
            'success'         => true,
            'isDisabled'      => true,
            'status'          => 'SUSPENDED',
            'googleSuspended' => $googleSuspended,
            'message'         => 'Account has been suspended',
        ]);
    }

    public function unsuspendUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $this->requireRight($req, 'canSuspendGoogleUser', 'Forbidden: You do not have permission to restore Google Workspace accounts');
        $this->requireRight($req, 'canSuspendUser', 'Forbidden: You do not have permission to restore users');

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `User` SET isDisabled = 0, updatedAt = :now WHERE id = :id',
            [':now' => $now, ':id' => $id]
        );
        Database::execute(
            "UPDATE \"Workspace\" SET status = 'ACTIVE' WHERE userId = :id AND status = 'SUSPENDED'",
            [':id' => $id]
        );

        $googleUnsuspended = false;
        if (GoogleWorkspaceService::isProvisioned($user['email'])) {
            $googleUnsuspended = GoogleWorkspaceService::unsuspendUser($user['email']);
        }

        AuditService::log('ADMIN_USER_UNSUSPENDED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId'      => $id,
            'email'             => $user['email'],
            'googleUnsuspended' => $googleUnsuspended,
        ]);

        Response::json([
            'success'           => true,
            'isDisabled'        => false,
            'status'            => 'ACTIVE',
            'googleUnsuspended' => $googleUnsuspended,
            'message'           => 'Account has been restored and unsuspended',
        ]);
    }

    public function getUserAliases(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        // Ensure table exists
        Database::execute(
            'CREATE TABLE IF NOT EXISTS `UserAlias` (
                id INT AUTO_INCREMENT PRIMARY KEY,
                userId INT NOT NULL,
                aliasEmail VARCHAR(255) NOT NULL UNIQUE,
                createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (userId) REFERENCES `User`(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
        );

        $dbAliases = Database::query(
            'SELECT * FROM `UserAlias` WHERE userId = :id ORDER BY createdAt DESC',
            [':id' => $id]
        );

        // Fetch Google Workspace live aliases if provisioned
        if (GoogleWorkspaceService::isProvisioned($user['email'])) {
            $googleAliases = GoogleWorkspaceService::listUserAliases($user['email']);
            $dbSet = array_column($dbAliases, 'aliasEmail');
            $now = date('Y-m-d H:i:s');
            foreach ($googleAliases as $gAlias) {
                if (!in_array($gAlias, $dbSet, true)) {
                    try {
                        $aid = Database::insert(
                            'INSERT INTO `UserAlias` (userId, aliasEmail, createdAt, updatedAt) VALUES (:uid, :a, :now1, :now2)',
                            [':uid' => $id, ':a' => $gAlias, ':now1' => $now, ':now2' => $now]
                        );
                        $dbAliases[] = [
                            'id'         => $aid,
                            'userId'     => $id,
                            'aliasEmail' => $gAlias,
                            'createdAt'  => $now,
                            'updatedAt'  => $now,
                        ];
                    } catch (Throwable $e) {}
                }
            }
        }

        Response::json([
            'primaryEmail' => $user['email'],
            'aliases'      => $dbAliases,
        ]);
    }

    public function createUserAlias(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('User ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageAliases'])) {
                Response::error('Forbidden: You do not have permission to manage aliases', 403);
            }
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $aliasEmail = strtolower(trim((string) ($req->body['aliasEmail'] ?? '')));
        if (!$aliasEmail || !filter_var($aliasEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid alias email address is required', 400);
        }

        if ($aliasEmail === strtolower(trim($user['email']))) {
            Response::error('Alias cannot be identical to the primary email address', 400);
        }

        // Check conflicts
        $existingInAliases = Database::queryOne('SELECT id FROM `UserAlias` WHERE aliasEmail = :a', [':a' => $aliasEmail]);
        if ($existingInAliases) {
            Response::error('This alias is already registered', 409);
        }

        $existingInUsers = Database::queryOne('SELECT id FROM `User` WHERE email = :e OR displayEmail = :e', [':e' => $aliasEmail]);
        if ($existingInUsers) {
            Response::error('This email is already the primary address of an account', 409);
        }

        // Add to Google Workspace
        $googleRes = GoogleWorkspaceService::addUserAlias($user['email'], $aliasEmail);

        $now = date('Y-m-d H:i:s');
        $aid = Database::insert(
            'INSERT INTO `UserAlias` (userId, aliasEmail, createdAt, updatedAt) VALUES (:uid, :a, :now1, :now2)',
            [':uid' => $id, ':a' => $aliasEmail, ':now1' => $now, ':now2' => $now]
        );

        AuditService::log('ADMIN_USER_ALIAS_CREATED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'primaryEmail' => $user['email'],
            'aliasEmail'   => $aliasEmail,
            'googleStatus' => $googleRes,
        ]);

        Response::json([
            'success'      => true,
            'alias'        => [
                'id'         => $aid,
                'userId'     => $id,
                'aliasEmail' => $aliasEmail,
                'createdAt'  => $now,
            ],
            'googleSynced' => (bool) ($googleRes['success'] ?? false),
            'message'      => "Alias $aliasEmail created successfully",
        ]);
    }

    public function updateUserAlias(Request $req): void
    {
        $id      = (int) ($req->params['id'] ?? 0);
        $aliasId = (int) ($req->params['aliasId'] ?? 0);
        if (!$id || !$aliasId) Response::error('User ID and Alias ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageAliases'])) {
                Response::error('Forbidden: You do not have permission to manage aliases', 403);
            }
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $existingAlias = Database::queryOne('SELECT * FROM `UserAlias` WHERE id = :aid AND userId = :uid', [':aid' => $aliasId, ':uid' => $id]);
        if (!$existingAlias) Response::error('Alias not found', 404);

        $newAliasEmail = strtolower(trim((string) ($req->body['newAliasEmail'] ?? '')));
        if (!$newAliasEmail || !filter_var($newAliasEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid new alias email address is required', 400);
        }

        $oldAliasEmail = $existingAlias['aliasEmail'];
        if ($newAliasEmail === $oldAliasEmail) {
            Response::json(['success' => true, 'alias' => $existingAlias, 'message' => 'No change detected']);
            return;
        }

        // Check conflict
        $conflict = Database::queryOne('SELECT id FROM `UserAlias` WHERE aliasEmail = :a AND id != :aid', [':a' => $newAliasEmail, ':aid' => $aliasId]);
        if ($conflict) Response::error('This alias is already taken by another account', 409);

        // Update in Google Workspace (delete old, add new)
        $googleAddRes = ['success' => false];
        if (GoogleWorkspaceService::isProvisioned($user['email'])) {
            GoogleWorkspaceService::deleteUserAlias($user['email'], $oldAliasEmail);
            $googleAddRes = GoogleWorkspaceService::addUserAlias($user['email'], $newAliasEmail);
        }

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `UserAlias` SET aliasEmail = :a, updatedAt = :now WHERE id = :aid',
            [':a' => $newAliasEmail, ':now' => $now, ':aid' => $aliasId]
        );

        AuditService::log('ADMIN_USER_ALIAS_UPDATED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId'  => $id,
            'primaryEmail'  => $user['email'],
            'oldAliasEmail' => $oldAliasEmail,
            'newAliasEmail' => $newAliasEmail,
        ]);

        Response::json([
            'success'      => true,
            'alias'        => [
                'id'         => $aliasId,
                'userId'     => $id,
                'aliasEmail' => $newAliasEmail,
                'updatedAt'  => $now,
            ],
            'googleSynced' => (bool) ($googleAddRes['success'] ?? false),
            'message'      => "Alias updated to $newAliasEmail",
        ]);
    }

    public function deleteUserAlias(Request $req): void
    {
        $id      = (int) ($req->params['id'] ?? 0);
        $aliasId = (int) ($req->params['aliasId'] ?? 0);
        if (!$id || !$aliasId) Response::error('User ID and Alias ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageAliases'])) {
                Response::error('Forbidden: You do not have permission to manage aliases', 403);
            }
        }

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $id]);
        if (!$user) Response::error('User not found', 404);

        $alias = Database::queryOne('SELECT * FROM `UserAlias` WHERE id = :aid AND userId = :uid', [':aid' => $aliasId, ':uid' => $id]);
        if (!$alias) Response::error('Alias not found', 404);

        // Remove from Google Workspace
        if (GoogleWorkspaceService::isProvisioned($user['email'])) {
            GoogleWorkspaceService::deleteUserAlias($user['email'], $alias['aliasEmail']);
        }

        Database::execute('DELETE FROM `UserAlias` WHERE id = :aid', [':aid' => $aliasId]);

        AuditService::log('ADMIN_USER_ALIAS_DELETED', $req->user['userId'] ?? null, $req->ip, [
            'targetUserId' => $id,
            'primaryEmail' => $user['email'],
            'aliasEmail'   => $alias['aliasEmail'],
        ]);

        Response::json([
            'success' => true,
            'message' => "Alias {$alias['aliasEmail']} deleted successfully",
        ]);
    }

    public function exportUserAliases(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $where = '1=1';
        $params = [];
        if ($id) {
            $where .= ' AND a.userId = :uid';
            $params[':uid'] = $id;
        }

        $rows = Database::query(
            "SELECT a.id, a.userId, u.name, u.email AS primaryEmail, a.aliasEmail, a.createdAt
             FROM \"UserAlias\" a
             JOIN \"User\" u ON u.id = a.userId
             WHERE $where
             ORDER BY u.email ASC, a.createdAt DESC",
            $params
        );

        $filename = $id ? "user_{$id}_aliases.csv" : "all_user_aliases.csv";
        header('Content-Type: text/csv; charset=utf-8');
        header("Content-Disposition: attachment; filename=\"$filename\"");

        $out = fopen('php://output', 'w');
        fputcsv($out, ['Alias ID', 'User ID', 'Name', 'Primary Email', 'Alias Email', 'Created At']);
        foreach ($rows as $r) {
            fputcsv($out, [
                $r['id'],
                $r['userId'],
                $r['name'] ?? '',
                $r['primaryEmail'],
                $r['aliasEmail'],
                $r['createdAt'],
            ]);
        }
        fclose($out);
        exit;
    }

    // ── Orders ────────────────────────────────────────────────────────────────


    public function getOrders(Request $req): void
    {
        $page = max(1, (int) ($req->query['page'] ?? 1));
        $limit = min(100, (int) ($req->query['limit'] ?? 20));
        $status = (string) ($req->query['status'] ?? '');
        $skip = ($page - 1) * $limit;

        $search = trim((string) ($req->query['search'] ?? ''));

        $where = '1=1';
        $params = [];
        if ($status) {
            $where .= ' AND o.status = :status';
            $params[':status'] = $status;
        }

        if ($search !== '') {
            $where .= ' AND (u.email LIKE :s1 OR u.name LIKE :s2 OR o.gatewayTxId LIKE :s3 OR o.id LIKE :s4 OR o.status LIKE :s5 OR o.amount LIKE :s6)';
            $params[':s1'] = "%$search%";
            $params[':s2'] = "%$search%";
            $params[':s3'] = "%$search%";
            $params[':s4'] = "%$search%";
            $params[':s5'] = "%$search%";
            $params[':s6'] = "%$search%";
        }

        $total = (int) Database::scalar(
            "SELECT COUNT(*) FROM `Order` o
             LEFT JOIN `User` u ON u.id = o.userId
             WHERE $where",
            $params
        );

        // Alias user cols as u_* so o.* (which includes o.userId) is never overwritten by a NULL join.
        // PendingCheckout recovers name/email when the User row was deleted (legacy orders).
        // Pull only safe checkout fields — never full checkoutMeta (contains password hashes).
        $orders = Database::query(
            "SELECT o.*,
                    u.id AS u_id, u.name AS u_name, u.email AS u_email, u.displayEmail AS u_displayEmail,
                    p.name AS planName,
                    pc.customerName AS pc_name, pc.customerEmail AS pc_email,
                    JSON_UNQUOTE(JSON_EXTRACT(pc.checkoutMeta, '$.username')) AS pc_username,
                    JSON_UNQUOTE(JSON_EXTRACT(pc.checkoutMeta, '$.firstName')) AS pc_firstName,
                    JSON_UNQUOTE(JSON_EXTRACT(pc.checkoutMeta, '$.lastName')) AS pc_lastName
             FROM `Order` o
             LEFT JOIN `User` u ON u.id = o.userId
             LEFT JOIN `Plan` p ON p.id = o.planId
             LEFT JOIN `PendingCheckout` pc ON pc.referenceNumber = o.gatewayTxId
             WHERE $where
             ORDER BY o.createdAt DESC
             LIMIT :lim OFFSET :off",
            array_merge($params, [':lim' => $limit, ':off' => $skip])
        );

        Response::json([
            'orders' => array_map(function ($o) {
                $userId = (int) ($o['u_id'] ?? $o['userId'] ?? 0);
                $email = trim((string) (
                    $o['u_email']
                    ?: ($o['u_displayEmail'] ?? '')
                    ?: ($o['pc_username'] ?? '')
                    ?: ($o['pc_email'] ?? '')
                ));
                $name = trim((string) (
                    $o['u_name']
                    ?: ($o['pc_name'] ?? '')
                    ?: trim(($o['pc_firstName'] ?? '') . ' ' . ($o['pc_lastName'] ?? ''))
                ));
                return [
                    'id'          => (int) $o['id'],
                    'userId'      => $userId,
                    'amount'      => (float) $o['amount'],
                    'currency'    => $o['currency'],
                    'status'      => $o['status'],
                    'gatewayTxId' => $o['gatewayTxId'],
                    'createdAt'   => $o['createdAt'],
                    'planName'    => $o['planName'] ?? null,
                    'user'        => [
                        'id'    => $userId,
                        'name'  => $name !== '' ? $name : null,
                        'email' => $email !== '' ? $email : null,
                    ],
                ];
            }, $orders),
            'total' => $total,
            'page' => $page,
            'totalPages' => (int) ceil($total / $limit),
        ]);
    }

    // ── Distributors ──────────────────────────────────────────────────────────

    public function getDistributorDetail(Request $req): void
    {
        $distId = (int) ($req->params['id'] ?? 0);

        $customers = Database::query(
            'SELECT u.id, u.name, u.email, p.name AS plan, w.status, u.createdAt AS joinedAt
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.distributorId = :did
             ORDER BY u.createdAt DESC
             LIMIT 200',
            [':did' => $distId]
        );

        $walletTxs = Database::query(
            'SELECT id, amount, type, description, createdAt
             FROM `DistributorWalletTx`
             WHERE distributorId = :did
             ORDER BY createdAt DESC
             LIMIT 100',
            [':did' => $distId]
        );

        $promoCodes = Database::query(
            'SELECT pc.code, pc.status,
                    (SELECT COUNT(*) FROM `Order` o WHERE o.promoCode = pc.code AND o.status = \'PAID\') AS redemptions
             FROM `DistributorPromoCode` dpc
             JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
             WHERE dpc.distributorId = :did
             ORDER BY dpc.assignedAt DESC',
            [':did' => $distId]
        );

        Response::json([
            'customers'  => $customers ?? [],
            'walletTxs'  => $walletTxs ?? [],
            'promoCodes' => $promoCodes ?? [],
        ]);
    }

    public function getDistributorPortal(Request $req): void
    {
        $distId = (int) ($req->params['id'] ?? 0);
        $page   = strtolower((string) ($req->query['page'] ?? 'dashboard'));

        $dist = Database::queryOne('SELECT * FROM `Distributor` WHERE id = :id', [':id' => $distId]);
        if (!$dist) Response::error('Distributor not found', 404);

        switch ($page) {
            case 'dashboard':
                $custCount   = (int) (Database::scalar('SELECT COUNT(*) FROM `User` WHERE distributorId = :id', [':id' => $distId]) ?? 0);
                $commission  = (float) (Database::scalar('SELECT COALESCE(SUM(commissionEarned),0) FROM `DistributorSale` WHERE distributorId = :id', [':id' => $distId]) ?? 0);
                $config      = ConfigService::getDistributorConfig();
                $promoRow    = Database::queryOne(
                    'SELECT pc.code FROM `DistributorPromoCode` dpc
                     JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
                     WHERE dpc.distributorId = :id AND dpc.isActive = 1 LIMIT 1',
                    [':id' => $distId]
                );
                $history = DistributorService::getSalesHistory($distId);
                $pending = (float) (Database::scalar(
                    'SELECT COALESCE(SUM(ABS(amount)),0) FROM `DistributorWalletTx` WHERE distributorId = :id AND type = \'PAYOUT\' AND status = \'PENDING\'',
                    [':id' => $distId]
                ) ?? 0);
                Response::json([
                    'distributor' => [
                        'id'             => (int) $dist['id'],
                        'name'           => $dist['name'],
                        'email'          => $dist['displayEmail'] ?? $dist['email'],
                        'tier'           => $dist['tier'] ?? null,
                        'status'         => $dist['status'],
                        'walletBalance'  => (float) $dist['walletBalance'],
                        'revenueThisYear'=> (float) ($dist['revenueThisYear'] ?? 0),
                        'totalCustomers' => $custCount,
                        'totalCommission'=> $commission,
                        'pendingPayout'  => $pending,
                        'referralCode'   => $dist['referralCode'] ?? null,
                        'commissionPct'  => (float) ($dist['commissionPct'] ?? 0),
                        'bankAccountHolder' => $dist['bankAccountHolder'] ?? null,
                        'bankName'          => $dist['bankName'] ?? null,
                        'bankAccountNumber' => $dist['bankAccountNumber'] ?? null,
                        'panNumber'         => $dist['panNumber'] ?? null,
                        'gstin'             => $dist['gstin'] ?? null,
                        'entityType'        => $dist['entityType'] ?? null,
                    ],
                    'promoCode'      => $promoRow['code'] ?? null,
                    'promoDiscounts' => $config['promoDiscounts'] ?? [],
                    'payoutConfig'   => $config['payoutConfig'] ?? ['tdsEnabled' => false, 'tdsRate' => 10, 'minPayoutAmount' => 5000],
                    'history'        => $history,
                ]);
                break;

            case 'customers':
                $customers = Database::query(
                    'SELECT u.id, u.name, u.email, u.createdAt,
                            w.status AS wsStatus, p.name AS planName,
                            (SELECT SUM(ds.commissionEarned) FROM `DistributorSale` ds WHERE ds.purchasingUserId = u.id AND ds.distributorId = :did) AS commission
                     FROM `User` u
                     LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
                     LEFT JOIN `Plan` p ON p.id = w.planId
                     WHERE u.distributorId = :did
                     ORDER BY u.createdAt DESC',
                    [':did' => $distId]
                );
                Response::json(['customers' => $customers ?? []]);
                break;

            case 'earnings':
                $totalCommission = (float) (Database::scalar(
                    'SELECT COALESCE(SUM(commissionEarned),0) FROM `DistributorSale` WHERE distributorId = :id',
                    [':id' => $distId]
                ) ?? 0);
                $pending = (float) (Database::scalar(
                    'SELECT COALESCE(SUM(ABS(amount)),0) FROM `DistributorWalletTx` WHERE distributorId = :id AND type = \'PAYOUT\' AND status = \'PENDING\'',
                    [':id' => $distId]
                ) ?? 0);
                $history = DistributorService::getSalesHistory($distId);
                // Build monthly trend (last 6 months)
                $monthly = Database::query(
                    'SELECT DATE_FORMAT(createdAt, \'%b %Y\') AS month, SUM(commissionEarned) AS commission
                     FROM `DistributorSale` WHERE distributorId = :id
                     AND createdAt >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
                     GROUP BY DATE_FORMAT(createdAt, \'%Y-%m\')
                     ORDER BY MIN(createdAt) ASC',
                    [':id' => $distId]
                );
                $txs = Database::query(
                    'SELECT id, amount, type, description, createdAt FROM `DistributorWalletTx`
                     WHERE distributorId = :id ORDER BY createdAt DESC LIMIT 50',
                    [':id' => $distId]
                );
                Response::json([
                    'totalCommission' => $totalCommission,
                    'pendingPayout'   => $pending,
                    'tier'            => $dist['tier'] ?? 'Starter',
                    'monthlyTrend'    => $monthly ?? [],
                    'history'         => $history,
                    'transactions'    => $txs ?? [],
                ]);
                break;

            case 'wallet':
                $txs = Database::query(
                    'SELECT * FROM `DistributorWalletTx` WHERE distributorId = :id ORDER BY createdAt DESC LIMIT 100',
                    [':id' => $distId]
                );
                Response::json([
                    'walletBalance' => (float) $dist['walletBalance'],
                    'bankName'      => $dist['bankName'] ?? null,
                    'bankAccountNumber' => $dist['bankAccountNumber'] ?? null,
                    'transactions'  => $txs ?? [],
                ]);
                break;

            case 'payouts':
                $payouts = Database::query(
                    'SELECT id, distributorId, amount, type, status, description,
                            invoicePath IS NOT NULL AS hasInvoice, utrNumber, adminNote, createdAt
                     FROM `DistributorWalletTx`
                     WHERE distributorId = :id AND type = \'PAYOUT\'
                     ORDER BY createdAt DESC',
                    [':id' => $distId]
                );
                $pending = (float) (Database::scalar(
                    'SELECT COALESCE(SUM(ABS(amount)),0) FROM `DistributorWalletTx` WHERE distributorId = :id AND type = \'PAYOUT\' AND status = \'PENDING\'',
                    [':id' => $distId]
                ) ?? 0);
                $config = ConfigService::getDistributorConfig();
                Response::json([
                    'walletBalance'   => (float) $dist['walletBalance'],
                    'pendingPayout'   => $pending,
                    'payouts'         => $payouts ?? [],
                    'payoutConfig'    => $config['payoutConfig'] ?? ['tdsEnabled' => false, 'tdsRate' => 10, 'minPayoutAmount' => 5000],
                    'bankName'        => $dist['bankName'] ?? null,
                    'bankAccountNumber' => $dist['bankAccountNumber'] ?? null,
                ]);
                break;

            default:
                Response::error('Unknown page', 400);
        }
    }

    public function getDistributors(Request $req): void
    {
        $page = max(1, (int) ($req->query['page'] ?? 1));
        $limit = min(100, (int) ($req->query['limit'] ?? 50));
        $skip = ($page - 1) * $limit;

        $total = (int) Database::scalar('SELECT COUNT(*) FROM "Distributor"');
        $distributors = Database::query(
            'SELECT d.*,
                    (SELECT COUNT(*) FROM `User` WHERE distributorId = d.id) AS totalCustomers,
                    (SELECT COUNT(*) FROM "DistributorSale" WHERE distributorId = d.id) AS totalSales,
                    (SELECT COALESCE(SUM(commissionEarned),0) FROM "DistributorSale" WHERE distributorId = d.id) AS commissionTotal,
                    (SELECT COALESCE(SUM(ABS(amount)),0) FROM "DistributorWalletTx" WHERE distributorId = d.id AND status = \'PENDING\') AS pendingWithdrawal,
                    (SELECT pc.code FROM `DistributorPromoCode` dpc
                     JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
                     WHERE dpc.distributorId = d.id AND dpc.isActive = 1 LIMIT 1) AS promoCode
             FROM "Distributor" d
             ORDER BY d.createdAt DESC
             LIMIT :lim OFFSET :off',
            [':lim' => $limit, ':off' => $skip]
        );

        Response::json([
            'distributors' => array_map(fn($d) => [
                'id' => (string) $d['id'],
                'name' => $d['name'] ?? $d['email'],
                'email' => $d['email'],
                'status' => strtolower($d['status'] ?? 'active'),
                'tier' => $d['tier'] ?? null,
                'commissionPct' => (float) ($d['commissionPct'] ?? 10),
                'referralCode' => $d['referralCode'],
                'promoCode' => $d['promoCode'],
                'totalCustomers' => (int) $d['totalCustomers'],
                'activeCustomers' => (int) $d['totalCustomers'],
                'walletBalanceINR' => (float) $d['walletBalance'],
                'revenueThisYearINR' => (float) ($d['revenueThisYear'] ?? 0),
                'revenueGeneratedINR' => (float) ($d['revenueThisYear'] ?? 0),
                'commissionEarnedINR' => (float) $d['commissionTotal'],
                'pendingWithdrawalINR' => (float) $d['pendingWithdrawal'],
                'joinedAt' => $d['joinDate'] ?? $d['createdAt'],
                'lastActiveAt' => $d['updatedAt'],
                'monthlyBreakdown' => [],
                'createdAt' => $d['createdAt'],
                'updatedAt' => $d['updatedAt'],
            ], $distributors),
            'total' => $total,
            'page' => $page,
            'totalPages' => (int) ceil($total / $limit),
        ]);
    }

    public function createDistributor(Request $req): void
    {
        $name = (string) ($req->body['name'] ?? '');
        $email = strtolower(trim((string) ($req->body['email'] ?? '')));
        $password = (string) ($req->body['password'] ?? '');

        if (!$email)
            Response::error('Email is required', 400);

        $existing = Database::queryOne('SELECT id FROM "Distributor" WHERE email = :e', [':e' => $email]);
        if ($existing)
            Response::error('Distributor with this email already exists', 409);

        $plainPassword = $password ?: 'Dist@' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $passwordHash = password_hash($plainPassword, PASSWORD_BCRYPT);

        $rawLetters = strtoupper(preg_replace('/[^A-Z]/', '', $name ?: $email));
        if (strlen($rawLetters) >= 4) {
            $prefix = substr($rawLetters, 0, 4);
            $suffixLen = 2;
        } else {
            $prefix = str_pad($rawLetters, 3, 'D');
            $suffixLen = 3;
        }
        $referralCode = $prefix . str_pad('1', $suffixLen, '0', STR_PAD_LEFT);

        for ($attempt = 1; $attempt <= 10; $attempt++) {
            $conflict = Database::queryOne(
                'SELECT id FROM "Distributor" WHERE referralCode = :code',
                [':code' => $referralCode]
            );
            if (!$conflict)
                break;
            $randNum = mt_rand((int) pow(10, $suffixLen - 1), (int) (pow(10, $suffixLen) - 1));
            $referralCode = $prefix . $randNum;
            if ($attempt === 10)
                throw new RuntimeException('Could not generate unique distributor referral code.');
        }

        $now = date('Y-m-d H:i:s');
        $id = Database::insert(
            'INSERT INTO "Distributor" (name, email, passwordHash, tier, status, walletBalance, revenueThisYear, referralCode, createdAt, updatedAt)
             VALUES (:name, :email, :hash, \'Starter\', \'ACTIVE\', 0, 0, :code, :now1, :now2)',
            [
                ':name' => $name,
                ':email' => $email,
                ':hash' => $passwordHash,
                ':code' => $referralCode,
                ':now1' => $now,
                ':now2' => $now,
            ]
        );

        $this->autoAssignPromoCode((int)$id, $name ?: $email, $referralCode);

        $dist = Database::queryOne('SELECT * FROM "Distributor" WHERE id = :id', [':id' => $id]);
        Response::json([
            'distributor' => $dist,
            'plainPassword' => $plainPassword,
            'message' => 'Distributor created. Save this password — it will not be shown again.',
        ]);
    }

    public function resetDistributorPassword(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);

        $token = bin2hex(random_bytes(14));
        $expiresAt = date('Y-m-d H:i:s', strtotime('+24 hours'));
        $now = date('Y-m-d H:i:s');

        Database::insert(
            'INSERT INTO "SecurityLink" (token, userId, role, type, status, expiresAt, createdAt)
             VALUES (:token, :uid, \'DISTRIBUTOR\', \'PASSWORD_RESET\', \'ACTIVE\', :exp, :now)',
            [':token' => $token, ':uid' => $id, ':exp' => $expiresAt, ':now' => $now]
        );

        $resetLink = SITE_URL . '/reset-password?token=' . $token;

        $dist = Database::queryOne('SELECT id, email, name FROM "Distributor" WHERE id = :id', [':id' => $id]);
        if ($dist) {
            EmailService::sendPasswordResetLinkEmail(
                $dist['email'],
                $dist['name'] ?? '',
                $resetLink
            );
        }

        Response::json([
            'plainPassword' => $resetLink,
            'message' => 'Security link generated and emailed to distributor. Valid for 24 hours.',
        ]);
    }

    public function adjustDistributorWallet(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $amount = $req->body['amount'] ?? null;
        $reason = (string) ($req->body['reason'] ?? 'Admin manual adjustment');

        if (!is_numeric($amount))
            Response::error('amount must be a number', 400);
        $amount = (float) $amount;

        $dist = Database::queryOne('SELECT * FROM "Distributor" WHERE id = :id', [':id' => $id]);
        if (!$dist)
            Response::error('Distributor not found', 404);

        $newBalance = round((float) $dist['walletBalance'] + $amount, 2);
        if ($newBalance < 0)
            Response::error('Deduction would result in negative balance', 400);

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE "Distributor" SET walletBalance = :bal, updatedAt = :now WHERE id = :id',
            [':bal' => $newBalance, ':now' => $now, ':id' => $id]
        );
        Database::insert(
            'INSERT INTO "DistributorWalletTx" (distributorId, amount, type, status, description, createdAt)
             VALUES (:did, :amt, :type, \'COMPLETED\', :desc, :now)',
            [
                ':did' => $id,
                ':amt' => $amount,
                ':type' => $amount >= 0 ? 'COMMISSION' : 'PAYOUT',
                ':desc' => $reason,
                ':now' => $now,
            ]
        );

        AuditService::log('ADMIN_DISTRIBUTOR_WALLET_ADJUST', $req->user['userId'] ?? null, $req->ip, [
            'distributorId' => $id,
            'amount' => $amount,
            'newBalance' => $newBalance,
            'reason' => $reason,
        ]);

        Response::json([
            'success' => true,
            'newBalance' => $newBalance,
            'message' => 'Wallet ' . ($amount >= 0 ? 'credited' : 'debited') . " ₹" . abs($amount),
        ]);
    }

    // ── Referrals ─────────────────────────────────────────────────────────────

    public function getAllReferrals(Request $req): void
    {
        $page = max(1, (int) ($req->query['page'] ?? 1));
        $limit = min(100, (int) ($req->query['limit'] ?? 50));
        $skip = ($page - 1) * $limit;

        $total = (int) Database::scalar('SELECT COUNT(*) FROM `ReferralLog`');
        $logs = Database::query(
            'SELECT rl.*,
                    rr.id AS rrId, rr.email AS rrEmail, rr.name AS rrName, rr.walletBalance AS rrWallet,
                    re.id AS reId, re.email AS reEmail,
                    o.id AS orderId, o.amount AS orderAmount, o.status AS orderStatus, p.name AS planName
             FROM `ReferralLog` rl
             LEFT JOIN `User` rr ON rr.id = rl.referrerId
             LEFT JOIN `User` re ON re.id = rl.refereeId
             LEFT JOIN `Order` o ON o.id = rl.orderId
             LEFT JOIN "Plan" p ON p.id = o.planId
             ORDER BY rl.createdAt DESC
             LIMIT :lim OFFSET :off',
            [':lim' => $limit, ':off' => $skip]
        );

        Response::json([
            'logs' => array_map(fn($l) => [
                'id' => (int) $l['id'],
                'referrer' => ['id' => (int) $l['rrId'], 'email' => $l['rrEmail'], 'name' => $l['rrName'], 'walletBalance' => (float) $l['rrWallet']],
                'referee' => ['id' => (int) $l['reId'], 'email' => $l['reEmail']],
                'order' => ['id' => (int) $l['orderId'], 'amount' => (float) $l['orderAmount'], 'status' => $l['orderStatus'], 'plan' => ['name' => $l['planName']]],
                'amount' => (float) $l['amount'],
                'status' => $l['status'],
                'year' => (int) $l['referralYear'],
                'createdAt' => $l['createdAt'],
            ], $logs),
            'total' => $total,
            'page' => $page,
            'totalPages' => (int) ceil($total / $limit),
        ]);
    }

    public function overrideCommission(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $newAmount = $req->body['newAmount'] ?? null;
        $reason = (string) ($req->body['reason'] ?? 'Admin override');

        if (!is_numeric($newAmount) || (float) $newAmount < 0) {
            Response::error('newAmount must be a non-negative number', 400);
        }
        $newAmount = (float) $newAmount;

        $log = Database::queryOne('SELECT * FROM `ReferralLog` WHERE id = :id', [':id' => $id]);
        if (!$log)
            Response::error('Referral log not found', 404);

        $diff = $newAmount - (float) $log['amount'];
        $now = date('Y-m-d H:i:s');

        Database::beginTransaction();
        try {
            Database::execute(
                'UPDATE `ReferralLog` SET amount = :amt WHERE id = :id',
                [':amt' => $newAmount, ':id' => $id]
            );
            if ($diff !== 0.0) {
                Database::execute(
                    'UPDATE `User` SET walletBalance = walletBalance + :diff, updatedAt = :now WHERE id = :uid',
                    [':diff' => $diff, ':now' => $now, ':uid' => $log['referrerId']]
                );
            }
            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Response::error($e->getMessage());
        }

        AuditService::log('ADMIN_COMMISSION_OVERRIDE', $req->user['userId'] ?? null, $req->ip, [
            'oldAmount' => $log['amount'],
            'newAmount' => $newAmount,
            'diff' => $diff,
            'reason' => $reason,
        ]);

        Response::json([
            'success' => true,
            'message' => "Commission updated from ₹{$log['amount']} to ₹$newAmount. Wallet adjusted by ₹" . number_format($diff, 2),
        ]);
    }

    // ── Audit Logs ────────────────────────────────────────────────────────────

    public function getAuditLogs(Request $req): void
    {
        $page = max(1, (int) ($req->query['page'] ?? 1));
        $limit = min(200, (int) ($req->query['limit'] ?? 50));
        $skip = ($page - 1) * $limit;
        $category = strtolower(trim($req->query['category'] ?? 'all'));
        $search = trim($req->query['search'] ?? '');
        $userId = (int) ($req->query['userId'] ?? 0);
        $action = trim($req->query['action'] ?? '');

        $where = '1=1';
        $params = [];

        if ($userId > 0) {
            $where .= " AND (a.userId = :uid OR a.details LIKE :uidPattern)";
            $params[':uid'] = $userId;
            $params[':uidPattern'] = '%"targetUserId":' . $userId . '%';
        }

        if ($action !== '') {
            $where .= " AND a.action = :act";
            $params[':act'] = $action;
        }

        if ($category === 'logins') {
            $where .= " AND (a.action LIKE '%LOGIN%' OR a.action LIKE '%AUTH%' OR a.action LIKE '%PASSKEY%')";
        } elseif ($category === 'user' || $category === 'users' || $category === 'user_audit') {
            // User Audit Logs: All actions performed by users or user-side activities
            $where .= " AND (a.action NOT LIKE 'ADMIN_%' AND a.action NOT LIKE 'CRON_%' AND a.action NOT LIKE '[Cron]%')";
        } elseif ($category === 'admin') {
            // Superadmin Operations
            $where .= " AND (a.action LIKE 'ADMIN_%' OR a.action LIKE '%IMPORT%' OR a.action LIKE '%SUPERADMIN%')";
        } elseif ($category === 'payments') {
            $keywords = ['PAYMENT', 'CHECKOUT', 'COMMISSION', 'WALLET', 'ORDER', 'PURCHASE', 'REFERRAL', 'RAZORPAY', 'PLAN_PURCHASE', 'BILLING', 'PAYOUT'];
            $where .= ' AND (' . implode(' OR ', array_map(fn($k) => "a.action LIKE '%$k%'", $keywords)) . ')';
        }
        // 'all' category shows all actions without category restriction

        if ($search !== '') {
            $where .= " AND (a.action LIKE :s1 OR a.details LIKE :s2 OR a.ip LIKE :s3 OR u.email LIKE :s4 OR u.name LIKE :s5 OR u.role LIKE :s6 OR a.id LIKE :s7)";
            $params[':s1'] = "%$search%";
            $params[':s2'] = "%$search%";
            $params[':s3'] = "%$search%";
            $params[':s4'] = "%$search%";
            $params[':s5'] = "%$search%";
            $params[':s6'] = "%$search%";
            $params[':s7'] = "%$search%";
        }

        $total = (int) Database::scalar(
            "SELECT COUNT(*) 
             FROM `AuditLog` a 
             LEFT JOIN `User` u ON u.id = a.userId 
             WHERE $where", 
            $params
        );

        $logs = Database::query(
            "SELECT 
                a.id,
                a.userId AS actorId,
                a.userId,
                u.email AS userEmail,
                u.name AS userName,
                u.role AS userRole,
                a.action AS actionName,
                a.action,
                a.details AS payloadJson,
                a.details,
                a.ip AS ipAddress,
                a.ip,
                a.createdAt
             FROM `AuditLog` a
             LEFT JOIN `User` u ON u.id = a.userId
             WHERE $where
             ORDER BY a.createdAt DESC
             LIMIT :lim OFFSET :off",
            array_merge($params, [':lim' => $limit, ':off' => $skip])
        );

        // Fetch distinct action types for the All Actions dropdown filter
        $allActions = Database::query("SELECT DISTINCT action FROM `AuditLog` WHERE action IS NOT NULL AND action != '' ORDER BY action ASC");
        $distinctActions = array_values(array_filter(array_column($allActions, 'action')));

        Response::json([
            'logs'            => $logs,
            'total'           => $total,
            'page'            => $page,
            'totalPages'      => (int) ceil($total / $limit),
            'category'        => $category,
            'distinctActions' => $distinctActions,
        ]);
    }

    public function getUserAuditLogs(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) Response::error('User ID required', 400);

        $user = Database::queryOne('SELECT id, name, email, role FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) Response::error('User not found', 404);

        $logs = Database::query(
            "SELECT 
                a.id,
                a.userId AS actorId,
                a.userId,
                u.email AS userEmail,
                u.name AS userName,
                u.role AS userRole,
                a.action AS actionName,
                a.action,
                a.details AS payloadJson,
                a.details,
                a.ip AS ipAddress,
                a.ip,
                a.createdAt
             FROM `AuditLog` a
             LEFT JOIN `User` u ON u.id = a.userId
             WHERE a.userId = :uid OR a.details LIKE :uidPattern OR a.details LIKE :emailPattern
             ORDER BY a.createdAt DESC
             LIMIT 100",
            [
                ':uid' => $userId,
                ':uidPattern' => '%"targetUserId":' . $userId . '%',
                ':emailPattern' => '%' . $user['email'] . '%',
            ]
        );

        Response::json([
            'user'  => $user,
            'logs'  => $logs,
            'total' => count($logs),
        ]);
    }

    // ── Referral Analytics ────────────────────────────────────────────────────

    public function getReferralAnalytics(Request $req): void
    {
        $totalReferrals = (int) Database::scalar('SELECT COUNT(*) FROM `ReferralLog`');
        $totalCommission = (float) (Database::scalar('SELECT COALESCE(SUM(amount),0) FROM `ReferralLog`') ?? 0);

        $vestedLogs = Database::query(
            'SELECT rl.*, rr.email AS rrEmail, rr.name AS rrName, re.email AS reEmail
             FROM `ReferralLog` rl
             LEFT JOIN `User` rr ON rr.id = rl.referrerId
             LEFT JOIN `User` re ON re.id = rl.refereeId
             WHERE rl.status = \'VESTED\'
             ORDER BY rl.createdAt DESC
             LIMIT 50'
        );

        Response::json([
            'totalReferrals' => $totalReferrals,
            'totalCommissionPaid' => $totalCommission,
            'recentLogs' => array_map(fn($l) => [
                'id' => (int) $l['id'],
                'referrer' => $l['rrEmail'],
                'referee' => $l['reEmail'],
                'amount' => (float) $l['amount'],
                'year' => (int) $l['referralYear'],
                'status' => $l['status'],
                'date' => $l['createdAt'],
            ], $vestedLogs),
        ]);
    }

    // ── Plans ─────────────────────────────────────────────────────────────────

    public function getPlans(Request $req): void
    {
        $plans = Database::query('SELECT * FROM `Plan` ORDER BY price ASC');
        // Keep both shapes: older admin pages read `.plans`, some treat the body as an array.
        Response::json(['plans' => $plans]);
    }

    public function upsertPlan(Request $req): void
    {
        $id = $req->body['id'] ?? null;
        $name = trim((string) ($req->body['name'] ?? ''));
        $price = $req->body['price'] ?? 0;
        $priceINR = $req->body['priceINR'] ?? null;
        $priceMonthly = $req->body['priceMonthlyINR'] ?? null;
        $priceYearly = $req->body['priceYearlyINR'] ?? null;
        $features = $req->body['features'] ?? null;
        $isActive = $req->body['isActive'] ?? null;
        $storageGB = $req->body['storageGB'] ?? 0;
        $maxUsers = $req->body['maxUsers'] ?? 0;
        $googleSKU = $req->body['googleSKU'] ?? null;
        $hasOverride = $req->body['hasOverride'] ?? null;
        $sortOrder = $req->body['sortOrder'] ?? null;
        $googleOrgUnit = isset($req->body['googleOrgUnit']) ? trim((string)$req->body['googleOrgUnit']) : null;

        if (!$name)
            Response::error('Plan name is required', 400);
        if ((float) $price <= 0)
            Response::error('Price must be greater than 0', 400);

        $featuresJson = null;
        if ($features !== null) {
            $featuresJson = is_string($features) ? $features : json_encode($features);
        }

        $now = date('Y-m-d H:i:s');
        $priceFloatINR = $priceINR !== null ? (float) $priceINR : (float) $price;

        if ($id) {
            Database::execute(
                'UPDATE "Plan" SET name=:name, price=:price, priceINR=:pINR,
                 priceMonthlyINR=:pM, priceYearlyINR=:pY, features=:feats,
                 storageGB=:storage, maxUsers=:maxu, googleSKU=:sku,
                 isActive=CASE WHEN :ia1 IS NOT NULL THEN :ia2 ELSE isActive END,
                 hasOverride=CASE WHEN :ho1 IS NOT NULL THEN :ho2 ELSE hasOverride END,
                 sortOrder=CASE WHEN :so1 IS NOT NULL THEN :so2 ELSE sortOrder END,
                 googleOrgUnit=CASE WHEN :gou1 IS NOT NULL THEN :gou2 ELSE googleOrgUnit END,
                 updatedAt=:now
                 WHERE id=:id',
                [
                    ':name' => $name,
                    ':price' => (float) $price,
                    ':pINR' => $priceFloatINR,
                    ':pM' => $priceMonthly !== null ? (float) $priceMonthly : null,
                    ':pY' => $priceYearly !== null ? (float) $priceYearly : null,
                    ':feats' => $featuresJson,
                    ':storage' => (int) $storageGB,
                    ':maxu' => (int) $maxUsers,
                    ':sku' => $googleSKU,
                    ':ia1' => $isActive !== null ? (int) (bool) $isActive : null,
                    ':ia2' => $isActive !== null ? (int) (bool) $isActive : null,
                    ':ho1' => $hasOverride !== null ? (int) (bool) $hasOverride : null,
                    ':ho2' => $hasOverride !== null ? (int) (bool) $hasOverride : null,
                    ':so1' => $sortOrder !== null ? (int) $sortOrder : null,
                    ':so2' => $sortOrder !== null ? (int) $sortOrder : null,
                    ':gou1' => $googleOrgUnit !== null ? ($googleOrgUnit ?: null) : null,
                    ':gou2' => $googleOrgUnit !== null ? ($googleOrgUnit ?: null) : null,
                    ':now' => $now,
                    ':id' => (int) $id,
                ]
            );
            $plan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => (int) $id]);
        } else {
            $newId = Database::insert(
                'INSERT INTO "Plan" (name, price, priceINR, priceMonthlyINR, priceYearlyINR, features, isActive, storageGB, maxUsers, googleSKU, hasOverride, sortOrder, googleOrgUnit, createdAt, updatedAt)
                 VALUES (:name, :price, :pINR, :pM, :pY, :feats, :ia, :storage, :maxu, :sku, :ho, :so, :gou, :now1, :now2)',
                [
                    ':name' => $name,
                    ':price' => (float) $price,
                    ':pINR' => $priceFloatINR,
                    ':pM' => $priceMonthly !== null ? (float) $priceMonthly : null,
                    ':pY' => $priceYearly !== null ? (float) $priceYearly : null,
                    ':feats' => $featuresJson,
                    ':ia' => $isActive !== null ? (int) (bool) $isActive : 1,
                    ':storage' => (int) $storageGB,
                    ':maxu' => (int) $maxUsers,
                    ':sku' => $googleSKU,
                    ':ho' => $hasOverride !== null ? (int) (bool) $hasOverride : 0,
                    ':so' => $sortOrder !== null ? (int) $sortOrder : 0,
                    ':gou' => $googleOrgUnit ?: null,
                    ':now1' => $now,
                    ':now2' => $now,
                ]
            );
            $plan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $newId]);
        }

        Response::json($plan);
    }

    public function deletePlan(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id)
            Response::error('Plan ID required', 400);

        $existing = Database::queryOne('SELECT id FROM "Plan" WHERE id = :id', [':id' => $id]);
        if (!$existing)
            Response::error('Plan not found', 404);

        // Unlink workspaces (don't block deletion)
        Database::execute('UPDATE `Workspace` SET planId = NULL WHERE planId = :id', [':id' => $id]);
        Database::execute('DELETE FROM "Plan" WHERE id = :id', [':id' => $id]);

        Response::json(['success' => true, 'message' => 'Plan deleted successfully']);
    }

    public function togglePlan(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id)
            Response::error('Plan ID required', 400);

        $plan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $id]);
        if (!$plan)
            Response::error('Plan not found', 404);

        $newStatus = !(bool) $plan['isActive'];
        Database::execute(
            'UPDATE "Plan" SET isActive = :s, updatedAt = :now WHERE id = :id',
            [':s' => (int) $newStatus, ':now' => date('Y-m-d H:i:s'), ':id' => $id]
        );

        Response::json(Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $id]));
    }

    // ── Distributor Promo Code Assignment ─────────────────────────────────────

    public function getDistributorPromoCodes(Request $req): void
    {
        $distributorId = (int)($req->params['id'] ?? 0);
        if (!$distributorId) Response::error('Distributor ID required', 400);

        $rows = Database::query(
            'SELECT dpc.id, dpc.distributorId, dpc.isActive, dpc.isFestive,
                    dpc.assignedAt, dpc.revokedAt, dpc.note,
                    pc.id AS promoCodeId, pc.code, pc.name, pc.discountPercent,
                    pc.status AS promoStatus, pc.expiresAt
             FROM `DistributorPromoCode` dpc
             JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
             WHERE dpc.distributorId = :did
             ORDER BY dpc.assignedAt DESC',
            [':did' => $distributorId]
        );

        Response::json($rows);
    }

    public function assignDistributorPromoCode(Request $req): void
    {
        $distributorId = (int)($req->params['id'] ?? 0);
        $promoCodeId = (int)($req->body['promoCodeId'] ?? 0);
        $codeStr = strtoupper(trim((string)($req->body['code'] ?? '')));
        $isFestive = !empty($req->body['isFestive']) ? 1 : 0;
        $note = trim((string)($req->body['note'] ?? ''));
        $adminId = $req->user['userId'] ?? null;

        if (!$distributorId) Response::error('Distributor ID required', 400);
        if (!$promoCodeId && !$codeStr) Response::error('promoCodeId or code required', 400);

        $dist = Database::queryOne('SELECT id FROM "Distributor" WHERE id = :id', [':id' => $distributorId]);
        if (!$dist) Response::error('Distributor not found', 404);

        $now = date('Y-m-d H:i:s');

        if ($codeStr && !$promoCodeId) {
            // Find or create PromoCode by code string
            $existing = Database::queryOne('SELECT id FROM `PromoCode` WHERE code = :c', [':c' => $codeStr]);
            if ($existing) {
                $promoCodeId = (int) $existing['id'];
            } else {
                $promoCodeId = (int) Database::insert(
                    'INSERT INTO `PromoCode` (code, name, discountPercent, applicablePlans, status, usesLimit, usesCount, expiresAt, createdAt, updatedAt)
                     VALUES (:c, :n, 0, NULL, \'active\', NULL, 0, NULL, :now1, :now2)',
                    [':c' => $codeStr, ':n' => $codeStr, ':now1' => $now, ':now2' => $now]
                );
            }
        } else {
            $promo = Database::queryOne('SELECT id FROM `PromoCode` WHERE id = :id', [':id' => $promoCodeId]);
            if (!$promo) Response::error('Promo code not found', 404);
        }

        Database::execute(
            'UPDATE `DistributorPromoCode` SET isActive = 0, revokedAt = :now
             WHERE distributorId = :did AND isActive = 1',
            [':now' => $now, ':did' => $distributorId]
        );

        Database::insert(
            'INSERT INTO `DistributorPromoCode` (distributorId, promoCodeId, isFestive, isActive, assignedAt, assignedBy, note)
             VALUES (:did, :pcid, :fest, 1, :now, :by, :note)',
            [
                ':did' => $distributorId, ':pcid' => $promoCodeId,
                ':fest' => $isFestive, ':now' => $now,
                ':by' => $adminId ? abs((int)$adminId) : null,
                ':note' => $note ?: null,
            ]
        );

        AuditService::log('ADMIN_PROMO_CODE_ASSIGNED', $adminId ? abs((int)$adminId) : null, null, [
            'distributorId' => $distributorId, 'promoCodeId' => $promoCodeId, 'isFestive' => $isFestive,
        ]);

        Response::json(['success' => true]);
    }

    public function revokeDistributorPromoCode(Request $req): void
    {
        $distributorId = (int)($req->params['id'] ?? 0);
        $dpcId = (int)($req->params['dpcId'] ?? 0);

        if (!$distributorId || !$dpcId) Response::error('IDs required', 400);

        $row = Database::queryOne(
            'SELECT id FROM `DistributorPromoCode` WHERE id = :id AND distributorId = :did',
            [':id' => $dpcId, ':did' => $distributorId]
        );
        if (!$row) Response::error('Assignment not found', 404);

        Database::execute(
            'UPDATE `DistributorPromoCode` SET isActive = 0, revokedAt = :now WHERE id = :id',
            [':now' => date('Y-m-d H:i:s'), ':id' => $dpcId]
        );

        Response::json(['success' => true]);
    }

    // ── Promo Codes ───────────────────────────────────────────────────────────

    public function getPromoCodes(Request $req): void
    {
        // Independent codes: PromoCode NOT linked to any distributor, with redemption count
        $codes = Database::query(
            'SELECT pc.*,
                (SELECT COUNT(*) FROM `Order` o WHERE o.promoCode = pc.code AND o.status = \'PAID\') AS redemptions
             FROM `PromoCode` pc
             WHERE pc.id NOT IN (SELECT promoCodeId FROM `DistributorPromoCode`)
             ORDER BY pc.createdAt DESC'
        );
        Response::json($codes);
    }

    public function getDistributorCodesAll(Request $req): void
    {
        $codes = Database::query(
            'SELECT pc.code, pc.discountPercent, pc.status, pc.expiresAt, pc.usesCount, pc.usesLimit,
                    dpc.isActive, dpc.assignedAt, dpc.isFestive,
                    d.id AS distributorId, d.name AS distributorName, d.email AS distributorEmail,
                    d.tier AS distributorTier,
                    (SELECT COUNT(*) FROM `DistributorSale` ds WHERE ds.distributorId = d.id AND ds.orderId IN
                        (SELECT o.id FROM `Order` o WHERE o.promoCode = pc.code AND o.status = \'PAID\')
                    ) AS redemptions
             FROM `DistributorPromoCode` dpc
             JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
             JOIN `Distributor` d ON d.id = dpc.distributorId
             ORDER BY dpc.assignedAt DESC'
        );
        $distConfig   = ConfigService::getDistributorConfig();
        $promoDiscounts = $distConfig['promoDiscounts'] ?? [];
        $discountValues = array_values(array_filter(array_map('floatval', $promoDiscounts)));
        $minDiscount  = $discountValues ? (int) min($discountValues) : 0;
        $maxDiscount  = $discountValues ? (int) max($discountValues) : 0;
        Response::json([
            'codes'       => $codes,
            'discountRange' => ['min' => $minDiscount, 'max' => $maxDiscount],
        ]);
    }

    public function getUserCodesAll(Request $req): void
    {
        // Personal referral codes (User.referralCode) + custom ReferralLinks (role=USER)
        $personal = Database::query(
            'SELECT u.referralCode AS code, u.name AS userName, u.email AS userEmail,
                    \'PERSONAL\' AS type, \'ACTIVE\' AS status, u.createdAt,
                    (SELECT COUNT(*) FROM `ReferralLog` rl WHERE rl.referrerId = u.id) AS redemptions
             FROM `User` u
             WHERE u.referralCode IS NOT NULL AND u.role NOT IN (\'ADMIN\', \'SUPERADMIN\')
             ORDER BY u.createdAt DESC'
        );
        $custom = Database::query(
            'SELECT rl.code, u.name AS userName, u.email AS userEmail,
                    \'CUSTOM_LINK\' AS type, rl.status, rl.createdAt,
                    (SELECT COUNT(*) FROM `ReferralLog` rlog WHERE rlog.referrerId = rl.referrerId) AS redemptions
             FROM `ReferralLink` rl
             JOIN `User` u ON u.id = rl.referrerId
             WHERE rl.role = \'USER\'
             ORDER BY rl.createdAt DESC'
        );
        Response::json(['personal' => $personal, 'custom' => $custom]);
    }

    public function upsertPromoCode(Request $req): void
    {
        $id = $req->body['id'] ?? null;
        $code = strtoupper(trim((string)($req->body['code'] ?? '')));
        $name = trim((string)($req->body['name'] ?? ''));
        $discountPercent = $req->body['discountPercent'] ?? null;
        $applicablePlans = $req->body['applicablePlans'] ?? null; // null = all, array of ints = specific
        $status = $req->body['status'] ?? 'ACTIVE';
        $usesLimit = isset($req->body['usesLimit']) && $req->body['usesLimit'] !== '' ? (int)$req->body['usesLimit'] : null;
        $expiresAt = $req->body['expiresAt'] ?? null;

        if (!$code) Response::error('Code is required', 400);
        if (!preg_match('/^[A-Z0-9]{4}$/', $code)) Response::error('Company promo code must be exactly 4 alphanumeric characters (e.g. SAVE, WMD4).', 400);
        if ($discountPercent === null || $discountPercent === '') Response::error('Discount percent is required', 400);
        $discountFloat = (float)$discountPercent;
        if ($discountFloat <= 0 || $discountFloat > 100) Response::error('Discount must be between 1 and 100', 400);

        $applicablePlansJson = null;
        if (is_array($applicablePlans) && count($applicablePlans) > 0) {
            $applicablePlansJson = json_encode(array_values(array_map('intval', $applicablePlans)));
        }

        $expiresAtVal = null;
        if ($expiresAt && trim($expiresAt) !== '') {
            $expTrim = trim((string)$expiresAt);
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $expTrim)) {
                $expTrim .= ' 23:59:59';
            }
            $ts = strtotime($expTrim);
            if ($ts) $expiresAtVal = date('Y-m-d H:i:s', $ts);
        }

        $now = date('Y-m-d H:i:s');

        if ($id) {
            $existing = Database::queryOne('SELECT id FROM `PromoCode` WHERE id = :id', [':id' => (int)$id]);
            if (!$existing) Response::error('Promo code not found', 404);

            $conflict = Database::queryOne(
                'SELECT id FROM `PromoCode` WHERE code = :c AND id != :id',
                [':c' => $code, ':id' => (int)$id]
            );
            if ($conflict) Response::error('A promo code with this code already exists', 409);

            Database::execute(
                'UPDATE `PromoCode` SET code=:c, name=:n, discountPercent=:dp, applicablePlans=:ap,
                 status=:s, usesLimit=:ul, expiresAt=:ea, updatedAt=:now WHERE id=:id',
                [
                    ':c' => $code, ':n' => $name ?: null, ':dp' => $discountFloat,
                    ':ap' => $applicablePlansJson, ':s' => $status,
                    ':ul' => $usesLimit, ':ea' => $expiresAtVal,
                    ':now' => $now, ':id' => (int)$id,
                ]
            );
            $row = Database::queryOne('SELECT * FROM `PromoCode` WHERE id = :id', [':id' => (int)$id]);
        } else {
            $conflict = Database::queryOne('SELECT id FROM `PromoCode` WHERE code = :c', [':c' => $code]);
            if ($conflict) Response::error('A promo code with this code already exists', 409);

            $newId = Database::insert(
                'INSERT INTO `PromoCode` (code, name, discountPercent, applicablePlans, status, usesLimit, usesCount, expiresAt, createdAt, updatedAt)
                 VALUES (:c, :n, :dp, :ap, :s, :ul, 0, :ea, :now1, :now2)',
                [
                    ':c' => $code, ':n' => $name ?: null, ':dp' => $discountFloat,
                    ':ap' => $applicablePlansJson, ':s' => $status,
                    ':ul' => $usesLimit, ':ea' => $expiresAtVal, ':now1' => $now, ':now2' => $now,
                ]
            );
            $row = Database::queryOne('SELECT * FROM `PromoCode` WHERE id = :id', [':id' => $newId]);
        }

        Response::json($row);
    }

    public function deletePromoCode(Request $req): void
    {
        $id = (int)($req->params['id'] ?? 0);
        if (!$id) Response::error('Promo code ID required', 400);

        $existing = Database::queryOne('SELECT id FROM `PromoCode` WHERE id = :id', [':id' => $id]);
        if (!$existing) Response::error('Promo code not found', 404);

        Database::execute('DELETE FROM `PromoCode` WHERE id = :id', [':id' => $id]);
        Response::json(['success' => true]);
    }

    // ── OU Validation ─────────────────────────────────────────────────────────

    public function validateOuPath(Request $req): void
    {
        $path = trim((string)($req->query['path'] ?? ''));
        if (!$path) Response::error('path required', 400);

        $valid = GoogleWorkspaceService::validateOrgUnit($path);
        Response::json(['valid' => $valid, 'path' => $path]);
    }

    // ── Change Plan (SUPERADMIN only) ─────────────────────────────────────────

    public function getUsersWithPlans(Request $req): void
    {
        $search = trim((string) ($req->query['search'] ?? ''));
        $where = "u.role = 'USER'";
        $params = [];
        if ($search !== '') {
            $where .= " AND (u.email LIKE :s1 OR u.name LIKE :s2 OR u.phone LIKE :s3 OR u.recoveryEmail LIKE :s4 OR u.recoveryPhone LIKE :s5 OR p.name LIKE :s6 OR u.id LIKE :s7)";
            $params[':s1'] = "%$search%";
            $params[':s2'] = "%$search%";
            $params[':s3'] = "%$search%";
            $params[':s4'] = "%$search%";
            $params[':s5'] = "%$search%";
            $params[':s6'] = "%$search%";
            $params[':s7'] = "%$search%";
        }

        $rows = Database::query(
            "SELECT u.id, u.name, u.email, u.phone, u.recoveryEmail, u.recoveryPhone,
                    w.planId, p.name AS planName, w.billingPeriod, w.renewalDate, w.status AS workspaceStatus
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.userId = u.id AND w.status = 'ACTIVE'
             LEFT JOIN \"Plan\" p ON p.id = w.planId
             WHERE $where
             ORDER BY u.createdAt DESC
             LIMIT 200",
            $params
        );

        Response::json($rows ?: []);
    }

    public function getChangePlanQuote(Request $req): void
    {
        $userId        = (int)($req->params['id'] ?? 0);
        $targetPlanId  = (int)($req->query['planId'] ?? 0);
        $billingPeriod = (string)($req->query['billingPeriod'] ?? 'yearly');
        if (!in_array($billingPeriod, ['monthly', 'yearly'], true)) $billingPeriod = 'yearly';

        if (!$userId || !$targetPlanId) {
            Response::error('User ID and target Plan ID are required', 400);
        }

        $user = Database::queryOne('SELECT id, name, email FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) Response::error('User not found', 404);

        $targetPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id AND isActive = 1', [':id' => $targetPlanId]);
        if (!$targetPlan) Response::error('Target plan not found', 404);

        $ws = Database::queryOne(
            'SELECT w.*, p.name AS planName FROM `Workspace` w 
             LEFT JOIN "Plan" p ON p.id = w.planId 
             WHERE w.userId = :uid',
            [':uid' => $userId]
        );

        $billingDays = ($billingPeriod === 'monthly') ? 30 : 365;
        $nowTs = time();
        $renewalTs = (!empty($ws['renewalDate'])) ? strtotime($ws['renewalDate']) : 0;
        $daysRemaining = ($renewalTs > $nowTs) ? (int)ceil(($renewalTs - $nowTs) / 86400) : 0;

        // Target plan base price
        $targetFullBase = ($billingPeriod === 'monthly')
            ? (float)($targetPlan['priceMonthlyINR'] ?? $targetPlan['monthlyPrice'] ?? ((float)($targetPlan['priceINR'] ?? $targetPlan['price'] ?? 0) / 12))
            : (float)($targetPlan['priceYearlyINR'] ?? $targetPlan['priceINR'] ?? $targetPlan['price'] ?? 0);

        // Current plan remaining value
        $currentPlanName = $ws['planName'] ?? 'None';
        $remainingValue = 0.0;
        $isProRata = false;

        if ($ws && !empty($ws['planId']) && $daysRemaining > 0) {
            $isProRata = true;
            $currentBase = (float)($ws['baseAmountPaid'] ?? 0);
            if ($currentBase <= 0) {
                $curPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $ws['planId']]);
                if ($curPlan) {
                    $currentBase = (($ws['billingPeriod'] ?? 'yearly') === 'monthly')
                        ? (float)($curPlan['priceMonthlyINR'] ?? $curPlan['monthlyPrice'] ?? ((float)($curPlan['priceINR'] ?? $curPlan['price'] ?? 0) / 12))
                        : (float)($curPlan['priceYearlyINR'] ?? $curPlan['priceINR'] ?? $curPlan['price'] ?? 0);
                }
            }
            $curPeriodDays = (($ws['billingPeriod'] ?? 'yearly') === 'monthly') ? 30 : 365;
            $curDailyRate = $currentBase > 0 ? ($currentBase / $curPeriodDays) : 0;
            $remainingValue = round($curDailyRate * $daysRemaining, 2);

            // New plan cost for remaining days
            $newDailyRate = $targetFullBase / $billingDays;
            $newPlanRemainingCost = round($newDailyRate * $daysRemaining, 2);

            $proRataBase = max(0.0, round($newPlanRemainingCost - $remainingValue, 2));
            $proRataGST  = round($proRataBase * 0.18, 2);
            $totalPayable = round($proRataBase + $proRataGST, 2);
            $effectiveRenewalDate = date('Y-m-d H:i:s', $renewalTs);
        } else {
            // No active plan or plan expired: standard full period charge
            $newPlanRemainingCost = $targetFullBase;
            $proRataBase = $targetFullBase;
            $proRataGST  = round($proRataBase * 0.18, 2);
            $totalPayable = round($proRataBase + $proRataGST, 2);
            $effectiveRenewalDate = date('Y-m-d H:i:s', strtotime($billingPeriod === 'monthly' ? '+30 days' : '+365 days'));
        }

        Response::json([
            'isProRata'            => $isProRata,
            'daysRemaining'        => $daysRemaining,
            'renewalDate'          => $ws['renewalDate'] ?? null,
            'newRenewalDate'       => $effectiveRenewalDate,
            'currentPlanName'      => $currentPlanName,
            'targetPlanName'       => $targetPlan['name'],
            'billingPeriod'        => $billingPeriod,
            'currentCredit'        => $remainingValue,
            'newPlanCost'          => $newPlanRemainingCost,
            'targetFullBase'       => $targetFullBase,
            'baseAmount'           => $proRataBase,
            'gstAmount'            => $proRataGST,
            'totalPayable'         => $totalPayable,
        ]);
    }

    public function changePlan(Request $req): void
    {
        $this->requireRight($req, 'canMoveGoogleOrgUnit', 'Forbidden: You do not have permission to change user plans or Google Workspace Org Units');
        $userId        = (int)($req->params['id'] ?? 0);
        $body          = $req->body ?? [];
        $planId        = (int)($body['planId'] ?? 0);
        $billingPeriod = (string)($body['billingPeriod'] ?? '');
        $paymentMethod = (string)($body['paymentMethod'] ?? '');
        $paymentRef    = trim((string)($body['paymentRef'] ?? ''));
        $note          = trim((string)($body['note'] ?? ''));

        if (!$userId) Response::error('User ID required', 400);
        if (!$planId) Response::error('Plan ID required', 400);
        if (!in_array($billingPeriod, ['monthly', 'yearly'], true)) Response::error('Invalid billing period', 400);
        if (!in_array($paymentMethod, ['NEFT', 'Cash', 'Cheque', 'Other'], true)) Response::error('Invalid payment method', 400);
        if ($paymentRef === '') Response::error('Payment reference is required', 400);

        $user = Database::queryOne(
            'SELECT id, name, email FROM `User` WHERE id = :id AND role = \'USER\'',
            [':id' => $userId]
        );
        if (!$user) Response::error('User not found', 404);

        $plan = Database::queryOne(
            'SELECT id, name, googleOrgUnit FROM "Plan" WHERE id = :id AND isActive = 1',
            [':id' => $planId]
        );
        if (!$plan) Response::error('Plan not found or inactive', 404);

        // Old plan for audit / email
        $oldWs = Database::queryOne(
            'SELECT w.planId, p.name AS planName FROM `Workspace` w
             LEFT JOIN "Plan" p ON p.id = w.planId
             WHERE w.userId = :uid',
            [':uid' => $userId]
        );
        $oldPlanName = $oldWs['planName'] ?? 'None';

        $now         = date('Y-m-d H:i:s');
        $renewalDate = date('Y-m-d H:i:s', strtotime($billingPeriod === 'yearly' ? '+365 days' : '+30 days'));

        // Pro-rata amount calculation
        $billingDays = ($billingPeriod === 'monthly') ? 30 : 365;
        $nowTs = time();
        $renewalTs = (!empty($oldWs['renewalDate'])) ? strtotime($oldWs['renewalDate']) : 0;
        $daysRemaining = ($renewalTs > $nowTs) ? (int)ceil(($renewalTs - $nowTs) / 86400) : 0;

        $targetFullBase = ($billingPeriod === 'monthly')
            ? (float)($plan['priceMonthlyINR'] ?? $plan['monthlyPrice'] ?? ((float)($plan['priceINR'] ?? $plan['price'] ?? 0) / 12))
            : (float)($plan['priceYearlyINR'] ?? $plan['priceINR'] ?? $plan['price'] ?? 0);

        if (!empty($body['amount']) && (float)$body['amount'] > 0) {
            $payableTotal = (float)$body['amount'];
            $payableBase  = round($payableTotal / 1.18, 2);
            $payableGST   = round($payableTotal - $payableBase, 2);
            $renewalDate  = (!empty($body['renewalDate']))
                ? date('Y-m-d H:i:s', strtotime($body['renewalDate']))
                : ($daysRemaining > 0 ? date('Y-m-d H:i:s', $renewalTs) : date('Y-m-d H:i:s', strtotime($billingPeriod === 'monthly' ? '+30 days' : '+365 days')));
        } elseif ($oldWs && !empty($oldWs['planId']) && $daysRemaining > 0) {
            $currentBase = (float)($oldWs['baseAmountPaid'] ?? 0);
            if ($currentBase <= 0) {
                $curPlan = Database::queryOne('SELECT * FROM "Plan" WHERE id = :id', [':id' => $oldWs['planId']]);
                if ($curPlan) {
                    $currentBase = (($oldWs['billingPeriod'] ?? 'yearly') === 'monthly')
                        ? (float)($curPlan['priceMonthlyINR'] ?? $curPlan['monthlyPrice'] ?? ((float)($curPlan['priceINR'] ?? $curPlan['price'] ?? 0) / 12))
                        : (float)($curPlan['priceYearlyINR'] ?? $curPlan['priceINR'] ?? $curPlan['price'] ?? 0);
                }
            }
            $curPeriodDays = (($oldWs['billingPeriod'] ?? 'yearly') === 'monthly') ? 30 : 365;
            $curDailyRate = $currentBase > 0 ? ($currentBase / $curPeriodDays) : 0;
            $remainingValue = round($curDailyRate * $daysRemaining, 2);

            $newDailyRate = $targetFullBase / $billingDays;
            $newPlanRemainingCost = round($newDailyRate * $daysRemaining, 2);

            $payableBase  = max(0.0, round($newPlanRemainingCost - $remainingValue, 2));
            $payableGST   = round($payableBase * 0.18, 2);
            $payableTotal = round($payableBase + $payableGST, 2);
            $renewalDate  = date('Y-m-d H:i:s', $renewalTs);
        } else {
            $payableBase  = $targetFullBase;
            $payableGST   = round($payableBase * 0.18, 2);
            $payableTotal = round($payableBase + $payableGST, 2);
            $renewalDate  = date('Y-m-d H:i:s', strtotime($billingPeriod === 'monthly' ? '+30 days' : '+365 days'));
        }

        // Upsert Workspace
        if ($oldWs) {
            Database::execute(
                'UPDATE `Workspace` SET planId=:pid, billingPeriod=:bp, renewalDate=:rd,
                 baseAmountPaid=:base, status=\'ACTIVE\', nextPlanId=NULL, updatedAt=:now WHERE userId=:uid',
                [':pid' => $planId, ':bp' => $billingPeriod, ':rd' => $renewalDate, ':base' => $targetFullBase, ':now' => $now, ':uid' => $userId]
            );
        } else {
            Database::execute(
                'INSERT INTO `Workspace` (userId, planId, status, billingPeriod, renewalDate, baseAmountPaid, createdAt, updatedAt)
                 VALUES (:uid, :pid, \'ACTIVE\', :bp, :rd, :base, NOW(), NOW())',
                [':uid' => $userId, ':pid' => $planId, ':bp' => $billingPeriod, ':rd' => $renewalDate, ':base' => $targetFullBase]
            );
        }

        // Upsert Subscription
        $existingSub = Database::queryOne('SELECT id FROM "Subscription" WHERE user_id=:uid', [':uid' => $userId]);
        if ($existingSub) {
            Database::execute(
                'UPDATE "Subscription" SET plan_name=:pn, payment_id=:pi, status=\'active\',
                 start_date=:sd, end_date=:ed, updated_at=:now WHERE user_id=:uid',
                [':pn' => $plan['name'], ':pi' => $paymentRef, ':sd' => $now, ':ed' => $renewalDate, ':now' => $now, ':uid' => $userId]
            );
        } else {
            Database::execute(
                'INSERT INTO "Subscription" (user_id, plan_name, payment_id, status, start_date, end_date, created_at, updated_at)
                 VALUES (:uid, :pn, :pi, \'active\', :sd, :ed, NOW(), NOW())',
                [':uid' => $userId, ':pn' => $plan['name'], ':pi' => $paymentRef, ':sd' => $now, ':ed' => $renewalDate]
            );
        }

        // Create Order record with the pro-rata amount
        Database::execute(
            'INSERT INTO `Order` (userId, planId, amount, currency, status, paymentId, orderType, billingPeriod, fromPlanId, createdAt, updatedAt)
             VALUES (:uid, :pid, :amt, \'INR\', \'COMPLETED\', :pi, \'ADMIN_OVERRIDE\', :bp, :fpid, NOW(), NOW())',
            [
                ':uid'  => $userId, ':pid'  => $planId, ':amt' => $payableTotal, ':pi'   => $paymentRef,
                ':bp'   => $billingPeriod, ':fpid' => $oldWs['planId'] ?? null,
            ]
        );

        // Record invoice in invoices table for transaction history
        if ($payableTotal > 0) {
            $invNum = 'INV-PLAN-' . strtoupper(bin2hex(random_bytes(4)));
            Database::insert(
                'INSERT INTO `invoices` (userId, invoiceNumber, invoiceDate, paymentDate, renewalDate, planName, itemDetails, baseAmount, gstAmount, totalAmount, currency, status, source, notes, createdBy)
                 VALUES (:uid, :inv, :idate, :pdate, :rdate, :plan, :item, :base, :gst, :total, \'INR\', \'PAID\', \'MANUAL\', :notes, :createdBy)',
                [
                    ':uid'       => $userId,
                    ':inv'       => $invNum,
                    ':idate'     => date('Y-m-d'),
                    ':pdate'     => date('Y-m-d'),
                    ':rdate'     => date('Y-m-d', strtotime($renewalDate)),
                    ':plan'      => $plan['name'],
                    ':item'      => "Plan Change: {$oldPlanName} → {$plan['name']} (Pro-rata)",
                    ':base'      => $payableBase,
                    ':gst'       => $payableGST,
                    ':total'     => $payableTotal,
                    ':notes'     => "Payment Ref: {$paymentRef} | Method: {$paymentMethod}" . ($note ? " | Note: {$note}" : ""),
                    ':createdBy' => $actorId ?: null,
                ]
            );
        }

        // Audit log
        $actorId = (int)($req->user['userId'] ?? 0);
        $actor   = Database::queryOne('SELECT email FROM `User` WHERE id=:id', [':id' => $actorId]);
        AuditService::log('ADMIN_PLAN_CHANGE', $actorId, $req->ip ?? '', [
            'targetUserId'    => $userId,
            'targetUserEmail' => $user['email'],
            'oldPlan'         => $oldPlanName,
            'newPlan'         => $plan['name'],
            'billingPeriod'   => $billingPeriod,
            'paymentMethod'   => $paymentMethod,
            'paymentRef'      => $paymentRef,
            'note'            => $note ?: null,
        ]);

        // Move Google OU (best-effort) — User.email is username@webmydrive.com
        if (!empty($plan['googleOrgUnit'])) {
            try {
                GoogleWorkspaceService::moveUserToOrgUnit($user['email'], $plan['googleOrgUnit']);
            } catch (Throwable $e) {
                Logger::warn('[changePlan] Google OU move failed: ' . $e->getMessage());
            }
        }

        // Send emails
        $adminEmail = $actor['email'] ?? 'admin@webmydrive.com';
        $this->sendPlanChangeEmails($user, $oldPlanName, $plan['name'], $billingPeriod, $renewalDate, $paymentMethod, $paymentRef, $note, $adminEmail);

        Response::json(['success' => true, 'message' => 'Plan updated successfully']);
    }

    private function sendPlanChangeEmails(
        array $user, string $oldPlan, string $newPlan, string $billingPeriod,
        string $renewalDate, string $paymentMethod, string $paymentRef,
        string $note, string $adminEmail
    ): void {
        $userName     = $user['name'] ?: $user['email'];
        $renewal      = date('d M Y', strtotime($renewalDate));
        $billingLabel = ucfirst($billingPeriod);
        $portalUrl    = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com') . '/login';

        // ── Email to user ──────────────────────────────────────────────────────
        $subjectUser = 'Your WebMyDrive plan has been updated';
        $bodyUser =
            "Dear {$userName},\n\n"
            . "Your WebMyDrive plan has been updated by our team.\n\n"
            . "Previous Plan : {$oldPlan}\n"
            . "New Plan      : {$newPlan}\n"
            . "Billing       : {$billingLabel}\n"
            . "Valid Until   : {$renewal}\n"
            . "Payment Ref   : {$paymentRef}\n"
            . ($note ? "Note          : {$note}\n" : '')
            . "\nAccess your portal: {$portalUrl}\n\n"
            . "Thank you,\nWebMyDrive Team";

        $htmlUser = "
            <div style='font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 20px; color: #1e293b;'>
                <h2 style='color: #2563eb;'>WebMyDrive Plan Update</h2>
                <p>Dear " . htmlspecialchars($userName) . ",</p>
                <p>Your subscription plan has been successfully updated by our administrative team.</p>
                <table style='width: 100%; border-collapse: collapse; margin: 16px 0;'>
                    <tr><td style='padding: 6px 0; color: #64748b;'>Previous Plan:</td><td style='padding: 6px 0; font-weight: bold;'>" . htmlspecialchars($oldPlan) . "</td></tr>
                    <tr><td style='padding: 6px 0; color: #64748b;'>New Plan:</td><td style='padding: 6px 0; font-weight: bold; color: #2563eb;'>" . htmlspecialchars($newPlan) . "</td></tr>
                    <tr><td style='padding: 6px 0; color: #64748b;'>Billing:</td><td style='padding: 6px 0;'>" . htmlspecialchars($billingLabel) . "</td></tr>
                    <tr><td style='padding: 6px 0; color: #64748b;'>Valid Until:</td><td style='padding: 6px 0; font-weight: bold; color: #059669;'>" . htmlspecialchars($renewal) . "</td></tr>
                    " . ($paymentRef ? "<tr><td style='padding: 6px 0; color: #64748b;'>Ref:</td><td style='padding: 6px 0;'>" . htmlspecialchars($paymentRef) . "</td></tr>" : "") . "
                </table>
                <p><a href='{$portalUrl}' style='display: inline-block; background: #2563eb; color: #fff; padding: 10px 20px; text-decoration: none; border-radius: 6px;'>Go to Dashboard →</a></p>
                <p style='font-size: 12px; color: #94a3b8; margin-top: 24px;'>WebMyDrive Support Team</p>
            </div>";

        try {
            EmailService::send($user['email'], $subjectUser, $htmlUser, $bodyUser);
            if (!empty($user['recoveryEmail']) && $user['recoveryEmail'] !== $user['email']) {
                EmailService::send($user['recoveryEmail'], $subjectUser, $htmlUser, $bodyUser);
            }
        } catch (\Throwable $e) {
            Logger::warning('[sendPlanChangeEmails] User email failed: ' . $e->getMessage());
        }

        // ── Email to support notification ─────────────────────────────────────
        $supportNotification = env('GOOGLE_ADMIN_EMAIL', 'support@' . APP_DOMAIN);
        $subjectSupport = "[Admin Action] Plan changed: {$user['email']}";
        $bodySupport =
            "Plan change performed by admin.\n\n"
            . "Admin          : {$adminEmail}\n"
            . "User           : {$user['email']}\n"
            . "Old Plan       : {$oldPlan}\n"
            . "New Plan       : {$newPlan}\n"
            . "Billing        : {$billingLabel}\n"
            . "Renewal Date   : {$renewal}\n"
            . "Payment Method : {$paymentMethod}\n"
            . "Payment Ref    : {$paymentRef}\n"
            . ($note ? "Note           : {$note}\n" : '')
            . "\nTimestamp: " . date('d M Y H:i:s') . " (server time)";

        try {
            EmailService::send($supportNotification, $subjectSupport, nl2br(htmlspecialchars($bodySupport)), $bodySupport);
        } catch (\Throwable $e) {
            Logger::warning('[sendPlanChangeEmails] Support email failed: ' . $e->getMessage());
        }
    }

    /**
     * Renewal date from Import Users billing boxes only:
     * explicit Renewal Date → else Last Payment Date + 1 year.
     * Never invent from Google account create date.
     */
    private function resolveImportRenewalDate(?string $explicit, ?string $lastPaymentDate = null): ?string
    {
        if ($explicit !== null && trim($explicit) !== '') {
            $ts = strtotime(trim($explicit));
            if ($ts !== false) {
                return date('Y-m-d', $ts);
            }
        }
        if ($lastPaymentDate !== null && trim($lastPaymentDate) !== '') {
            $ts = strtotime(trim($lastPaymentDate));
            if ($ts !== false) {
                return date('Y-m-d', strtotime('+1 year', $ts));
            }
        }
        return null;
    }

    /**
     * Ensure a Workspace row has renewalDate set (create row if missing).
     * When $onlyIfMissing is true, existing non-null renewalDate values are left alone.
     */
    private function ensureWorkspaceRenewalDate(
        int $userId,
        string $renewalDateYmd,
        ?int $planId = null,
        string $status = 'ACTIVE',
        bool $onlyIfMissing = false
    ): void {
        $now = date('Y-m-d H:i:s');
        $renewal = date('Y-m-d H:i:s', strtotime($renewalDateYmd));
        $ws = Database::queryOne(
            'SELECT id, renewalDate FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );

        if ($ws) {
            if ($onlyIfMissing && !empty($ws['renewalDate'])) {
                return;
            }
            $sql = 'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now';
            $params = [':rd' => $renewal, ':now' => $now, ':wid' => $ws['id']];
            if ($planId) {
                $sql .= ', planId = :pid';
                $params[':pid'] = $planId;
            }
            $sql .= ' WHERE id = :wid';
            Database::execute($sql, $params);
            return;
        }

        Database::insert(
            'INSERT INTO `Workspace` (userId, planId, status, renewalDate, createdAt, updatedAt)
             VALUES (:uid, :pid, :status, :renewal, :now1, :now2)',
            [
                ':uid'     => $userId,
                ':pid'     => $planId,
                ':status'  => $status,
                ':renewal' => $renewal,
                ':now1'    => $now,
                ':now2'    => $now,
            ]
        );
    }

    /**
     * Restore / sync Renewal Due:
     * 1) Fill blanks from Google create / user createdAt + 1 year (prior Import default)
     * 2) Overlay last PAID/COMPLETED portal order + 1 year when a real payment exists
     * Does not wipe existing dates.
     */
    private function syncRealRenewalDates(): array
    {
        $restoredPrior = 0;
        $fromPayments = 0;

        $blank = Database::query(
            "SELECT w.id AS wsId,
                    COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt, u.createdAt) AS baseDate
             FROM `Workspace` w
             INNER JOIN `User` u ON u.id = w.userId
             LEFT JOIN `ExistingUser` eu ON eu.linkedUserId = u.id
             LEFT JOIN `ExistingUser` eu2 ON eu2.username = u.email
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN')
               AND (u.deletedAt IS NULL)
               AND (w.renewalDate IS NULL OR w.renewalDate = '' OR w.renewalDate = '0000-00-00 00:00:00')
               AND COALESCE(eu.googleCreatedAt, eu2.googleCreatedAt, u.createdAt) IS NOT NULL"
        );

        foreach ($blank as $r) {
            $ts = strtotime((string) $r['baseDate']);
            if ($ts === false) {
                continue;
            }
            Database::execute(
                'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :id',
                [
                    ':rd'  => date('Y-m-d H:i:s', strtotime('+1 year', $ts)),
                    ':now' => date('Y-m-d H:i:s'),
                    ':id'  => $r['wsId'],
                ]
            );
            $restoredPrior++;
        }

        $paid = Database::query(
            "SELECT w.id AS wsId, MAX(o.createdAt) AS lastPaidAt
             FROM `User` u
             INNER JOIN `Workspace` w ON w.id = (
                 SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1
             )
             INNER JOIN `Order` o ON o.userId = u.id
               AND (
                 o.status IN ('PAID', 'paid', 'COMPLETED', 'completed', 'SUCCESS', 'success')
                 OR (o.gatewayTxId IS NOT NULL AND o.gatewayTxId <> '')
               )
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN')
               AND (u.deletedAt IS NULL)
             GROUP BY w.id"
        );

        foreach ($paid as $r) {
            $renewalTs = strtotime('+1 year', strtotime((string) $r['lastPaidAt']));
            if ($renewalTs === false) {
                continue;
            }
            Database::execute(
                'UPDATE `Workspace` SET renewalDate = :rd, updatedAt = :now WHERE id = :id',
                [
                    ':rd'  => date('Y-m-d H:i:s', $renewalTs),
                    ':now' => date('Y-m-d H:i:s'),
                    ':id'  => $r['wsId'],
                ]
            );
            $fromPayments++;
        }

        return [
            'restoredPrior' => $restoredPrior,
            'fromPayments'  => $fromPayments,
        ];
    }

    public function backfillImportRenewalDates(Request $req): void
    {
        $result = $this->syncRealRenewalDates();
        AuditService::log('SYNC_REAL_RENEWAL_DATES', $req->user['userId'] ?? null, $req->ip, [
            'detail' => "Restored {$result['restoredPrior']} prior renewal dates; applied {$result['fromPayments']} from payments",
        ]);
        Response::json([
            'success'       => true,
            'restoredPrior' => $result['restoredPrior'],
            'fromPayments'  => $result['fromPayments'],
            'updated'       => $result['restoredPrior'] + $result['fromPayments'],
            'created'       => 0,
            'message'       => "Restored {$result['restoredPrior']} prior Renewal Due dates; "
                . "updated {$result['fromPayments']} from paid orders.",
        ]);
    }

    // ── Sync ExistingUser from Google Admin ───────────────────────────────────

    public function syncFromGoogle(Request $req): void
    {
        $this->requireRight($req, 'canSyncGoogleWorkspace', 'Forbidden: You do not have permission to sync Google Workspace users');
        $googleUsers = GoogleWorkspaceService::listAllDomainUsers();

        $created = 0;
        $updated = 0;
        $now     = date('Y-m-d H:i:s');

        foreach ($googleUsers as $gu) {
            $email = strtolower(trim($gu['username']));
            if (!$email || !str_ends_with($email, '@webmydrive.com')) continue;

            $existing = Database::queryOne(
                'SELECT id, linkedUserId FROM `ExistingUser` WHERE username = :u',
                [':u' => $email]
            );

            if ($existing) {
                // Update fields that Google is authoritative for — never overwrite linkedUserId or billing fields
                Database::execute(
                    'UPDATE `ExistingUser`
                     SET firstName = COALESCE(:fn, firstName),
                         lastName  = COALESCE(:ln, lastName),
                         status    = :status,
                         twoStepStatus   = :twoStep,
                         lastSignIn      = COALESCE(:lsi, lastSignIn),
                         googleCreatedAt = COALESCE(:gca, googleCreatedAt),
                         ou              = COALESCE(:ou, ou),
                         recoveryEmail   = COALESCE(:re, recoveryEmail),
                         recoveryPhone   = COALESCE(:rp, recoveryPhone),
                         googleCustomerId = COALESCE(:gci, googleCustomerId),
                         updatedAt       = :now
                     WHERE id = :id',
                    [
                        ':fn'     => $gu['firstName'],
                        ':ln'     => $gu['lastName'],
                        ':status' => $gu['status'],
                        ':twoStep'=> $gu['twoStepStatus'],
                        ':lsi'    => $gu['lastSignIn'],
                        ':gca'    => $gu['googleCreatedAt'],
                        ':ou'     => $gu['ou'],
                        ':re'     => $gu['recoveryEmail'],
                        ':rp'     => $gu['recoveryPhone'],
                        ':gci'    => $gu['googleCustomerId'],
                        ':now'    => $now,
                        ':id'     => $existing['id'],
                    ]
                );
                $updated++;

                // If already imported as User, also sync name/recovery on the User record
                if ($existing['linkedUserId'] && ($gu['firstName'] || $gu['lastName'])) {
                    $fullName = trim(($gu['firstName'] ?? '') . ' ' . ($gu['lastName'] ?? ''));
                    Database::execute(
                        'UPDATE `User`
                         SET name = COALESCE(NULLIF(:name,""), name),
                             recoveryEmail = COALESCE(:re, recoveryEmail),
                             recoveryPhone = COALESCE(:rp, recoveryPhone),
                             updatedAt = :now
                         WHERE id = :uid',
                        [
                            ':name' => $fullName ?: null,
                            ':re'   => $gu['recoveryEmail'],
                            ':rp'   => $gu['recoveryPhone'],
                            ':now'  => $now,
                            ':uid'  => $existing['linkedUserId'],
                        ]
                    );
                }
            } else {
                Database::insert(
                    'INSERT INTO `ExistingUser`
                     (username, firstName, lastName, status, twoStepStatus, lastSignIn, googleCreatedAt, ou, recoveryEmail, recoveryPhone, googleCustomerId, source, createdAt, updatedAt)
                     VALUES (:u, :fn, :ln, :status, :twoStep, :lsi, :gca, :ou, :re, :rp, :gci, \'google_sync\', :createdAt, :updatedAt)',
                    [
                        ':u'         => $email,
                        ':fn'        => $gu['firstName'],
                        ':ln'        => $gu['lastName'],
                        ':status'    => $gu['status'],
                        ':twoStep'   => $gu['twoStepStatus'],
                        ':lsi'       => $gu['lastSignIn'],
                        ':gca'       => $gu['googleCreatedAt'],
                        ':ou'        => $gu['ou'],
                        ':re'        => $gu['recoveryEmail'],
                        ':rp'        => $gu['recoveryPhone'],
                        ':gci'       => $gu['googleCustomerId'],
                        ':createdAt' => $now,
                        ':updatedAt' => $now,
                    ]
                );
                $created++;
            }
        }

        AuditService::log('GOOGLE_SYNC', null, null, ['detail' => "Synced Google users: {$created} new, {$updated} updated"]);

        Response::json([
            'success' => true,
            'total'   => count($googleUsers),
            'created' => $created,
            'updated' => $updated,
            'message' => "Sync complete: {$created} new accounts added, {$updated} existing records updated.",
        ]);
    }

    // ── Existing (legacy) user import ─────────────────────────────────────────

    public function getExistingUsers(Request $req): void
    {
        $rows = Database::query(
            "SELECT eu.*, p.name AS planName
             FROM `ExistingUser` eu
             LEFT JOIN `Plan` p ON p.id = eu.activePlanId
             WHERE eu.username LIKE '%@webmydrive.com'
             ORDER BY eu.status ASC, eu.firstName ASC"
        );

        $pending = [];
        $imported = [];

        foreach ($rows as $r) {
            $item = [
                'id'              => (int) $r['id'],
                'username'        => $r['username'],
                'firstName'       => $r['firstName'],
                'lastName'        => $r['lastName'],
                'fullName'        => trim(($r['firstName'] ?? '') . ' ' . ($r['lastName'] ?? '')),
                'status'          => $r['status'] ?? 'ACTIVE',
                'activePlanId'    => $r['activePlanId'] ? (int)$r['activePlanId'] : null,
                'planName'        => $r['planName'] ?? null,
                'ou'              => $r['ou'] ?? null,
                'recoveryEmail'   => $r['recoveryEmail'] ?? null,
                'recoveryPhone'   => $r['recoveryPhone'] ?? null,
                'lastSignIn'      => $r['lastSignIn'] ?? null,
                'googleCreatedAt' => $r['googleCreatedAt'] ?? null,
                'linkedUserId'    => $r['linkedUserId'] ? (int)$r['linkedUserId'] : null,
                'notes'           => $r['notes'] ?? null,
                'createdAt'       => $r['createdAt'],
            ];

            if ($r['linkedUserId']) {
                $linkedUser = Database::queryOne(
                    'SELECT email, createdAt FROM `User` WHERE id = :id',
                    [':id' => $r['linkedUserId']]
                );
                $item['linkedUserEmail'] = $linkedUser['email'] ?? null;
                $item['importedAt']      = $linkedUser['createdAt'] ?? null;
                $ws = Database::queryOne(
                    'SELECT renewalDate FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
                    [':uid' => $r['linkedUserId']]
                );
                $item['renewalDate'] = $ws['renewalDate'] ?? null;
                $imported[] = $item;
            } else {
                $item['renewalDate'] = null;
                $pending[] = $item;
            }
        }

        Response::json([
            'pending'  => $pending,
            'imported' => $imported,
            'pendingCount' => count($pending),
        ]);
    }

    public function importExistingUser(Request $req): void
    {
        $this->requireRight($req, 'canCreateGoogleUser', 'Forbidden: You do not have permission to import or provision Google Workspace users');
        $existingId = (int) ($req->params['id'] ?? 0);

        $eu = Database::queryOne(
            'SELECT * FROM `ExistingUser` WHERE id = :id',
            [':id' => $existingId]
        );
        if (!$eu)
            Response::error('ExistingUser record not found', 404);
        if ($eu['linkedUserId'])
            Response::error('This user has already been imported', 409);

        $email = strtolower(trim($eu['username']));
        $alreadyUser = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $email]);
        if ($alreadyUser) {
            // Link and apply Import Users billing dates onto Workspace
            $linkedId = (int) $alreadyUser['id'];
            Database::execute(
                'UPDATE `ExistingUser` SET linkedUserId = :uid, updatedAt = :now WHERE id = :id',
                [':uid' => $linkedId, ':now' => date('Y-m-d H:i:s'), ':id' => $existingId]
            );

            $planId = $req->body['planId'] ?? $eu['activePlanId'] ?? null;
            $planId = $planId ? (int) $planId : null;
            $lastPaymentDate = (string) ($req->body['lastPaymentDate'] ?? '');
            $renewalDate = $this->resolveImportRenewalDate(
                (string) ($req->body['renewalDate'] ?? ''),
                $lastPaymentDate
            );
            $wsStatus = (strtoupper($eu['status'] ?? 'ACTIVE') === 'SUSPENDED') ? 'SUSPENDED' : 'ACTIVE';
            if ($renewalDate) {
                $this->ensureWorkspaceRenewalDate($linkedId, $renewalDate, $planId, $wsStatus, false);
            }

            Response::json([
                'success'       => true,
                'userId'        => $linkedId,
                'alreadyExists' => true,
                'renewalDate'   => $renewalDate,
                'message'       => $renewalDate
                    ? 'User already existed in portal — records linked and Renewal Due updated from Import boxes.'
                    : 'User already existed in portal — records linked.',
            ]);
        }

        $firstName = $eu['firstName'] ?? '';
        $lastName  = $eu['lastName'] ?? '';
        $fullName  = trim("$firstName $lastName") ?: explode('@', $email)[0];

        $fullName = trim((string)($req->body['name'] ?? '')) ?: $fullName;
        $customPass = trim((string)($req->body['password'] ?? ''));
        if ($customPass !== '') {
            $plainPassword = $customPass;
            $passwordHash  = password_hash($plainPassword, PASSWORD_BCRYPT);
        }
        $recoveryEmail = trim((string)($req->body['recoveryEmail'] ?? '')) ?: ($eu['recoveryEmail'] ?? null);
        $recoveryPhone = trim((string)($req->body['recoveryPhone'] ?? '')) ?: ($eu['recoveryPhone'] ?? null);

        $basePass = preg_replace('/[^a-z0-9]/i', '', $firstName ?: explode('@', $email)[0]);
        $baseRef     = strtoupper(preg_replace('/[^a-z0-9]/i', '', $basePass));
        $referralCode = substr($baseRef, 0, 12) . date('Y');
        // Ensure unique referral code
        $suffix = 0;
        while (Database::queryOne('SELECT id FROM `User` WHERE referralCode = :c', [':c' => $referralCode])) {
            $suffix++;
            $referralCode = substr($baseRef, 0, 10) . date('Y') . $suffix;
        }

        // ── Billing details from request ──────────────────────────────────────
        $planId          = $req->body['planId'] ?? $eu['activePlanId'] ?? null;
        $planId          = $planId ? (int) $planId : null;
        $activationDate  = (string) ($req->body['activationDate'] ?? date('Y-m-d'));
        $lastPaymentDate = (string) ($req->body['lastPaymentDate'] ?? date('Y-m-d'));
        $lastPaymentAmt  = (float)  ($req->body['lastPaymentAmount'] ?? 0);
        $renewalDate     = (string) ($req->body['renewalDate'] ?? date('Y-m-d', strtotime($lastPaymentDate . ' +1 year')));
        $notes           = (string) ($req->body['notes'] ?? '');

        $now = date('Y-m-d H:i:s');
        $userId = Database::insert(
            'INSERT INTO `User` (name, email, recoveryEmail, recoveryPhone, passwordHash, role, referralCode, walletBalance, passwordResetRequired, first_login, createdAt, updatedAt)
             VALUES (:name, :email, :recEmail, :recPhone, :hash, \'USER\', :code, 0, 1, 1, :actDate1, :actDate2)',
            [
                ':name'     => $fullName,
                ':email'    => $email,
                ':recEmail' => $recoveryEmail,
                ':recPhone' => $recoveryPhone,
                ':hash'     => $passwordHash,
                ':code'     => $referralCode,
                ':actDate1' => $activationDate . ' 00:00:00',
                ':actDate2' => $activationDate . ' 00:00:00',
            ]
        );

        if ($recoveryEmail || $recoveryPhone) {
            try {
                GoogleWorkspaceService::updateRecovery($email, $recoveryEmail, $recoveryPhone);
            } catch (Throwable $re) {
                Logger::warn("[importExistingUser] Failed updating recovery on Google account: " . $re->getMessage());
            }
        }

        // Create Workspace with renewal date
        $wsStatus = (strtoupper($eu['status'] ?? 'ACTIVE') === 'SUSPENDED') ? 'SUSPENDED' : 'ACTIVE';
        Database::insert(
            'INSERT INTO `Workspace` (userId, planId, status, renewalDate, createdAt, updatedAt)
             VALUES (:uid, :pid, :status, :renewal, :now1, :now2)',
            [
                ':uid'     => $userId,
                ':pid'     => $planId,
                ':status'  => $wsStatus,
                ':renewal' => $renewalDate . ' 00:00:00',
                ':now1'    => $now,
                ':now2'    => $now,
            ]
        );

        // Create historical Order record for last payment
        if ($lastPaymentAmt > 0) {
            Database::insert(
                'INSERT INTO `Order` (userId, planId, amount, currency, status, paymentId, gatewayTxId, createdAt, updatedAt)
                 VALUES (:uid, :pid, :amt, \'INR\', \'PAID\', :payId, \'MANUAL_IMPORT\', :payDate, :payDate)',
                [
                    ':uid'     => $userId,
                    ':pid'     => $planId,
                    ':amt'     => $lastPaymentAmt,
                    ':payId'   => 'IMPORT-' . $existingId . '-' . date('YmdHis'),
                    ':payDate' => $lastPaymentDate . ' 00:00:00',
                ]
            );
        }

        // Update ExistingUser notes if provided
        if ($notes) {
            Database::execute(
                'UPDATE `ExistingUser` SET notes = :notes WHERE id = :id',
                [':notes' => $notes, ':id' => $existingId]
            );
        }

        // Link ExistingUser → User
        Database::execute(
            'UPDATE `ExistingUser` SET linkedUserId = :uid, updatedAt = :now WHERE id = :id',
            [':uid' => $userId, ':now' => $now, ':id' => $existingId]
        );

        AuditService::log('IMPORT_EXISTING_USER', null, null, ['detail' => "Imported ExistingUser #{$existingId} ({$email}) → User #{$userId}, last payment ₹{$lastPaymentAmt} on {$lastPaymentDate}, renewal {$renewalDate}"]);

        Response::json([
            'success'       => true,
            'userId'        => (int) $userId,
            'email'         => $email,
            'plainPassword' => $plainPassword,
            'alreadyExists' => false,
            'message'       => 'User imported. Share the password — it will not be shown again.',
        ]);
    }

    public function bulkImportExistingUsers(Request $req): void
    {
        $this->requireRight($req, 'canCreateGoogleUser', 'Forbidden: You do not have permission to import or provision Google Workspace users');
        $ids = $req->body['ids'] ?? [];
        if (!is_array($ids) || count($ids) === 0)
            Response::error('No IDs provided', 400);

        $results = [];
        foreach ($ids as $rawId) {
            $id = (int) $rawId;
            try {
                // Re-use single import logic by faking a sub-request
                $eu = Database::queryOne('SELECT * FROM `ExistingUser` WHERE id = :id', [':id' => $id]);
                if (!$eu) {
                    $results[] = ['id' => $id, 'success' => false, 'error' => 'Not found'];
                    continue;
                }
                if ($eu['linkedUserId']) {
                    $results[] = ['id' => $id, 'success' => false, 'error' => 'Already imported'];
                    continue;
                }

                $email = strtolower(trim($eu['username']));
                $alreadyUser = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $email]);
                if ($alreadyUser) {
                    $linkedId = (int) $alreadyUser['id'];
                    Database::execute(
                        'UPDATE `ExistingUser` SET linkedUserId = :uid, updatedAt = :now WHERE id = :id',
                        [':uid' => $linkedId, ':now' => date('Y-m-d H:i:s'), ':id' => $id]
                    );
                    // Do not invent Renewal Due — set it only via Import form Last Payment / Renewal boxes
                    $results[] = ['id' => $id, 'success' => true, 'email' => $email, 'alreadyExists' => true];
                    continue;
                }

                $firstName    = $eu['firstName'] ?? '';
                $fullName     = trim($firstName . ' ' . ($eu['lastName'] ?? '')) ?: explode('@', $email)[0];
                $basePass     = preg_replace('/[^a-z0-9]/i', '', $firstName ?: explode('@', $email)[0]);
                $plainPassword = ucfirst(strtolower($basePass)) . date('Y') . '!';
                $passwordHash  = password_hash($plainPassword, PASSWORD_BCRYPT);
                $baseRef       = strtoupper(preg_replace('/[^a-z0-9]/i', '', $basePass));
                $referralCode  = substr($baseRef, 0, 12) . date('Y');
                $suffix = 0;
                while (Database::queryOne('SELECT id FROM `User` WHERE referralCode = :c', [':c' => $referralCode])) {
                    $suffix++;
                    $referralCode = substr($baseRef, 0, 10) . date('Y') . $suffix;
                }

                $now = date('Y-m-d H:i:s');
                $userId = Database::insert(
                    'INSERT INTO `User` (name, email, recoveryEmail, recoveryPhone, passwordHash, role, referralCode, walletBalance, passwordResetRequired, first_login, createdAt, updatedAt)
                     VALUES (:name, :email, :recEmail, :recPhone, :hash, \'USER\', :code, 0, 1, 1, :now1, :now2)',
                    [
                        ':name'     => $fullName,
                        ':email'    => $email,
                        ':recEmail' => $eu['recoveryEmail'] ?? null,
                        ':recPhone' => $eu['recoveryPhone'] ?? null,
                        ':hash'     => $passwordHash,
                        ':code'     => $referralCode,
                        ':now1'     => $now,
                        ':now2'     => $now,
                    ]
                );

                $wsStatus = (strtoupper($eu['status'] ?? 'ACTIVE') === 'SUSPENDED') ? 'SUSPENDED' : 'ACTIVE';
                // Bulk import leaves Renewal Due blank — set via Import form Last Payment / Renewal boxes
                Database::insert(
                    'INSERT INTO `Workspace` (userId, planId, status, createdAt, updatedAt)
                     VALUES (:uid, :pid, :status, :now1, :now2)',
                    [
                        ':uid'    => $userId,
                        ':pid'    => $eu['activePlanId'] ?: null,
                        ':status' => $wsStatus,
                        ':now1'   => $now,
                        ':now2'   => $now,
                    ]
                );

                Database::execute(
                    'UPDATE `ExistingUser` SET linkedUserId = :uid, updatedAt = :now WHERE id = :id',
                    [':uid' => $userId, ':now' => $now, ':id' => $id]
                );

                AuditService::log('IMPORT_EXISTING_USER', null, null, ['detail' => "Bulk imported ExistingUser #{$id} ({$email}) → User #{$userId}"]);
                $results[] = ['id' => $id, 'success' => true, 'email' => $email, 'plainPassword' => $plainPassword, 'alreadyExists' => false];

            } catch (Throwable $e) {
                $results[] = ['id' => $id, 'success' => false, 'error' => $e->getMessage()];
            }
        }

        Response::json(['results' => $results]);
    }

    public function autoImportAllExistingUsers(Request $req): void
    {
        $pending = Database::query('SELECT id FROM `ExistingUser` WHERE linkedUserId IS NULL ORDER BY id ASC');
        if (empty($pending)) {
            Response::json([
                'success' => true,
                'message' => 'No pending users found to auto-import.',
                'importedCount' => 0,
                'results' => [],
            ]);
            return;
        }

        $ids = array_map(fn($row) => (int) $row['id'], $pending);
        $fakeReq = clone $req;
        $fakeReq->body['ids'] = $ids;
        // bulkImportExistingUsers ends the request via Response::json — backfill runs inside that path too
        $this->bulkImportExistingUsers($fakeReq);
    }

    public function importCustomersCsv(Request $req): void
    {
        $csv = CsvHelper::openStreamFromRequest($req);
        $stream    = $csv['stream'];
        $delimiter = $csv['delimiter'];
        $headerMap = $csv['headerMap'];
        $columnMap = $csv['columnMap'];
        $rowNumber = $csv['rowNumber'];

        $createdBy = ((int) ($req->user['userId'] ?? 0)) ?: null;
        $hasDeletedAtCol = !empty(Database::query("SHOW COLUMNS FROM `User` LIKE 'deletedAt'"));
        $userCache = [];
        $today = date('Y-m-d');

        $imported     = 0;
        $createdCount = 0;
        $updatedCount = 0;
        $skipped      = 0;
        $totalRows    = 0;
        $hasDataRows  = false;
        $errors       = [];
        $results      = [];

        try {
            while (($row = fgetcsv($stream, 0, $delimiter)) !== false) {
                $rowNumber++;
                if (CsvHelper::isEmptyRow($row)) {
                    continue;
                }

                $hasDataRows = true;
                $totalRows++;

                $getVal = static fn(array $aliases, ?string $fieldKey = null): string =>
                    CsvHelper::getRowValue($row, $headerMap, $columnMap, $aliases, $fieldKey);

                $rawEmail       = strtolower($getVal(['email', 'username', 'workspaceemail', 'gsuitemail', 'googlemailid', 'invoiceemail', 'useremail', 'customeremail', 'displayemail'], 'email'));
                $firstName      = $getVal(['firstname', 'fname', 'first'], 'firstName');
                $lastName       = $getVal(['lastname', 'lname', 'last'], 'lastName');
                $name           = $getVal(['name', 'fullname', 'customername', 'accountowner'], 'name')
                                  ?: trim("$firstName $lastName")
                                  ?: '';
                $recoveryEmail  = $getVal(['recoveryemail', 'personalemail', 'backupemail', 'alternativeemail'], 'recoveryEmail');
                $mobilePhone    = $getVal(['mobilephone', 'mobile', 'phone', 'recoveryphone', 'contactnumber', 'phonenumber'], 'mobilePhone');
                $whatsapp       = $getVal(['whatsapp', 'whatsappnumber'], 'whatsapp');
                $companyName    = $getVal(['companyname', 'company', 'organization', 'businessname'], 'companyName');
                $gstNumber      = $getVal(['gstnumber', 'gst', 'gstin', 'gstno'], 'gstNumber');
                $planName       = $getVal(['planname', 'plan', 'storageplan', 'subscriptionplan'], 'planName');
                $billingPeriod  = strtolower($getVal(['billingperiod', 'billing', 'period', 'subscriptiontype'], 'billingPeriod')) ?: 'yearly';
                $invNumRaw      = $getVal(['invoicenumber', 'invoiceno', 'invoice', 'invnumber', 'invno', 'invoiceref', 'reference'], 'invoiceNumber');
                $baseAmount     = $getVal(['baseamount', 'taxableamount', 'base', 'subtotal'], 'baseAmount');
                $gstAmount      = $getVal(['gstamount', 'gst', 'tax', 'taxamount'], 'gstAmount');
                $totalAmountStr = $getVal(['totalamount', 'total', 'amount', 'lastpaymentamount', 'paymentamount'], 'totalAmount');
                $activationDate = $getVal(['activationdate', 'joindate', 'startdate', 'createdate'], 'activationDate');
                $lastPayDate    = $getVal(['lastpaymentdate', 'paymentdate', 'lastpaid', 'lastpaydate'], 'lastPaymentDate');
                $renewalDate    = $getVal(['renewaldate', 'nextrenewal', 'renewaldue', 'nextrenewdate', 'renewal'], 'renewalDate');
                $billingAddress = $getVal(['billingaddress', 'address', 'streetaddress'], 'billingAddress');
                $city           = $getVal(['city', 'billingcity'], 'city');
                $stateVal       = $getVal(['state', 'billingstate', 'province'], 'state');
                $country        = $getVal(['country', 'billingcountry'], 'country') ?: 'India';
                $zipCode        = $getVal(['zipcode', 'pincode', 'postalcode', 'zip'], 'zipCode');
                $rawStatus      = strtoupper($getVal(['status', 'accountstatus'], 'status'));
                $status         = $rawStatus ?: 'ACTIVE';
                $password       = $getVal(['password', 'custompassword', 'initialpassword'], 'password');
                $notes          = $getVal(['notes', 'note', 'remarks', 'comment'], 'notes');
                $ou             = $getVal(['ou', 'orgunit', 'organizationalunit'], 'ou') ?: '/';

                if ($rawEmail === '') {
                    $skipped++;
                    $errors[] = "Row {$rowNumber}: Email/username is required";
                    continue;
                }

                // Resolve active user via strict priority (email -> displayEmail -> UserAlias -> recoveryEmail -> prefix@)
                $resolvedUserId = CsvHelper::resolveActiveUserId($rawEmail, $userCache, $hasDeletedAtCol);
                $existingUser = $resolvedUserId > 0
                    ? Database::queryOne(
                        'SELECT id, email, name, recoveryEmail, recoveryPhone FROM `User` WHERE id = :id LIMIT 1',
                        [':id' => $resolvedUserId]
                    )
                    : null;

                $email = $existingUser
                    ? (string) $existingUser['email']
                    : (str_contains($rawEmail, '@') ? $rawEmail : $rawEmail . '@' . APP_DOMAIN);

                // Resolve plan by name
                $planId = null;
                if ($planName !== '') {
                    $plan = Database::queryOne(
                        'SELECT id FROM `Plan` WHERE name LIKE :n LIMIT 1',
                        [':n' => '%' . $planName . '%']
                    );
                    if ($plan) {
                        $planId = (int) $plan['id'];
                    }
                }

                // Dates & amounts
                $actDate = CsvHelper::parseDate($activationDate, $today) ?? $today;
                $payDate = CsvHelper::parseDate($lastPayDate, $actDate) ?? $actDate;
                $renDate = CsvHelper::parseDate($renewalDate, null);

                $totalRaw = CsvHelper::parseAmount($totalAmountStr);
                $baseRaw  = CsvHelper::parseAmount($baseAmount);
                $gstRaw   = CsvHelper::parseAmount($gstAmount);
                if ($totalRaw <= 0 && $baseRaw > 0) {
                    $totalRaw = round($baseRaw + $gstRaw, 2) ?: round($baseRaw * 1.18, 2);
                }
                if ($baseRaw <= 0 && $totalRaw > 0) {
                    $baseRaw = round($totalRaw / 1.18, 2);
                    $gstRaw  = round($totalRaw - $baseRaw, 2);
                }
                $payAmt = $totalRaw;

                $invStatus = in_array($rawStatus, ['PENDING', 'UNPAID', 'OVERDUE', 'FAILED', 'REFUNDED', 'CANCELLED', 'VOID', 'DRAFT'], true)
                    ? $rawStatus
                    : 'PAID';

                // Name / password
                $fullName  = $name ?: explode('@', $email)[0];
                $nameParts = explode(' ', $fullName, 2);
                $fName     = $firstName ?: ($nameParts[0] ?? $fullName);
                $lName     = $lastName  ?: ($nameParts[1] ?? '.');
                $firstName = $fName;
                $lastName  = $lName;
                $basePass  = preg_replace('/[^a-z0-9]/i', '', $fName);
                $plain     = $password ?: (ucfirst(strtolower($basePass)) . date('Y') . '!');
                $hash      = password_hash($plain, PASSWORD_BCRYPT);

                $recordInvoice = function (int $uid, bool $isUpdate) use (
                    $payAmt, $invNumRaw, $baseRaw, $gstRaw, $payDate, $renDate, $planName,
                    $invStatus, $notes, $companyName, $gstNumber, $billingAddress,
                    $city, $stateVal, $zipCode, $createdBy
                ): void {
                    if ($payAmt <= 0) {
                        return;
                    }
                    $invNum = $invNumRaw;
                    if ($invNum === '' || in_array(strtoupper($invNum), ['-', '--', 'N/A', 'NA', 'NONE', 'NIL', 'NULL', '.', '0'], true)) {
                        $invNum = 'INV-CSV-' . strtoupper(bin2hex(random_bytes(4)));
                    }
                    $invNum = substr($invNum, 0, 100);
                    $base   = $baseRaw > 0 ? $baseRaw : round($payAmt / 1.18, 2);
                    $gst    = $gstRaw  > 0 ? $gstRaw  : round($payAmt - $base, 2);
                    $defaultNote = $isUpdate ? 'Imported via Customer CSV (Updated User)' : 'Imported via Customer CSV';

                    Database::insert(
                        'INSERT INTO `invoices` (userId, invoiceNumber, invoiceDate, paymentDate, renewalDate, planName, itemDetails, baseAmount, gstAmount, totalAmount, currency, status, source, notes, createdBy)
                         VALUES (:uid, :inv, :idate, :pdate, :rdate, :plan, :item, :base, :gst, :total, \'INR\', :status, \'MANUAL\', :notes, :createdBy)',
                        [
                            ':uid'       => $uid,
                            ':inv'       => $invNum,
                            ':idate'     => $payDate,
                            ':pdate'     => $payDate,
                            ':rdate'     => $renDate,
                            ':plan'      => $planName ?: 'Cloud Storage',
                            ':item'      => $planName ?: 'Imported via Customer CSV',
                            ':base'      => $base,
                            ':gst'       => $gst,
                            ':total'     => $payAmt,
                            ':status'    => $invStatus,
                            ':notes'     => implode(' | ', array_filter([
                                $notes ?: $defaultNote,
                                $companyName ? "Company: {$companyName}" : null,
                                $gstNumber   ? "GST: {$gstNumber}"       : null,
                                $billingAddress ? "Addr: {$billingAddress}, {$city}, {$stateVal} {$zipCode}" : null,
                            ])),
                            ':createdBy' => $createdBy,
                        ]
                    );
                };

                $wsStatus        = ($status === 'SUSPENDED') ? 'SUSPENDED' : 'ACTIVE';
                $wsBillingPeriod = in_array($billingPeriod, ['monthly', 'yearly'], true) ? $billingPeriod : 'yearly';
                $createWorkspace = static function (int $targetUid) use (
                    $planId, $wsStatus, $wsBillingPeriod, $renDate, $payDate
                ): void {
                    $now       = date('Y-m-d H:i:s');
                    $wsRenDate = $renDate ?? date('Y-m-d', strtotime($payDate . ($wsBillingPeriod === 'monthly' ? ' +1 month' : ' +1 year')));
                    Database::insert(
                        'INSERT INTO `Workspace` (userId, planId, status, billingPeriod, renewalDate, createdAt, updatedAt)
                         VALUES (:uid, :pid, :status, :bp, :renewal, :now1, :now2)',
                        [
                            ':uid'     => $targetUid,
                            ':pid'     => $planId,
                            ':status'  => $wsStatus,
                            ':bp'      => $wsBillingPeriod,
                            ':renewal' => $wsRenDate . ' 00:00:00',
                            ':now1'    => $now,
                            ':now2'    => $now,
                        ]
                    );
                };

                // Check if user already exists -> UPDATE details + record invoice
                if ($existingUser) {
                    try {
                        $userId = (int) $existingUser['id'];

                        // Update User table fields if provided
                        $userUpdates = [];
                        $userParams  = [':uid' => $userId, ':now' => date('Y-m-d H:i:s')];
                        if ($fullName && $fullName !== explode('@', $email)[0]) {
                            $userUpdates[] = 'name = :name';
                            $userParams[':name'] = $fullName;
                        }
                        if ($recoveryEmail) {
                            $userUpdates[] = 'recoveryEmail = :rec';
                            $userParams[':rec'] = $recoveryEmail;
                        }
                        if ($mobilePhone) {
                            $userUpdates[] = 'recoveryPhone = :phone';
                            $userParams[':phone'] = $mobilePhone;
                        }
                        if ($password) {
                            $userUpdates[] = 'passwordHash = :hash';
                            $userParams[':hash'] = password_hash($password, PASSWORD_BCRYPT);
                        }
                        if (!empty($userUpdates)) {
                            $userUpdates[] = 'updatedAt = :now';
                            Database::execute(
                                'UPDATE `User` SET ' . implode(', ', $userUpdates) . ' WHERE id = :uid',
                                $userParams
                            );
                        }

                        // Update or create Workspace
                        $ws = Database::queryOne(
                            'SELECT id FROM `Workspace` WHERE userId = :uid ORDER BY id DESC LIMIT 1',
                            [':uid' => $userId]
                        );
                        if ($ws) {
                            $wsUpdates = ['updatedAt = :now'];
                            $wsParams  = [':wsid' => $ws['id'], ':now' => date('Y-m-d H:i:s')];
                            if ($planId) {
                                $wsUpdates[] = 'planId = :pid';
                                $wsParams[':pid'] = $planId;
                            }
                            if ($status) {
                                $wsUpdates[] = 'status = :status';
                                $wsParams[':status'] = $wsStatus;
                            }
                            Database::execute(
                                'UPDATE `Workspace` SET ' . implode(', ', $wsUpdates) . ' WHERE id = :wsid',
                                $wsParams
                            );
                        } else {
                            $createWorkspace($userId);
                        }

                        // Sync recovery details to Google Workspace
                        if ($recoveryEmail || $mobilePhone) {
                            try { GoogleWorkspaceService::updateRecovery($email, $recoveryEmail ?: null, $mobilePhone ?: null); }
                            catch (Throwable $re) { /* non-fatal */ }
                        }

                        // Record invoice in transaction history if payment amount present
                        $recordInvoice($userId, true);

                        $syncCandidate = in_array($invStatus, ['CANCELLED', 'VOID', 'REFUNDED', 'FAILED'], true) ? null : $renDate;
                        CsvHelper::syncWorkspaceRenewalFromInvoices($userId, null, $syncCandidate);

                        AuditService::log('IMPORT_CUSTOMER_CSV', null, null, ['detail' => "CSV updated {$email} → User #{$userId}"]);
                        $imported++;
                        $updatedCount++;
                        $results[] = [
                            'email'    => $email,
                            'password' => $password ?: '(Password unchanged)',
                            'success'  => true,
                            'updated'  => true,
                        ];
                        continue;

                    } catch (Throwable $e) {
                        $skipped++;
                        $errors[] = "Row {$rowNumber} ({$email}): " . $e->getMessage();
                        $results[] = ['email' => $email, 'success' => false, 'error' => $e->getMessage()];
                        continue;
                    }
                }

                // Referral code
                $baseRef = strtoupper(preg_replace('/[^A-Z0-9]/', '', $basePass));
                if (strlen($baseRef) < 4) $baseRef = str_pad($baseRef, 4, 'U');
                else $baseRef = substr($baseRef, 0, 4);
                $refCode = $baseRef . date('Y');
                for ($a = 1; $a <= 10; $a++) {
                    if (!Database::queryOne('SELECT id FROM `User` WHERE referralCode = :c', [':c' => $refCode])) break;
                    $refCode = $baseRef . mt_rand(1000, 9999);
                }

                try {
                    // Try Google Workspace provisioning (non-fatal)
                    try {
                        GoogleWorkspaceService::createUser($email, $firstName, $lastName, $ou, $plain);
                        if ($recoveryEmail || $mobilePhone) {
                            try { GoogleWorkspaceService::updateRecovery($email, $recoveryEmail ?: null, $mobilePhone ?: null); }
                            catch (Throwable $re) { /* non-fatal */ }
                        }
                    } catch (Throwable $ge) {
                        $msg = $ge->getMessage();
                        if (!str_contains($msg, 'Entity already exists') && !str_contains($msg, 'duplicate')) {
                            Logger::warn("[importCustomersCsv] GWS: {$msg}");
                        }
                    }

                    $userId = Database::insert(
                        'INSERT INTO `User` (name, email, recoveryEmail, recoveryPhone, passwordHash, role, referralCode, walletBalance, passwordResetRequired, first_login, createdAt, updatedAt)
                         VALUES (:name, :email, :rec, :phone, :hash, \'USER\', :code, 0, 1, 1, :act1, :act2)',
                        [
                            ':name'  => $fullName,
                            ':email' => $email,
                            ':rec'   => $recoveryEmail ?: null,
                            ':phone' => $mobilePhone ?: null,
                            ':hash'  => $hash,
                            ':code'  => $refCode,
                            ':act1'  => $actDate . ' 00:00:00',
                            ':act2'  => $actDate . ' 00:00:00',
                        ]
                    );

                    // Cache newly created user so subsequent CSV rows for the same customer update instead of colliding
                    $userCache[strtolower($email)] = $userId;
                    $userCache[$rawEmail] = $userId;

                    $createWorkspace($userId);

                    // Record last payment as invoice if amount provided
                    $recordInvoice($userId, false);

                    $syncCandidate = in_array($invStatus, ['CANCELLED', 'VOID', 'REFUNDED', 'FAILED'], true) ? null : $renDate;
                    CsvHelper::syncWorkspaceRenewalFromInvoices($userId, null, $syncCandidate);

                    AuditService::log('IMPORT_CUSTOMER_CSV', null, null, ['detail' => "CSV imported {$email} → User #{$userId}"]);
                    $imported++;
                    $createdCount++;
                    $results[] = ['email' => $email, 'password' => $plain, 'success' => true, 'updated' => false];

                } catch (Throwable $e) {
                    $skipped++;
                    $errors[] = "Row {$rowNumber} ({$email}): " . $e->getMessage();
                    $results[] = ['email' => $email, 'success' => false, 'error' => $e->getMessage()];
                }
            }
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }

        if (!$hasDataRows) {
            Response::error('CSV file is empty or missing data rows', 400);
        }

        Response::json([
            'success'   => true,
            'totalRows' => $totalRows,
            'imported'  => $imported,
            'created'   => $createdCount,
            'updated'   => $updatedCount,
            'skipped'   => $skipped,
            'errors'    => $errors,
            'results'   => $results,
        ]);
    }

        public function createManualExistingUser(Request $req): void
    {
        $this->requireRight($req, 'canCreateGoogleUser', 'Forbidden: You do not have permission to create Google Workspace users');
        $rawEmail = strtolower(trim((string) ($req->body['email'] ?? $req->body['username'] ?? '')));
        if (!$rawEmail) {
            Response::error('Username or email is required', 400);
        }

        if (!str_contains($rawEmail, '@')) {
            $email = $rawEmail . '@' . APP_DOMAIN;
            $username = $rawEmail;
        } else {
            $email = $rawEmail;
            $username = explode('@', $rawEmail)[0];
        }

        $existingUser = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $email]);
        if ($existingUser) {
            Response::error("An active user with email {$email} already exists.", 409);
        }

        $fullName = trim((string) ($req->body['name'] ?? '')) ?: $username;
        $nameParts = explode(' ', $fullName, 2);
        $firstName = $nameParts[0] ?? $username;
        $lastName  = $nameParts[1] ?? '.';

        $customPass = trim((string) ($req->body['password'] ?? ''));
        $basePass = preg_replace('/[^a-z0-9]/i', '', $firstName ?: $username);
        $defaultPass = ucfirst(strtolower($basePass)) . date('Y') . '!';
        $plainPassword = $customPass ?: $defaultPass;
        $passwordHash = password_hash($plainPassword, PASSWORD_BCRYPT);

        $recoveryEmail = trim((string) ($req->body['recoveryEmail'] ?? '')) ?: null;
        $recoveryPhone = trim((string) ($req->body['recoveryPhone'] ?? '')) ?: null;
        $planId = !empty($req->body['planId']) ? (int) $req->body['planId'] : null;
        $activationDate = (string) ($req->body['activationDate'] ?? date('Y-m-d'));
        $lastPaymentDate = (string) ($req->body['lastPaymentDate'] ?? date('Y-m-d'));
        $lastPaymentAmt = (float) ($req->body['lastPaymentAmount'] ?? 0);
        $renewalDate = (string) ($req->body['renewalDate'] ?? date('Y-m-d', strtotime($lastPaymentDate . ' +1 year')));
        $notes = (string) ($req->body['notes'] ?? '');
        $status = strtoupper((string) ($req->body['status'] ?? 'ACTIVE')) === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
        $ou = (string) ($req->body['ou'] ?? '/');

        // Provision on Google Workspace (or link if already exists)
        try {
            GoogleWorkspaceService::createUser($email, $firstName, $lastName, $ou, $plainPassword);
            if ($recoveryEmail || $recoveryPhone) {
                try {
                    GoogleWorkspaceService::updateRecovery($email, $recoveryEmail, $recoveryPhone);
                } catch (Throwable $re) {
                    Logger::warn("[createManualExistingUser] Failed to set recovery info: " . $re->getMessage());
                }
            }
        } catch (Throwable $ge) {
            $msg = $ge->getMessage();
            if (!str_contains($msg, 'Entity already exists') && !str_contains($msg, 'duplicate')) {
                Logger::warn("[createManualExistingUser] Google Workspace warning: " . $msg);
            }
        }

        // Referral code
        $baseRef = strtoupper(preg_replace('/[^A-Z0-9]/', '', $basePass));
        if (strlen($baseRef) < 4) $baseRef = str_pad($baseRef, 4, 'U');
        else $baseRef = substr($baseRef, 0, 4);
        $referralCode = $baseRef . date('Y');
        for ($attempt = 1; $attempt <= 10; $attempt++) {
            $conflict = Database::queryOne('SELECT id FROM `User` WHERE referralCode = :code', [':code' => $referralCode]);
            if (!$conflict) break;
            $referralCode = $baseRef . mt_rand(1000, 9999);
        }

        $now = date('Y-m-d H:i:s');
        $userId = Database::insert(
            'INSERT INTO `User` (name, email, recoveryEmail, recoveryPhone, passwordHash, role, referralCode, walletBalance, passwordResetRequired, first_login, createdAt, updatedAt)
             VALUES (:name, :email, :recEmail, :recPhone, :hash, \'USER\', :code, 0, 1, 1, :actDate1, :actDate2)',
            [
                ':name'     => $fullName,
                ':email'    => $email,
                ':recEmail' => $recoveryEmail,
                ':recPhone' => $recoveryPhone,
                ':hash'     => $passwordHash,
                ':code'     => $referralCode,
                ':actDate1' => $activationDate . ' 00:00:00',
                ':actDate2' => $activationDate . ' 00:00:00',
            ]
        );

        // Create Workspace
        $domainPart = explode('@', $email)[1] ?? APP_DOMAIN;
        Database::insert(
            'INSERT INTO `Workspace` (userId, domain, primaryEmail, planId, status, orgUnitPath, renewalDate, createdAt, updatedAt)
             VALUES (:uid, :domain, :email, :pid, :status, :ou, :renewal, :now1, :now2)',
            [
                ':uid'     => $userId,
                ':domain'  => $domainPart,
                ':email'   => $email,
                ':pid'     => $planId,
                ':status'  => $status,
                ':ou'      => $ou,
                ':renewal' => $renewalDate . ' 00:00:00',
                ':now1'    => $now,
                ':now2'    => $now,
            ]
        );

        // Historical order
        if ($lastPaymentAmt > 0) {
            Database::insert(
                'INSERT INTO `Order` (userId, planId, amount, currency, status, paymentId, gatewayTxId, createdAt, updatedAt)
                 VALUES (:uid, :pid, :amt, \'INR\', \'PAID\', :payId, \'MANUAL_IMPORT\', :payDate, :payDate)',
                [
                    ':uid'     => $userId,
                    ':pid'     => $planId,
                    ':amt'     => $lastPaymentAmt,
                    ':payId'   => 'MANUAL-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8)),
                    ':payDate' => $lastPaymentDate . ' 12:00:00',
                ]
            );
        }

        // Upsert into ExistingUser
        $existingRecord = Database::queryOne('SELECT id FROM `ExistingUser` WHERE username = :u', [':u' => $email]);
        if ($existingRecord) {
            Database::execute(
                'UPDATE `ExistingUser` SET linkedUserId = :uid, firstName = :fn, lastName = :ln, activePlanId = :pid, status = :st, recoveryEmail = :re, recoveryPhone = :rp, notes = :notes, updatedAt = :now WHERE id = :id',
                [
                    ':uid'   => $userId,
                    ':fn'    => $firstName,
                    ':ln'    => $lastName,
                    ':pid'   => $planId,
                    ':st'    => $status,
                    ':re'    => $recoveryEmail,
                    ':rp'    => $recoveryPhone,
                    ':notes' => $notes,
                    ':now'   => $now,
                    ':id'    => $existingRecord['id'],
                ]
            );
            $euId = (int) $existingRecord['id'];
        } else {
            $euId = (int) Database::insert(
                'INSERT INTO `ExistingUser` (username, firstName, lastName, status, activePlanId, ou, recoveryEmail, recoveryPhone, linkedUserId, notes, createdAt, updatedAt)
                 VALUES (:u, :fn, :ln, :st, :pid, :ou, :re, :rp, :uid, :notes, :now1, :now2)',
                [
                    ':u'     => $email,
                    ':fn'    => $firstName,
                    ':ln'    => $lastName,
                    ':st'    => $status,
                    ':pid'   => $planId,
                    ':ou'    => $ou,
                    ':re'    => $recoveryEmail,
                    ':rp'    => $recoveryPhone,
                    ':uid'   => $userId,
                    ':notes' => $notes,
                    ':now1'  => $now,
                    ':now2'  => $now,
                ]
            );
        }

        AuditService::log('MANUAL_USER_ADDED', null, $req->ip ?? '', [
            'userId' => $userId,
            'email'  => $email,
            'planId' => $planId,
            'status' => $status,
        ]);

        Response::json([
            'success'       => true,
            'id'            => $euId,
            'userId'        => $userId,
            'email'         => $email,
            'plainPassword' => $plainPassword,
            'message'       => "User {$email} successfully created with full details!",
        ]);
    }

    public function updateExistingUser(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('Existing user ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canEditProfile'])) {
                Response::error('Forbidden: You do not have permission to edit users', 403);
            }
        }

        $eu = Database::queryOne('SELECT * FROM `ExistingUser` WHERE id = :id', [':id' => $id]);
        if (!$eu) Response::error('ExistingUser record not found', 404);

        $fullName  = trim((string) ($req->body['name'] ?? ''));
        $firstName = trim((string) ($req->body['firstName'] ?? ''));
        $lastName  = trim((string) ($req->body['lastName']  ?? ''));
        if ($fullName && (!$firstName && !$lastName)) {
            $parts = explode(' ', $fullName, 2);
            $firstName = $parts[0] ?? '';
            $lastName  = $parts[1] ?? '';
        }
        if (!$fullName && ($firstName || $lastName)) {
            $fullName = trim("$firstName $lastName");
        }

        $recoveryEmail = trim((string) ($req->body['recoveryEmail'] ?? '')) ?: null;
        $recoveryPhone = trim((string) ($req->body['recoveryPhone'] ?? '')) ?: null;
        if ($recoveryEmail && !filter_var($recoveryEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid recovery email address format', 400);
        }

        $planId      = !empty($req->body['planId']) ? (int) $req->body['planId'] : ($eu['activePlanId'] ? (int)$eu['activePlanId'] : null);
        $status      = strtoupper(trim((string) ($req->body['status'] ?? $eu['status'] ?? 'ACTIVE')));
        $status      = ($status === 'SUSPENDED') ? 'SUSPENDED' : 'ACTIVE';
        if ($status === 'SUSPENDED' && ($eu['status'] ?? '') !== 'SUSPENDED') {
            $callerRole = strtoupper($req->user['role'] ?? '');
            if ($callerRole !== 'SUPERADMIN') {
                Response::error('Forbidden: Only SUPERADMIN can suspend accounts', 403);
            }
            $protectedEmails = array_unique(array_map('strtolower', [
                GoogleWorkspaceService::getAdminEmail(),
                'admin@' . APP_DOMAIN,
            ]));
            if (in_array(strtolower(trim((string) ($eu['username'] ?? ''))), $protectedEmails, true)) {
                Response::error('Cannot suspend the Google Workspace admin account', 403);
            }
        }
        $ou          = trim((string) ($req->body['ou'] ?? $eu['ou'] ?? '/')) ?: '/';
        $notes       = trim((string) ($req->body['notes'] ?? $eu['notes'] ?? ''));
        $renewalDate = !empty($req->body['renewalDate']) ? date('Y-m-d H:i:s', strtotime((string)$req->body['renewalDate'])) : null;
        $customPass  = trim((string) ($req->body['password'] ?? ''));

        $now = date('Y-m-d H:i:s');

        // 1. Update ExistingUser table
        Database::execute(
            'UPDATE `ExistingUser` SET firstName = :fn, lastName = :ln, recoveryEmail = :re, recoveryPhone = :rp, activePlanId = :pid, status = :st, ou = :ou, notes = :nt, updatedAt = :now WHERE id = :id',
            [
                ':fn'  => $firstName ?: $eu['firstName'],
                ':ln'  => $lastName ?: $eu['lastName'],
                ':re'  => $recoveryEmail,
                ':rp'  => $recoveryPhone,
                ':pid' => $planId,
                ':st'  => $status,
                ':ou'  => $ou,
                ':nt'  => $notes,
                ':now' => $now,
                ':id'  => $id,
            ]
        );

        // 2. If linked to portal User, update User & Workspace
        $linkedId = $eu['linkedUserId'];
        if (!$linkedId) {
            $portalUser = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $eu['username']]);
            if ($portalUser) {
                $linkedId = (int) $portalUser['id'];
                Database::execute('UPDATE `ExistingUser` SET linkedUserId = :uid WHERE id = :id', [':uid' => $linkedId, ':id' => $id]);
            }
        }

        if ($linkedId) {
            // Update User
            $userUpdateSql = 'UPDATE `User` SET name = :name, recoveryEmail = :re, recoveryPhone = :rp, isDisabled = :dis, updatedAt = :now';
            $userParams = [
                ':name' => $fullName ?: ($eu['firstName'] . ' ' . $eu['lastName']),
                ':re'   => $recoveryEmail,
                ':rp'   => $recoveryPhone,
                ':dis'  => ($status === 'SUSPENDED') ? 1 : 0,
                ':now'  => $now,
                ':uid'  => $linkedId,
            ];
            if ($customPass !== '' && strlen($customPass) >= 6) {
                $userUpdateSql .= ', passwordHash = :pass';
                $userParams[':pass'] = password_hash($customPass, PASSWORD_BCRYPT);
            }
            if ($planId) {
                $planRow = Database::queryOne('SELECT storageGB FROM `Plan` WHERE id = :pid', [':pid' => $planId]);
                if ($planRow && (int)$planRow['storageGB'] > 0) {
                    $userUpdateSql .= ', storageLimit = :slim';
                    $userParams[':slim'] = (int)$planRow['storageGB'] * 1024 * 1024 * 1024;
                }
            }
            $userUpdateSql .= ' WHERE id = :uid';
            Database::execute($userUpdateSql, $userParams);

            // Update Workspace (create if missing so Renewal Due can be set from Import Users edit)
            $ws = Database::queryOne('SELECT id FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1', [':uid' => $linkedId]);
            if ($ws) {
                $wsSql = 'UPDATE `Workspace` SET status = :st, updatedAt = :now';
                $wsParams = [
                    ':st'  => $status,
                    ':now' => $now,
                    ':wid' => $ws['id'],
                ];
                if ($planId) {
                    $wsSql .= ', planId = :pid';
                    $wsParams[':pid'] = $planId;
                }
                if ($renewalDate) {
                    $wsSql .= ', renewalDate = :rd';
                    $wsParams[':rd'] = $renewalDate;
                }
                $wsSql .= ' WHERE id = :wid';
                Database::execute($wsSql, $wsParams);
            } elseif ($renewalDate || $planId) {
                Database::insert(
                    'INSERT INTO `Workspace` (userId, planId, status, renewalDate, createdAt, updatedAt)
                     VALUES (:uid, :pid, :status, :renewal, :now1, :now2)',
                    [
                        ':uid'     => $linkedId,
                        ':pid'     => $planId,
                        ':status'  => $status,
                        ':renewal' => $renewalDate,
                        ':now1'    => $now,
                        ':now2'    => $now,
                    ]
                );
            }
        }

        // 3. Sync to Google Workspace if provisioned
        $wsEmail = $eu['username'];
        $googleSynced = false;
        if (GoogleWorkspaceService::isProvisioned($wsEmail)) {
            if ($firstName || $lastName) {
                GoogleWorkspaceService::updateName($wsEmail, $firstName ?: explode('@', $wsEmail)[0], $lastName);
            }
            if ($recoveryEmail || $recoveryPhone) {
                GoogleWorkspaceService::updateRecovery($wsEmail, $recoveryEmail, $recoveryPhone);
            }
            if ($customPass !== '' && strlen($customPass) >= 8) {
                GoogleWorkspaceService::updatePassword($wsEmail, $customPass);
            }
            if ($status === 'SUSPENDED') {
                GoogleWorkspaceService::suspendUser($wsEmail);
            } else {
                GoogleWorkspaceService::unsuspendUser($wsEmail);
            }
            $googleSynced = true;
        }

        AuditService::log('ADMIN_EXISTING_USER_UPDATED', $req->user['userId'] ?? null, $req->ip, [
            'existingUserId' => $id,
            'username'       => $eu['username'],
            'linkedUserId'   => $linkedId,
            'planId'         => $planId,
            'status'         => $status,
            'passwordReset'  => $customPass !== '',
            'googleSynced'   => $googleSynced,
        ]);

        Response::json([
            'success'      => true,
            'message'      => 'User updated successfully',
            'googleSynced' => $googleSynced,
        ]);
    }

    // ── Assign user to distributor ─────────────────────────────────────────────

    public function assignUserToDistributor(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        $distributorId = $req->body['distributorId'] ?? null;

        $user = Database::queryOne('SELECT id, email FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user)
            Response::error('User not found', 404);

        if ($distributorId === null || $distributorId === '') {
            // Remove distributor assignment
            Database::execute(
                'UPDATE `User` SET distributorId = NULL, updatedAt = :now WHERE id = :id',
                [':now' => date('Y-m-d H:i:s'), ':id' => $userId]
            );
            AuditService::log('UNASSIGN_DISTRIBUTOR', null, null, ['detail' => "Removed distributor from user #{$userId} ({$user['email']})"]);
            Response::json(['success' => true, 'message' => 'Distributor assignment removed.']);
        }

        $distributorId = (int) $distributorId;
        $dist = Database::queryOne('SELECT id, name FROM "Distributor" WHERE id = :id', [':id' => $distributorId]);
        if (!$dist)
            Response::error('Distributor not found', 404);

        Database::execute(
            'UPDATE `User` SET distributorId = :did, updatedAt = :now WHERE id = :id',
            [':did' => $distributorId, ':now' => date('Y-m-d H:i:s'), ':id' => $userId]
        );

        AuditService::log('ASSIGN_DISTRIBUTOR', null, null, ['detail' => "Assigned user #{$userId} ({$user['email']}) to distributor #{$distributorId} ({$dist['name']})"]);
        Response::json(['success' => true, 'message' => "User assigned to distributor {$dist['name']}."]);
    }

    // ── Assign referrer to a user (manual retroactive link) ───────────────────

    public function assignReferrer(Request $req): void
    {
        $refereeId  = (int) ($req->params['id'] ?? 0);
        $referrerId = isset($req->body['referrerId']) && $req->body['referrerId'] !== null && $req->body['referrerId'] !== ''
            ? (int) $req->body['referrerId'] : null;
        $applyCredit = (bool) ($req->body['applyCredit'] ?? false);

        $referee = Database::queryOne(
            'SELECT id, name, email FROM `User` WHERE id = :id',
            [':id' => $refereeId]
        );
        if (!$referee) Response::error('User not found', 404);

        if ($referrerId === null) {
            // Remove link: delete manual ReferralLog entries for this referee
            Database::execute(
                'DELETE FROM `ReferralLog` WHERE refereeId = :rid AND type = \'MANUAL_ASSIGN\'',
                [':rid' => $refereeId]
            );
            AuditService::log('UNASSIGN_REFERRER', null, null, ['detail' => "Removed referrer link from user #{$refereeId}"]);
            Response::json(['success' => true]);
        }

        if ($referrerId === $refereeId) Response::error('A user cannot refer themselves', 422);

        $referrer = Database::queryOne(
            'SELECT id, name, email, walletBalance FROM `User` WHERE id = :id',
            [':id' => $referrerId]
        );
        if (!$referrer) Response::error('Referrer not found', 404);

        // Check for existing link
        $exists = Database::queryOne(
            'SELECT id FROM `ReferralLog` WHERE refereeId = :rid',
            [':rid' => $refereeId]
        );
        if ($exists) Response::error('This user is already linked to a referrer', 409);

        // Compute credit if requested
        $creditApplied = 0.0;
        if ($applyCredit) {
            $order = Database::queryOne(
                'SELECT o.amount, p.name AS planName FROM `Order` o
                 JOIN `Plan` p ON p.id = o.planId
                 WHERE o.userId = :uid AND o.status = \'PAID\'
                 ORDER BY o.createdAt DESC LIMIT 1',
                [':uid' => $refereeId]
            );
            if ($order) {
                $slab = ConfigService::getPlanReferralSlab($order['planName']);
                $creditApplied = round((float)$order['amount'] * (float)$slab['referrerCredit'], 2);
            }
        }

        $now = date('Y-m-d H:i:s');

        // Ensure type column exists (may be missing on older DB schemas)
        try {
            Database::execute("ALTER TABLE `ReferralLog` ADD COLUMN `type` VARCHAR(50) NULL");
        } catch (\Throwable $_) {}

        try {
            Database::execute(
                'INSERT INTO `ReferralLog`
                 (referrerId, refereeId, orderId, amount, commissionEarned, status, type, referralYear, referrer_credited, createdAt, updatedAt)
                 VALUES (:rid, :eid, NULL, :amt, :comm, \'PAID\', \'MANUAL_ASSIGN\', 1, 1, :now, :now)',
                [
                    ':rid'  => $referrerId,
                    ':eid'  => $refereeId,
                    ':amt'  => 0,
                    ':comm' => $creditApplied,
                    ':now'  => $now,
                ]
            );
        } catch (\Throwable $e) {
            Response::error('Failed to save referral link: ' . $e->getMessage(), 500);
        }

        if ($creditApplied > 0) {
            $creditExp = date('Y-m-d H:i:s', strtotime('+24 months'));
            Database::insert(
                "INSERT INTO `WalletTransaction`
                 (userId, amount, type, source, description, orderId, expires_at, createdAt)
                 VALUES (:uid, :amt, 'CREDIT', 'REFERRAL', :desc, NULL, :exp, :now)",
                [
                    ':uid'  => $referrerId,
                    ':amt'  => $creditApplied,
                    ':desc' => "Referral reward: linked to referee #{$refereeId} ({$referee['email']})",
                    ':exp'  => $creditExp,
                    ':now'  => $now,
                ]
            );
            Database::execute(
                'UPDATE `User` SET walletBalance = walletBalance + :amt, updatedAt = :now WHERE id = :id',
                [':amt' => $creditApplied, ':now' => $now, ':id' => $referrerId]
            );
        }

        AuditService::log('ASSIGN_REFERRER', null, null, [
            'detail' => "Manually linked referee #{$refereeId} ({$referee['email']}) → referrer #{$referrerId} ({$referrer['email']}); credit=₹{$creditApplied}",
        ]);

        Response::json(['success' => true, 'creditApplied' => $creditApplied]);
    }

    public function getReferralAssignments(Request $req): void
    {
        // Ensure the type column exists before querying it
        try {
            $rows = Database::query(
                'SELECT rl.refereeId, rl.referrerId, rl.commissionEarned AS creditApplied, rl.createdAt AS assignedAt,
                        referee.name AS refereeName, referee.email AS refereeEmail,
                        referrer.name AS referrerName, referrer.email AS referrerEmail
                 FROM `ReferralLog` rl
                 JOIN `User` referee  ON referee.id  = rl.refereeId
                 JOIN `User` referrer ON referrer.id = rl.referrerId
                 WHERE rl.type = \'MANUAL_ASSIGN\'
                 ORDER BY rl.createdAt DESC'
            );
            Response::json($rows ?? []);
        } catch (\Throwable $e) {
            Response::json([]);
        }
    }

    // ── Provision Google Workspace account for an existing user ───────────────

    public function provisionGoogleAccount(Request $req): void
    {
        $this->requireRight($req, 'canCreateGoogleUser', 'Forbidden: You do not have permission to provision Google Workspace accounts');
        $userId = (int) ($req->params['id'] ?? 0);

        $user = Database::queryOne('SELECT id, name, email, recoveryEmail FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user)
            Response::error('User not found', 404);

        $wsEmail = $user['email'];
        if (!str_ends_with($wsEmail, '@' . APP_DOMAIN) && !str_ends_with($wsEmail, '@webmydrive.com'))
            Response::error('User email is not a valid domain address — cannot provision Google account.', 400);

        $workspace = Database::queryOne(
            'SELECT w.id, w.planId FROM `Workspace` w WHERE w.userId = :uid ORDER BY w.createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        if (!$workspace)
            Response::error('No workspace found for this user.', 404);

        $plan = Database::queryOne('SELECT name, googleOrgUnit FROM `Plan` WHERE id = :id', [':id' => $workspace['planId']]);
        $orgUnit = $plan['googleOrgUnit'] ?? '/';

        $nameParts = explode(' ', trim($user['name'] ?? ''), 2);
        $firstName = $nameParts[0] ?? '';
        $lastName  = $nameParts[1] ?? '';

        try {
            $tempPassword = GoogleWorkspaceService::createUser($wsEmail, $firstName, $lastName, $orgUnit);
        } catch (Throwable $e) {
            Response::error('Google provisioning failed: ' . $e->getMessage(), 500);
        }

        $recoveryEmail = $user['recoveryEmail'] ?? '';
        if ($recoveryEmail) {
            try {
                GoogleWorkspaceService::updateRecovery($wsEmail, $recoveryEmail, null);
            } catch (Throwable $ignored) {}
        }

        AuditService::log('PROVISION_GOOGLE_ACCOUNT', null, null, [
            'userId' => $userId,
            'email'  => $wsEmail,
        ]);

        Response::json(['success' => true, 'tempPassword' => $tempPassword]);
    }

    // ── Retroactively reprocess a distributor sale for a given order ──────────

    public function reprocessDistributorSale(Request $req): void
    {
        $distributorId = (int) ($req->params['id'] ?? 0);
        $orderId       = (int) ($req->body['orderId'] ?? 0);

        if (!$distributorId || !$orderId)
            Response::error('distributorId and orderId are required', 400);

        $dist = Database::queryOne('SELECT id, name FROM `Distributor` WHERE id = :id', [':id' => $distributorId]);
        if (!$dist)
            Response::error('Distributor not found', 404);

        $order = Database::queryOne(
            'SELECT o.id, o.userId, o.amount FROM `Order` o WHERE o.id = :oid',
            [':oid' => $orderId]
        );
        if (!$order)
            Response::error('Order not found', 404);

        DistributorService::processSale(
            $distributorId,
            (int) $order['userId'],
            $orderId,
            (float) $order['amount']
        );

        AuditService::log('ADMIN_REPROCESS_DISTRIBUTOR_SALE', null, null, [
            'distributorId' => $distributorId,
            'orderId'       => $orderId,
            'userId'        => $order['userId'],
        ]);

        Response::json(['success' => true, 'message' => "Sale for order #{$orderId} reprocessed for distributor {$dist['name']}."]);
    }

    // ── Reassign customer attribution (distributor ↔ user referral ↔ none) ────

    public function reassignAttribution(Request $req): void
    {
        $userId   = (int) ($req->params['id'] ?? 0);
        $type     = strtoupper($req->body['type'] ?? '');
        $targetId = (int) ($req->body['targetId'] ?? 0);

        if (!in_array($type, ['DISTRIBUTOR', 'USER_REFERRAL', 'NONE'], true))
            Response::error('type must be DISTRIBUTOR, USER_REFERRAL, or NONE', 400);

        if (in_array($type, ['DISTRIBUTOR', 'USER_REFERRAL'], true) && !$targetId)
            Response::error('targetId is required for this attribution type', 400);

        $user = Database::queryOne('SELECT id, email, name, distributorId FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user)
            Response::error('User not found', 404);

        $now = date('Y-m-d H:i:s');
        $oldAttribution = $user['distributorId'] ? "distributor:{$user['distributorId']}" : "none";

        $oldDistSales = Database::query(
            'SELECT distributorId, SUM(commissionEarned) AS total
             FROM `DistributorSale`
             WHERE purchasingUserId=:uid AND status=\'COMPLETED\'
             GROUP BY distributorId',
            [':uid' => $userId]
        );
        $oldReferralLogs = Database::query(
            'SELECT referrerId, SUM(commissionEarned) AS total
             FROM `ReferralLog`
             WHERE refereeId=:uid AND status=\'VESTED\'
             GROUP BY referrerId',
            [':uid' => $userId]
        );

        Database::execute(
            'UPDATE `DistributorSale` SET status=\'REASSIGNED\' WHERE purchasingUserId=:uid AND status=\'COMPLETED\'',
            [':uid' => $userId]
        );
        Database::execute(
            'UPDATE `ReferralLog` SET status=\'REASSIGNED\', updatedAt=:now WHERE refereeId=:uid AND status=\'VESTED\'',
            [':now' => $now, ':uid' => $userId]
        );

        foreach ($oldDistSales as $row) {
            $oldDistId = (int) $row['distributorId'];
            $debit     = round((float) $row['total'], 2);
            if ($debit <= 0) continue;
            Database::execute(
                'INSERT INTO `DistributorWalletTx` (distributorId, amount, type, status, description, createdAt)
                 VALUES (:did, :amt, \'DEBIT\', \'COMPLETED\', :desc, :now)',
                [
                    ':did'  => $oldDistId,
                    ':amt'  => $debit,
                    ':desc' => "Commission reversal — attribution reassigned for user #{$userId}",
                    ':now'  => $now,
                ]
            );
            Database::execute(
                'UPDATE `Distributor` SET walletBalance = walletBalance - :amt, updatedAt = :now WHERE id = :id',
                [':amt' => $debit, ':now' => $now, ':id' => $oldDistId]
            );
        }

        foreach ($oldReferralLogs as $row) {
            $oldReferrerId = (int) $row['referrerId'];
            $debit         = round((float) $row['total'], 2);
            if ($debit <= 0) continue;
            Database::execute(
                'INSERT INTO `WalletTransaction` (userId, amount, type, source, description, orderId, createdAt)
                 VALUES (:uid, :amt, \'DEBIT\', \'REFERRAL_REVERSAL\', :desc, NULL, :now)',
                [
                    ':uid'  => $oldReferrerId,
                    ':amt'  => $debit,
                    ':desc' => "Commission reversal — referred user #{$userId} attribution reassigned",
                    ':now'  => $now,
                ]
            );
            Database::execute(
                'UPDATE `User` SET walletBalance = walletBalance - :amt, updatedAt = :now WHERE id = :id',
                [':amt' => $debit, ':now' => $now, ':id' => $oldReferrerId]
            );
        }

        Database::execute(
            'UPDATE `User` SET distributorId=NULL, updatedAt=:now WHERE id=:id',
            [':now' => $now, ':id' => $userId]
        );

        $newAttribution = 'none';

        if ($type === 'DISTRIBUTOR') {
            $dist = Database::queryOne('SELECT id, name FROM `Distributor` WHERE id=:id', [':id' => $targetId]);
            if (!$dist)
                Response::error('Distributor not found', 404);

            Database::execute(
                'UPDATE `User` SET distributorId=:did, updatedAt=:now WHERE id=:id',
                [':did' => $targetId, ':now' => $now, ':id' => $userId]
            );

            $orders = Database::query(
                'SELECT id, amount FROM `Order` WHERE userId=:uid AND status=\'PAID\' ORDER BY createdAt ASC',
                [':uid' => $userId]
            );
            foreach ($orders as $order) {
                DistributorService::processSale($targetId, $userId, (int) $order['id'], (float) $order['amount']);
            }

            $newAttribution = "distributor:{$targetId}:{$dist['name']}";

        } elseif ($type === 'USER_REFERRAL') {
            $referrer = Database::queryOne('SELECT id, name, referralCode FROM `User` WHERE id=:id', [':id' => $targetId]);
            if (!$referrer)
                Response::error('Referrer user not found', 404);
            if (!$referrer['referralCode'])
                Response::error('Referrer user has no referral code', 400);

            $firstOrder = Database::queryOne(
                'SELECT id, amount FROM `Order` WHERE userId=:uid AND status=\'PAID\' ORDER BY createdAt ASC LIMIT 1',
                [':uid' => $userId]
            );
            if ($firstOrder) {
                ReferralService::processNewOrder((int) $firstOrder['id'], $userId, $referrer['referralCode']);
            }

            $newAttribution = "user_referral:{$targetId}:{$referrer['name']}";
        }

        AuditService::log('REASSIGN_ATTRIBUTION', null, null, [
            'userId'                   => $userId,
            'userEmail'                => $user['email'],
            'oldAttribution'           => $oldAttribution,
            'newAttribution'           => $newAttribution,
            'reversedDistributorSales' => $oldDistSales,
            'reversedReferralLogs'     => $oldReferralLogs,
        ]);

        Response::json(['success' => true, 'message' => "Attribution for {$user['email']} updated to: {$newAttribution}."]);
    }

    // ── Promote user to distributor ────────────────────────────────────────────

    public function promoteUserToDistributor(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        $commissionPct = (float) ($req->body['commissionPct'] ?? 10);
        $tier = (string) ($req->body['tier'] ?? 'Starter');

        $user = Database::queryOne(
            'SELECT id, name, email FROM `User` WHERE id = :id',
            [':id' => $userId]
        );
        if (!$user)
            Response::error('User not found', 404);

        $existing = Database::queryOne(
            'SELECT id FROM "Distributor" WHERE email = :e',
            [':e' => $user['email']]
        );
        if ($existing)
            Response::error('A distributor account already exists for this email.', 409);

        $nameParts = explode(' ', trim($user['name'] ?? $user['email']));
        $rawLetters = strtoupper(preg_replace('/[^A-Z]/', '', $nameParts[0] ?: $user['email']));
        if (strlen($rawLetters) >= 4) {
            $prefix = substr($rawLetters, 0, 4);
            $suffixLen = 2;
        } else {
            $prefix = str_pad($rawLetters, 3, 'D');
            $suffixLen = 3;
        }
        $referralCode = $prefix . str_pad('1', $suffixLen, '0', STR_PAD_LEFT);

        for ($attempt = 1; $attempt <= 10; $attempt++) {
            $conflict = Database::queryOne(
                'SELECT id FROM "Distributor" WHERE referralCode = :code',
                [':code' => $referralCode]
            );
            if (!$conflict)
                break;
            $randNum = mt_rand((int) pow(10, $suffixLen - 1), (int) (pow(10, $suffixLen) - 1));
            $referralCode = $prefix . $randNum;
            if ($attempt === 10)
                throw new RuntimeException('Could not generate unique distributor referral code.');
        }

        $now = date('Y-m-d H:i:s');
        $plainPassword = 'Dist@' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
        $passwordHash = password_hash($plainPassword, PASSWORD_BCRYPT);

        $distId = Database::insert(
            'INSERT INTO "Distributor" (name, email, passwordHash, tier, status, commissionPct, walletBalance, revenueThisYear, referralCode, createdAt, updatedAt)
             VALUES (:name, :email, :hash, :tier, \'ACTIVE\', :pct, 0, 0, :code, :now1, :now2)',
            [
                ':name' => $user['name'] ?? $user['email'],
                ':email' => $user['email'],
                ':hash' => $passwordHash,
                ':tier' => $tier,
                ':pct' => $commissionPct,
                ':code' => $referralCode,
                ':now1' => $now,
                ':now2' => $now,
            ]
        );

        AuditService::log('PROMOTE_TO_DISTRIBUTOR', null, null, ['detail' => "Promoted user #{$userId} ({$user['email']}) to distributor #{$distId}"]);

        $this->autoAssignPromoCode((int)$distId, $user['name'] ?? $user['email'], $referralCode);

        $dist = Database::queryOne('SELECT * FROM "Distributor" WHERE id = :id', [':id' => $distId]);
        Response::json([
            'success' => true,
            'distributor' => $dist,
            'plainPassword' => $plainPassword,
            'message' => 'Distributor account created. Share the password — it will not be shown again.',
        ]);
    }

    private function autoAssignPromoCode(int $distributorId, string $name, string $referralCode): void
    {
        $now = date('Y-m-d H:i:s');

        $existing = Database::queryOne('SELECT id FROM `PromoCode` WHERE code = :c', [':c' => $referralCode]);
        if ($existing) {
            $promoCodeId = (int) $existing['id'];
        } else {
            $promoCodeId = (int) Database::insert(
                'INSERT INTO `PromoCode` (code, name, discountPercent, applicablePlans, status, usesLimit, usesCount, expiresAt, createdAt, updatedAt)
                 VALUES (:c, :n, 0, NULL, \'active\', NULL, 0, NULL, :now1, :now2)',
                [':c' => $referralCode, ':n' => $name . "'s Promo Code", ':now1' => $now, ':now2' => $now]
            );
        }

        Database::execute(
            'UPDATE `DistributorPromoCode` SET isActive = 0, revokedAt = :now WHERE distributorId = :did AND isActive = 1',
            [':now' => $now, ':did' => $distributorId]
        );

        Database::insert(
            'INSERT INTO `DistributorPromoCode` (distributorId, promoCodeId, isFestive, isActive, assignedAt, assignedBy, note)
             VALUES (:did, :pcid, 0, 1, :now, NULL, \'Auto-assigned on account creation\')',
            [':did' => $distributorId, ':pcid' => $promoCodeId, ':now' => $now]
        );
    }

    // ── Vouchers ──────────────────────────────────────────────────────────────

    public function getVouchers(Request $req): void
    {
        $status = strtoupper(trim((string)($req->query['status'] ?? $req->query['filter'] ?? '')));
        $search = trim((string)($req->query['search'] ?? ''));
        $limit  = min(500, max(1, (int)($req->query['limit'] ?? 100)));
        $skip   = max(0, (int)($req->query['skip']  ?? 0));

        $whereClauses = [];
        $params = [];

        if ($status === 'ACTIVE') {
            $whereClauses[] = "v.status = 'ACTIVE' AND (v.expires_at IS NULL OR v.expires_at >= NOW())";
        } elseif ($status === 'EXPIRED') {
            $whereClauses[] = "(v.status = 'EXPIRED' OR (v.status = 'ACTIVE' AND v.expires_at IS NOT NULL AND v.expires_at < NOW()))";
        } elseif ($status === 'USED') {
            $whereClauses[] = "v.status = 'USED'";
        } elseif ($status === 'INACTIVE') {
            $whereClauses[] = "v.status = 'INACTIVE'";
        }

        if ($search !== '') {
            $whereClauses[] = "(v.code LIKE :search OR v.description LIKE :search OR u.name LIKE :search OR u.email LIKE :search OR c.name LIKE :search)";
            $params[':search'] = '%' . $search . '%';
        }

        $whereSql = !empty($whereClauses) ? ('WHERE ' . implode(' AND ', $whereClauses)) : '';

        $vouchers = Database::query(
            "SELECT v.id, v.code, v.value, v.created_by, v.used_by, v.used_at, v.expires_at,
                    v.description, v.createdAt,
                    CASE
                        WHEN v.status = 'USED' THEN 'USED'
                        WHEN v.status = 'INACTIVE' THEN 'INACTIVE'
                        WHEN v.expires_at IS NOT NULL AND v.expires_at < NOW() THEN 'EXPIRED'
                        ELSE v.status
                    END AS status,
                    u.name AS usedByName, u.email AS usedByEmail,
                    c.name AS createdByName
             FROM `Voucher` v
             LEFT JOIN `User` u ON u.id = v.used_by
             LEFT JOIN `User` c ON c.id = v.created_by
             $whereSql
             ORDER BY v.createdAt DESC LIMIT $limit OFFSET $skip",
            $params
        );

        // Aggregate counts across all vouchers for dashboard tabs
        $countsRow = Database::queryOne(
            "SELECT
               COUNT(*) as total,
               COALESCE(SUM(CASE WHEN status = 'ACTIVE' AND (expires_at IS NULL OR expires_at >= NOW()) THEN 1 ELSE 0 END), 0) as active,
               COALESCE(SUM(CASE WHEN status = 'USED' THEN 1 ELSE 0 END), 0) as used,
               COALESCE(SUM(CASE WHEN status = 'EXPIRED' OR (status = 'ACTIVE' AND expires_at IS NOT NULL AND expires_at < NOW()) THEN 1 ELSE 0 END), 0) as expired,
               COALESCE(SUM(CASE WHEN status = 'INACTIVE' THEN 1 ELSE 0 END), 0) as inactive
             FROM `Voucher`"
        );

        $counts = [
            'total'    => (int)($countsRow['total'] ?? 0),
            'active'   => (int)($countsRow['active'] ?? 0),
            'used'     => (int)($countsRow['used'] ?? 0),
            'expired'  => (int)($countsRow['expired'] ?? 0),
            'inactive' => (int)($countsRow['inactive'] ?? 0),
        ];

        Response::json([
            'vouchers' => $vouchers,
            'counts'   => $counts,
            'total'    => $counts['total'],
        ]);
    }

    public function createVouchers(Request $req): void
    {
        $adminId     = $req->user['userId'] ?? null;
        $value       = (float)($req->body['value'] ?? 0);
        $count       = max(1, min(500, (int)($req->body['count'] ?? 1)));
        $expiresAt   = !empty($req->body['expiresAt']) ? (string)$req->body['expiresAt'] : null;
        $description = (string)($req->body['description'] ?? '');

        if ($value <= 0) Response::error('value must be > 0', 400);

        $now     = date('Y-m-d H:i:s');
        $created = [];

        for ($i = 0; $i < $count; $i++) {
            $code = 'WMD' . strtoupper(bin2hex(random_bytes(4)));
            // Ensure uniqueness
            while (Database::queryOne('SELECT id FROM `Voucher` WHERE code = :c', [':c' => $code])) {
                $code = 'WMD' . strtoupper(bin2hex(random_bytes(4)));
            }
            Database::insert(
                "INSERT INTO `Voucher` (code, value, created_by, expires_at, description, status, createdAt)
                 VALUES (:code, :val, :cb, :exp, :desc, 'ACTIVE', :now)",
                [':code' => $code, ':val' => $value, ':cb' => $adminId,
                 ':exp' => $expiresAt, ':desc' => $description, ':now' => $now]
            );
            $created[] = $code;
        }

        AuditService::log('VOUCHERS_CREATED', $adminId, $req->ip ?? '', [
            'count' => $count, 'value' => $value, 'codes' => $created
        ]);

        Response::json(['success' => true, 'codes' => $created, 'count' => count($created)]);
    }

    public function deactivateVoucher(Request $req): void
    {
        $adminId   = $req->user['userId'] ?? null;
        $voucherId = (int)($req->params['id'] ?? 0);
        if (!$voucherId) Response::error('id required', 400);

        $voucher = Database::queryOne('SELECT * FROM `Voucher` WHERE id = :id', [':id' => $voucherId]);
        if (!$voucher) Response::error('Voucher not found', 404);
        if ($voucher['status'] === 'USED') Response::error('Cannot deactivate an already-used voucher', 409);
        if ($voucher['status'] === 'INACTIVE') Response::error('Voucher is already inactive', 400);
        if (!empty($voucher['expires_at']) && strtotime($voucher['expires_at']) < time()) {
            Response::error('Cannot deactivate an expired voucher', 400);
        }

        Database::execute(
            "UPDATE `Voucher` SET status = 'INACTIVE', used_at = NOW() WHERE id = :id",
            [':id' => $voucherId]
        );

        AuditService::log('VOUCHER_DEACTIVATED', $adminId, $req->ip ?? '', ['voucherId' => $voucherId, 'code' => $voucher['code']]);
        Response::json(['success' => true]);
    }

    // ── Price Revision Notice ─────────────────────────────────────────────────

    public function setPriceRevision(Request $req): void
    {
        $adminId      = $req->user['userId'] ?? null;
        $revisionDate = !empty($req->body['revisionDate']) ? (string)$req->body['revisionDate'] : null;
        $message      = (string)($req->body['message'] ?? 'Prices are being revised. Renew before the date to lock current pricing.');

        $globalConfig = ConfigService::getGlobalPlanConfig();
        $globalConfig['priceRevisionDate']    = $revisionDate;
        $globalConfig['priceRevisionMessage'] = $message;
        ConfigService::setConfig('GLOBAL_PLAN_SETTINGS', $globalConfig);

        AuditService::log('PRICE_REVISION_SET', $adminId, $req->ip ?? '', [
            'revisionDate' => $revisionDate, 'message' => $message
        ]);

        // Send email notification to all active users (non-fatal)
        if ($revisionDate) {
            try {
                $users = Database::query(
                    "SELECT u.name, u.email, u.displayEmail
                     FROM `User` u
                     JOIN `Workspace` w ON w.userId = u.id AND w.status = 'ACTIVE'
                     WHERE u.role = 'USER' AND u.isDisabled = 0"
                );
                $revisionShow = date('d M Y', strtotime($revisionDate));
                $sentCount = 0;
                $portalBillingUrl = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com') . '/user/plans';
                foreach ($users as $u) {
                    $toEmail    = $u['displayEmail'] ?: $u['email'];
                    $firstName  = explode(' ', trim($u['name'] ?? ''))[0] ?: 'there';
                    $subject    = "WebMyDrive: Price revision on {$revisionShow} — Renew now to lock current pricing";
                    $htmlBody   = "<p>Hi {$firstName},</p>"
                        . "<p>{$message}</p>"
                        . "<p><strong>Renewal deadline: {$revisionShow}</strong></p>"
                        . "<p><a href='{$portalBillingUrl}'>Renew Now &rarr;</a></p>"
                        . "<p>Team WebMyDrive</p>";
                    $plainBody  = "Hi {$firstName},\n\n{$message}\n\nRenewal deadline: {$revisionShow}\nRenew now: {$portalBillingUrl}\n\nTeam WebMyDrive";
                    EmailService::send($toEmail, $subject, $htmlBody, $plainBody);
                    $sentCount++;
                }
                Logger::info("[PriceRevision] Notified $sentCount users");
            } catch (Throwable $e) {
                Logger::error('[PriceRevision] Email send failed (non-fatal): ' . $e->getMessage());
            }
        }

        Response::json(['success' => true, 'revisionDate' => $revisionDate]);
    }

    public function getPriceRevision(Request $req): void
    {
        $config = ConfigService::getGlobalPlanConfig();
        Response::json([
            'revisionDate'    => $config['priceRevisionDate']    ?? null,
            'revisionMessage' => $config['priceRevisionMessage'] ?? null,
        ]);
    }

    // ── Payment Audit ─────────────────────────────────────────────────────────

    public function getPaymentAudit(Request $req): void
    {
        try {
            SalesEntryService::ensureTable();
        } catch (Throwable $e) {
        }

        $rows = Database::query(
            'SELECT o.id, o.amount, o.status, o.createdAt, o.paymentId,
                    u.id AS userId, u.name AS userName, u.email AS userEmail,
                    p.name AS planName,
                    i.invoiceNumber,
                    w.status AS workspaceStatus,
                    w.googleCustomerId,
                    se.id AS salesEntryId,
                    se.entryNumber AS salesEntryNumber,
                    se.creatorRecordId,
                    se.status AS salesEntryStatus
             FROM `Order` o
             JOIN `User` u ON u.id = o.userId
             JOIN `Plan` p ON p.id = o.planId
             LEFT JOIN `SalesEntry` se ON se.orderId = o.id
             LEFT JOIN `invoices` i ON i.orderId = o.id
             LEFT JOIN `Workspace` w ON w.userId = o.userId
             WHERE o.status = \'PAID\'
             ORDER BY o.createdAt DESC
             LIMIT 100'
        );

        $result = array_map(function ($r) {
            // Google status: if user email ends in @webmydrive.com and workspace is ACTIVE → provisioned
            $email = $r['userEmail'] ?? '';
            $wsStatus = $r['workspaceStatus'] ?? '';
            $google = 'unknown';
            $isDomainMatch = str_ends_with($email, '@' . APP_DOMAIN) || str_ends_with($email, '@webmydrive.com');
            if ($isDomainMatch && $wsStatus === 'ACTIVE') {
                $google = 'provisioned';
            } elseif ($wsStatus === 'ACTIVE') {
                $google = 'unknown';
            }

            $creatorRecordId = !empty($r['creatorRecordId'])
                ? $r['creatorRecordId']
                : null;

            return [
                'orderId'          => (int) $r['id'],
                'userId'           => (int) $r['userId'],
                'userName'         => $r['userName'],
                'userEmail'        => $email,
                'planName'         => $r['planName'],
                'amount'           => (float) $r['amount'],
                'paidAt'           => $r['createdAt'],
                'paymentId'        => $r['paymentId'],
                'creatorStatus'    => SalesEntryService::resolveCreatorStatus(
                    $creatorRecordId,
                    $r['salesEntryStatus'] ?? null
                ),
                'creatorRecordId'  => $creatorRecordId,
                'salesEntryId'     => !empty($r['salesEntryId']) ? (int)$r['salesEntryId'] : null,
                'salesEntryNumber' => $r['salesEntryNumber'] ?? null,
                'salesEntryStatus' => $r['salesEntryStatus'] ?? null,
                'invoiceNumber'    => $r['invoiceNumber'],
                'workspaceStatus'  => $wsStatus,
                'googleEmail'      => $isDomainMatch ? $email : null,
                'googleStatus'     => $google,
            ];
        }, $rows);

        Response::json($result);
    }

    public function createSalesEntry(Request $req): void
    {
        $orderId = (int)($req->params['id'] ?? 0);
        if (!$orderId) {
            Response::error('Invalid order ID', 400);
            return;
        }

        try {
            $order = Database::queryOne(
                'SELECT o.*, u.name AS userName, u.email AS userEmail,
                        u.recoveryEmail AS userRecoveryEmail, u.phone AS userPhone,
                        p.name AS planName
                 FROM `Order` o
                 JOIN `User` u ON u.id = o.userId
                 JOIN `Plan` p ON p.id = o.planId
                 WHERE o.id = :id AND o.status = \'PAID\'',
                [':id' => $orderId]
            );

            if (!$order) {
                Response::error('Paid order not found', 404);
                return;
            }

            $existing = Database::queryOne(
                'SELECT * FROM `SalesEntry` WHERE orderId = :oid',
                [':oid' => $orderId]
            );

            $existingStatus = (string) ($existing['status'] ?? '');
            $forceResync = !$existing
                || SalesEntryService::isSimulatedCreatorId($existing['creatorRecordId'] ?? null)
                || $existingStatus === 'CREATOR_FAILED'
                || empty($existing['creatorRecordId']);
            if ($existing && !$forceResync) {
                Response::json([
                    'success'    => true,
                    'salesEntry' => $existing,
                    'message'    => 'Sales entry already exists in Zoho Creator',
                ]);
                return;
            }

            // Prefer checkout customer email/name/meta when available (personal email for Creator/Books).
            $customerEmail = SalesEntryService::resolveBillingEmail([
                $order['userRecoveryEmail'] ?? '',
                $order['userEmail'] ?? '',
            ]);
            $customerName  = (string) ($order['userName'] ?? '');
            $meta          = [];
            $billingPeriod = strtolower((string) ($order['billingPeriod'] ?? 'yearly'));
            try {
                $checkout = Database::queryOne(
                    'SELECT customerEmail, customerName, billingPeriod, checkoutMeta FROM `PendingCheckout` WHERE referenceNumber = :ref ORDER BY id DESC LIMIT 1',
                    [':ref' => $order['gatewayTxId'] ?? '']
                );
                if ($checkout) {
                    if (!empty($checkout['billingPeriod'])) {
                        $billingPeriod = strtolower((string) $checkout['billingPeriod']);
                    }
                    if (!empty($checkout['checkoutMeta'])) {
                        $meta = json_decode((string) $checkout['checkoutMeta'], true) ?: [];
                    }
                    $resolvedEmail = SalesEntryService::resolveBillingEmail([
                        $order['userRecoveryEmail'] ?? '',
                        $meta['recoveryEmail'] ?? '',
                        $checkout['customerEmail'] ?? '',
                        $meta['customerEmail'] ?? '',
                        $order['userEmail'] ?? '',
                    ]);
                    if ($resolvedEmail !== '') {
                        $customerEmail = $resolvedEmail;
                    }
                    $metaFullName = trim(($meta['firstName'] ?? '') . ' ' . ($meta['lastName'] ?? ''));
                    $customerName = ZohoFlowHelper::resolveCustomerName(
                        [$metaFullName, (string) ($checkout['customerName'] ?? ''), (string) ($order['userName'] ?? '')],
                        $customerEmail
                    );
                } else {
                    $customerName = ZohoFlowHelper::resolveCustomerName([(string) ($order['userName'] ?? '')], $customerEmail);
                }
            } catch (Throwable $e) {
                $customerName = ZohoFlowHelper::resolveCustomerName([(string) ($order['userName'] ?? '')], $customerEmail);
            }

            $invPlan = Database::queryOne(
                'SELECT * FROM `Plan` WHERE id = :id',
                [':id' => $order['planId']]
            ) ?? [];
            if ($billingPeriod === 'monthly') {
                $planRate = (float) ($invPlan['priceMonthlyINR'] ?? $invPlan['priceINR'] ?? 0);
            } elseif ($billingPeriod === 'quarterly') {
                $rawQ = (float) ($invPlan['priceQuarterlyINR'] ?? 0);
                if ($rawQ > 0) {
                    $planRate = $rawQ;
                } else {
                    $monthly  = (float) ($invPlan['priceMonthlyINR'] ?? 0);
                    $planRate = $monthly > 0 ? round($monthly * 3 * 0.9, 2) : 0.0;
                }
            } else {
                $planRate = (float) ($invPlan['priceYearlyINR'] ?? $invPlan['priceINR'] ?? 0);
            }
            $discountPct = (float) ($meta['discountPercent'] ?? 0);
            $discountAmt = $planRate > 0 ? round($planRate * $discountPct, 2) : 0.0;

            $existingInv = Database::queryOne(
                'SELECT invoiceNumber FROM `invoices` WHERE orderId = :oid ORDER BY id DESC LIMIT 1',
                [':oid' => $orderId]
            );
            $targetInvoiceNo = (!empty($existingInv['invoiceNumber']) && str_starts_with((string) $existingInv['invoiceNumber'], 'INV-'))
                ? (string) $existingInv['invoiceNumber']
                : ZohoBooksService::allocateNextInvNumber();

            $billingAddr = $meta['billingAddress'] ?? [];
            if (!is_array($billingAddr)) {
                $billingAddr = [];
            }

            $salesEntry = SalesEntryService::syncForOrder($orderId, [
                'userId'          => (int) $order['userId'],
                'planName'        => $order['planName'],
                'customerEmail'   => $customerEmail,
                'customerName'    => $customerName,
                'customerPhone'   => (string) ($meta['customerPhone'] ?? ($order['userPhone'] ?? '')),
                'companyName'     => (string) ($meta['companyName'] ?? ''),
                'gstNumber'       => (string) ($meta['gstNumber'] ?? ''),
                'billingAddress'  => $billingAddr,
                'planRate'        => $planRate,
                'discountPercent' => $discountPct,
                'discountAmount'  => $discountAmt,
                'invoiceNumber'   => $targetInvoiceNo,
                'paymentId'       => $order['paymentId'] ?? '',
                'amount'          => (float) $order['amount'],
            ], true);

            $synced = !SalesEntryService::isSimulatedCreatorId($salesEntry['creatorRecordId'] ?? null);

            Response::json([
                'success'    => true,
                'salesEntry' => $salesEntry,
                'message'    => $synced
                    ? 'Sales entry created in Zoho Creator successfully'
                    : 'Sales entry saved locally (Zoho Creator sync not configured or disabled)',
            ]);
        } catch (Throwable $e) {
            Logger::error("[AdminController] createSalesEntry failed for order {$orderId}: " . $e->getMessage());
            Response::error($e->getMessage() ?: 'Failed to create sales entry', 400);
        }
    }

    public function resendInvoice(Request $req): void
    {
        $orderId = (int)($req->params['id'] ?? 0);

        try {
            $order = Database::queryOne(
                'SELECT o.*, u.name AS userName, u.email AS userEmail,
                        u.recoveryEmail AS userRecoveryEmail,
                        u.phone AS userPhone,
                        p.name AS planName,
                        w.renewalDate, w.billingPeriod
                 FROM `Order` o
                 JOIN `User` u ON u.id = o.userId
                 JOIN `Plan` p ON p.id = o.planId
                 LEFT JOIN `Workspace` w ON w.userId = o.userId
                 WHERE o.id = :id AND o.status = \'PAID\'',
                [':id' => $orderId]
            );

            if (!$order) {
                Response::error('Order not found or not paid', 404);
                return;
            }

            // Re-fetch checkout meta + plan pricing
            $meta = [];
            try {
                $checkout = Database::queryOne(
                    'SELECT checkoutMeta, promoCode FROM `PendingCheckout` WHERE referenceNumber = :ref',
                    [':ref' => $order['gatewayTxId'] ?? '']
                );
                if ($checkout && $checkout['checkoutMeta']) {
                    $meta = json_decode($checkout['checkoutMeta'], true) ?? [];
                }
            } catch (Throwable $e) { /* meta not critical */ }

            // Invoice goes to personal/recovery email, not workspace email
            $recoveryEmail = trim((string)($order['userRecoveryEmail'] ?? ''));
            $customerEmail = trim((string)($meta['customerEmail'] ?? ''));
            $userEmail     = trim((string)($order['userEmail'] ?? ''));
            $invoiceEmail  = SalesEntryService::resolveBillingEmail([
                $recoveryEmail,
                $meta['recoveryEmail'] ?? '',
                $customerEmail,
                $userEmail,
            ]);

            $metaFullName = trim(($meta['firstName'] ?? '') . ' ' . ($meta['lastName'] ?? ''));
            $userName     = ZohoFlowHelper::resolveCustomerName(
                [$metaFullName, (string)($meta['customerName'] ?? ''), (string)($order['userName'] ?? '')],
                $invoiceEmail
            );

            $billingPeriod = $order['billingPeriod'] ?? $meta['billingPeriod'] ?? 'yearly';
            $invPlan = Database::queryOne(
                'SELECT priceINR, priceYearlyINR, priceMonthlyINR FROM `Plan` WHERE id = :id',
                [':id' => $order['planId']]
            ) ?? [];
            $planRate = (float) ($billingPeriod === 'monthly'
                ? ($invPlan['priceMonthlyINR'] ?? $invPlan['priceINR'] ?? 0)
                : ($invPlan['priceYearlyINR']  ?? $invPlan['priceINR'] ?? 0));
            $discountPct = (float) ($meta['discountPercent'] ?? 0);
            $discountAmt = $planRate > 0 ? round($planRate * $discountPct, 2) : 0.0;

            $existingSe = Database::queryOne('SELECT * FROM `SalesEntry` WHERE orderId = :oid', [':oid' => $orderId]);
            $creatorRequired = defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED;
            $preferredInvNo = (string)($existingSe['entryNumber'] ?? '');
            if (
                !$existingSe
                || ($existingSe['status'] ?? '') === 'CREATOR_FAILED'
                || !str_starts_with($preferredInvNo, 'INV-')
                || ($creatorRequired && SalesEntryService::isSimulatedCreatorId($existingSe['creatorRecordId'] ?? null))
            ) {
                Response::error('Sales Entry with a valid INV-26-27-* Invoice No must be created in Zoho Creator before creating/resending an invoice.', 400);
                return;
            }

            $existingSeDetails = !empty($existingSe['details']) ? (json_decode((string)$existingSe['details'], true) ?: []) : [];
            $booksCustomerId   = trim((string)($existingSeDetails['booksCustomerId'] ?? ''));
            if ($booksCustomerId === '') {
                $booksCustomerId = SalesEntryService::resolveUserZohoIds((int)$order['userId'])['booksCustomerId'];
            }

            $invoiceResult = ZohoBooksService::createAndSendInvoice([
                'planName'        => $order['planName'],
                'username'        => $meta['username'] ?? $order['userEmail'],
                'customerName'    => $userName,
                'customerEmail'   => $invoiceEmail,
                'customerPhone'   => $order['userPhone'] ?? ($meta['customerPhone'] ?? ''),
                'companyName'     => $meta['companyName']   ?? '',
                'gstNumber'       => $meta['gstNumber']     ?? '',
                'billingAddress'  => $meta['billingAddress'] ?? [],
                'booksCustomerId' => $booksCustomerId,
                'billingPeriod'   => $billingPeriod,
                'activationDate'  => $order['createdAt'],
                'renewalDate'     => $order['renewalDate'] ?? date('Y-m-d', strtotime('+1 year')),
                'planRate'        => $planRate,
                'discountPercent' => $discountPct,
                'discountAmount'  => $discountAmt,
                'baseAmount'      => (float) $order['amount'],
                'invoiceNumber'   => $preferredInvNo,
                'referenceNumber' => 'WMD-' . str_pad((string)$orderId, 4, '0', STR_PAD_LEFT),
                'orderId'         => $orderId,
            ]);

            $invoiceNumber = $invoiceResult['invoice_number'] ?? '';
            $zohoInvoiceId = $invoiceResult['invoice_id'] ?? '';
            if ($invoiceNumber !== '') {
                SalesEntryService::linkBooksInvoice($orderId, $invoiceNumber, $zohoInvoiceId);
            }

            // Upsert invoice record
            $existing = Database::queryOne('SELECT id FROM `invoices` WHERE orderId = :oid', [':oid' => $orderId]);
            $now = date('Y-m-d H:i:s');
            if ($existing) {
                Database::execute(
                    'UPDATE `invoices` SET invoiceNumber = :num, updatedAt = :now WHERE orderId = :oid',
                    [':num' => $invoiceNumber, ':now' => $now, ':oid' => $orderId]
                );
            } else {
                $baseNet = round((float)$order['amount'] / 1.18, 2);
                $gstAmt  = round((float)$order['amount'] - $baseNet, 2);
                Database::execute(
                    'INSERT INTO `invoices`
                     (userId, orderId, invoiceNumber, invoiceDate, renewalDate,
                      planName, baseAmount, gstAmount, totalAmount, currency,
                      status, source, createdAt, updatedAt)
                     VALUES
                     (:uid, :oid, :num, :idate, :rdate,
                      :plan, :base, :gst, :total, :cur,
                      :status, :source, :creat, :upd)',
                    [
                        ':uid'    => (int)$order['userId'],
                        ':oid'    => $orderId,
                        ':num'    => $invoiceNumber,
                        ':idate'  => date('Y-m-d'),
                        ':rdate'  => date('Y-m-d', strtotime($order['renewalDate'] ?? '+1 year')),
                        ':plan'   => $order['planName'],
                        ':base'   => $baseNet,
                        ':gst'    => $gstAmt,
                        ':total'  => (float)$order['amount'],
                        ':cur'    => 'INR',
                        ':status' => 'PAID',
                        ':source' => 'MANUAL',
                        ':creat'  => $now,
                        ':upd'    => $now,
                    ]
                );
            }

            Response::json(['success' => true, 'invoiceNumber' => $invoiceNumber]);
        } catch (Throwable $e) {
            Logger::error("[AdminController] resendInvoice failed for order {$orderId}: " . $e->getMessage());
            Response::error($e->getMessage() ?: 'Failed to send invoice', 400);
        }
    }

    // ── Preview invoice: create draft in Zoho + return PDF base64 ────────────

    public function previewInvoice(Request $req): void
    {
        $orderId = (int)($req->params['id'] ?? 0);

        try {
            $order = Database::queryOne(
                'SELECT o.*, u.name AS userName, u.email AS userEmail,
                        u.recoveryEmail AS userRecoveryEmail,
                        u.phone AS userPhone,
                        p.name AS planName,
                        w.renewalDate, w.billingPeriod
                 FROM `Order` o
                 JOIN `User` u ON u.id = o.userId
                 JOIN `Plan` p ON p.id = o.planId
                 LEFT JOIN `Workspace` w ON w.userId = o.userId
                 WHERE o.id = :id AND o.status = \'PAID\'',
                [':id' => $orderId]
            );

            if (!$order) {
                Response::error('Order not found or not paid', 404);
                return;
            }

            $meta = [];
            try {
                $checkout = Database::queryOne(
                    'SELECT checkoutMeta FROM `PendingCheckout` WHERE referenceNumber = :ref',
                    [':ref' => $order['gatewayTxId'] ?? '']
                );
                if ($checkout && $checkout['checkoutMeta']) {
                    $meta = json_decode($checkout['checkoutMeta'], true) ?? [];
                }
            } catch (Throwable $e) {}

            // Invoice goes to personal/recovery email, not workspace email
            $recoveryEmail = trim((string)($order['userRecoveryEmail'] ?? ''));
            $customerEmail = trim((string)($meta['customerEmail'] ?? ''));
            $userEmail     = trim((string)($order['userEmail'] ?? ''));
            $invoiceEmail  = SalesEntryService::resolveBillingEmail([
                $recoveryEmail,
                $meta['recoveryEmail'] ?? '',
                $customerEmail,
                $userEmail,
            ]);

            $metaFullName = trim(($meta['firstName'] ?? '') . ' ' . ($meta['lastName'] ?? ''));
            $userName     = ZohoFlowHelper::resolveCustomerName(
                [$metaFullName, (string)($meta['customerName'] ?? ''), (string)($order['userName'] ?? '')],
                $invoiceEmail
            );

            // Enforce Step 2: Sales Entry with valid INV-* Invoice No must exist before generating an invoice
            $salesEntry = Database::queryOne('SELECT * FROM `SalesEntry` WHERE orderId = :oid', [':oid' => $orderId]);
            $creatorRequired = defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED;
            if (
                !$salesEntry
                || ($salesEntry['status'] ?? '') === 'CREATOR_FAILED'
                || !str_starts_with((string)($salesEntry['entryNumber'] ?? ''), 'INV-')
                || ($creatorRequired && SalesEntryService::isSimulatedCreatorId($salesEntry['creatorRecordId'] ?? null))
            ) {
                Response::error('Sales Entry with a valid INV-26-27-* Invoice No must be created in Zoho Creator before generating an invoice.', 400);
                return;
            }

            $billingPeriod = $order['billingPeriod'] ?? $meta['billingPeriod'] ?? 'yearly';
            $creatorRef = !empty($salesEntry['creatorRecordId'])
                ? $salesEntry['creatorRecordId']
                : ('ZC-' . str_pad((string)$orderId, 4, '0', STR_PAD_LEFT));

            $booksEnabled = defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED;

            // When Zoho Books is enabled, always show the real Books PDF (never portal-generated).
            if ($booksEnabled) {
                $existingInvoice = Database::queryOne(
                    'SELECT id, invoiceNumber FROM `invoices` WHERE orderId = :oid',
                    [':oid' => $orderId]
                );

                $zohoPreview = ZohoBooksService::getInvoicePdfForOrder($orderId);
                if (!$zohoPreview && !empty($existingInvoice['invoiceNumber'])) {
                    $pdf = ZohoBooksService::getPdfByInvoiceNumber((string) $existingInvoice['invoiceNumber']);
                    if ($pdf) {
                        $foundInv = ZohoBooksService::findInvoiceByNumber((string) $existingInvoice['invoiceNumber']);
                        $zohoPreview = [
                            'invoice_id'     => (string) ($foundInv['invoice_id'] ?? ''),
                            'invoice_number' => (string) $existingInvoice['invoiceNumber'],
                            'pdf_base64'     => base64_encode($pdf),
                        ];
                    }
                }

                if (!$zohoPreview || empty($zohoPreview['pdf_base64'])) {
                    $wmdRef = 'WMD-' . str_pad((string) $orderId, 4, '0', STR_PAD_LEFT);
                    Response::error(
                        'Could not load the Zoho Books invoice PDF. Verify an invoice with reference '
                        . $wmdRef
                        . ' exists in Zoho Books'
                        . (!empty($existingInvoice['invoiceNumber'])
                            ? ' (expected number: ' . $existingInvoice['invoiceNumber'] . ')'
                            : '')
                        . '.',
                        502
                    );
                    return;
                }

                if (!empty($zohoPreview['invoice_number'])) {
                    $now = date('Y-m-d H:i:s');
                    if ($existingInvoice) {
                        Database::execute(
                            'UPDATE `invoices` SET invoiceNumber = :num, updatedAt = :now WHERE orderId = :oid',
                            [':num' => $zohoPreview['invoice_number'], ':now' => $now, ':oid' => $orderId]
                        );
                    } else {
                        $baseNet = round((float) $order['amount'] / 1.18, 2);
                        $gstAmt  = round((float) $order['amount'] - $baseNet, 2);
                        Database::execute(
                            'INSERT INTO `invoices`
                             (userId, orderId, invoiceNumber, invoiceDate, renewalDate,
                              planName, baseAmount, gstAmount, totalAmount, currency,
                              status, source, createdAt, updatedAt)
                             VALUES
                             (:uid, :oid, :num, :idate, :rdate,
                              :plan, :base, :gst, :total, :cur,
                              :status, :source, :creat, :upd)',
                            [
                                ':uid'    => (int) $order['userId'],
                                ':oid'    => $orderId,
                                ':num'    => $zohoPreview['invoice_number'],
                                ':idate'  => date('Y-m-d', strtotime((string) ($order['createdAt'] ?? 'now'))),
                                ':rdate'  => date('Y-m-d', strtotime($order['renewalDate'] ?? '+1 year')),
                                ':plan'   => $order['planName'],
                                ':base'   => $baseNet,
                                ':gst'    => $gstAmt,
                                ':total'  => (float) $order['amount'],
                                ':cur'    => 'INR',
                                ':status' => 'PAID',
                                ':source' => 'ZOHO_BOOKS',
                                ':creat'  => $now,
                                ':upd'    => $now,
                            ]
                        );
                    }
                }

                Response::json([
                    'invoiceId'          => (string)($zohoPreview['invoice_id'] ?: ($existingInvoice['id'] ?? ('zoho_' . $orderId))),
                    'invoiceNumber'      => $zohoPreview['invoice_number'],
                    'pdfBase64'          => $zohoPreview['pdf_base64'],
                    'customerEmail'      => $invoiceEmail,
                    'customerName'       => $userName,
                    'planName'           => $order['planName'],
                    'salesEntryNumber'   => $salesEntry['entryNumber'],
                    'creatorRecordId'    => $salesEntry['creatorRecordId'],
                    'isTest'             => false,
                    'pdfSource'          => 'zoho_books',
                ]);
                return;
            }
            $invPlan = Database::queryOne(
                'SELECT priceINR, priceYearlyINR, priceMonthlyINR FROM `Plan` WHERE id = :id',
                [':id' => $order['planId']]
            ) ?? [];
            $planRate = (float) ($billingPeriod === 'monthly'
                ? ($invPlan['priceMonthlyINR'] ?? $invPlan['priceINR'] ?? 0)
                : ($invPlan['priceYearlyINR']  ?? $invPlan['priceINR'] ?? 0));
            $discountPct = (float) ($meta['discountPercent'] ?? 0);
            $discountAmt = $planRate > 0 ? round($planRate * $discountPct, 2) : 0.0;

            // In Test Mode (ZOHO_BOOKS_SYNC_ENABLED = false), generate invoice preview locally without hitting Zoho Books
            if (!defined('ZOHO_BOOKS_SYNC_ENABLED') || !ZOHO_BOOKS_SYNC_ENABLED) {
                $testInvoiceNumber = 'INV-26-27-' . str_pad((string)$orderId, 6, '0', STR_PAD_LEFT);
                $pdfBase64 = InvoicePdfGenerator::generateBase64([
                    'invoiceNumber'       => $testInvoiceNumber,
                    'invoiceDate'         => date('d M Y', strtotime((string)($order['createdAt'] ?? 'now'))),
                    'orderId'             => $orderId,
                    'orderReference'      => 'WMD-' . str_pad((string)$orderId, 4, '0', STR_PAD_LEFT),
                    'creatorReference'    => $creatorRef,
                    'salesEntryReference' => $salesEntry['entryNumber'],
                    'customerName'        => $userName,
                    'customerEmail'       => $invoiceEmail,
                    'customerPhone'       => $order['userPhone'] ?? ($meta['customerPhone'] ?? ''),
                    'companyName'         => $meta['companyName'] ?? '',
                    'gstNumber'           => $meta['gstNumber'] ?? '',
                    'planName'            => $order['planName'],
                    'billingPeriod'       => $billingPeriod,
                    'totalAmount'         => (float)$order['amount'],
                ]);

                Response::json([
                    'invoiceId'           => 'test_draft_' . $orderId,
                    'invoiceNumber'       => $testInvoiceNumber,
                    'pdfBase64'           => $pdfBase64,
                    'customerEmail'       => $invoiceEmail,
                    'customerName'        => $userName,
                    'planName'            => $order['planName'],
                    'salesEntryNumber'    => $salesEntry['entryNumber'],
                    'creatorRecordId'     => $creatorRef,
                    'isTest'              => true,
                ]);
                return;
            }

            $preferredInvNo = (!empty($salesEntry['entryNumber']) && str_starts_with((string)$salesEntry['entryNumber'], 'INV-'))
                ? (string)$salesEntry['entryNumber']
                : '';

            $draftSeDetails       = !empty($salesEntry['details']) ? (json_decode((string)$salesEntry['details'], true) ?: []) : [];
            $draftBooksCustomerId = trim((string)($draftSeDetails['booksCustomerId'] ?? ''));
            if ($draftBooksCustomerId === '') {
                $draftBooksCustomerId = SalesEntryService::resolveUserZohoIds((int)$order['userId'])['booksCustomerId'];
            }

            $draft = ZohoBooksService::createDraftInvoice([
                'planName'        => $order['planName'],
                'username'        => $meta['username'] ?? $order['userEmail'],
                'customerName'    => $userName,
                'customerEmail'   => $invoiceEmail,
                'customerPhone'   => $order['userPhone'] ?? ($meta['customerPhone'] ?? ''),
                'companyName'     => $meta['companyName']   ?? '',
                'gstNumber'       => $meta['gstNumber']     ?? '',
                'billingAddress'  => $meta['billingAddress'] ?? [],
                'booksCustomerId' => $draftBooksCustomerId,
                'billingPeriod'   => $billingPeriod,
                'activationDate'  => $order['createdAt'],
                'renewalDate'     => $order['renewalDate'] ?? date('Y-m-d', strtotime('+1 year')),
                'planRate'        => $planRate,
                'discountPercent' => $discountPct,
                'discountAmount'  => $discountAmt,
                'baseAmount'      => (float) $order['amount'],
                'invoiceNumber'   => $preferredInvNo,
                'referenceNumber' => 'WMD-' . str_pad((string)$orderId, 4, '0', STR_PAD_LEFT),
                'orderId'         => $orderId,
            ]);

            Response::json([
                'invoiceId'          => $draft['invoice_id'],
                'invoiceNumber'      => $draft['invoice_number'],
                'pdfBase64'          => $draft['pdf_base64'],
                'customerEmail'      => $invoiceEmail,
                'customerName'       => $userName,
                'planName'           => $order['planName'],
                'salesEntryNumber'   => $salesEntry['entryNumber'],
                'creatorRecordId'    => $salesEntry['creatorRecordId'],
            ]);
        } catch (Throwable $e) {
            Logger::error("[AdminController] previewInvoice failed for order {$orderId}: " . $e->getMessage() . "\n" . $e->getTraceAsString());
            Response::error($e->getMessage() ?: 'Failed to generate invoice preview', 400);
        }
    }

    // ── Send a draft invoice + store in DB ────────────────────────────────────

    public function sendInvoice(Request $req): void
    {
        $invoiceId = $req->params['id'] ?? '';
        $body      = $req->body;

        $customerEmail = trim((string)($body['customerEmail'] ?? ''));
        $customerName  = trim((string)($body['customerName']  ?? ''));
        $planName      = trim((string)($body['planName']      ?? ''));
        $orderId       = (int) ($body['orderId'] ?? 0);
        $invoiceNumber = trim((string)($body['invoiceNumber']  ?? ''));

        if (!$invoiceId || !$customerEmail) {
            Response::error('Missing invoiceId or customerEmail', 400);
            return;
        }

        try {
            if (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED && !str_starts_with($invoiceId, 'test_draft_')) {
                ZohoBooksService::sendDraftInvoice($invoiceId, $customerEmail, $customerName, $planName);
            } else {
                Logger::info("[AdminController] Test mode active: saved test invoice {$invoiceNumber} locally without Zoho Books API");
            }

            // Store/update invoice record
            if ($orderId && $invoiceNumber) {
                $order    = Database::queryOne('SELECT userId, amount, planId FROM `Order` WHERE id = :id', [':id' => $orderId]);
                $existing = Database::queryOne('SELECT id FROM `invoices` WHERE orderId = :oid', [':oid' => $orderId]);
                $now      = date('Y-m-d H:i:s');

                if ($existing) {
                    Database::execute(
                        'UPDATE `invoices` SET invoiceNumber = :num, updatedAt = :now WHERE orderId = :oid',
                        [':num' => $invoiceNumber, ':now' => $now, ':oid' => $orderId]
                    );
                } elseif ($order) {
                    $baseNet = round((float)$order['amount'] / 1.18, 2);
                    $gstAmt  = round((float)$order['amount'] - $baseNet, 2);
                    $plan    = Database::queryOne('SELECT name FROM `Plan` WHERE id = :id', [':id' => $order['planId']]);
                    Database::execute(
                        'INSERT INTO `invoices`
                         (userId, orderId, invoiceNumber, invoiceDate, planName, baseAmount, gstAmount, totalAmount, currency, status, source, createdAt, updatedAt)
                         VALUES (:uid, :oid, :num, :idate, :plan, :base, :gst, :total, \'INR\', \'PAID\', \'MANUAL\', :creat, :upd)',
                        [
                            ':uid'   => (int)$order['userId'],
                            ':oid'   => $orderId,
                            ':num'   => $invoiceNumber,
                            ':idate' => date('Y-m-d'),
                            ':plan'  => $plan['name'] ?? '',
                            ':base'  => $baseNet,
                            ':gst'   => $gstAmt,
                            ':total' => (float)$order['amount'],
                            ':creat' => $now,
                            ':upd'   => $now,
                        ]
                    );
                }

                // Update SalesEntry status to INVOICED
                try {
                    Database::execute(
                        'UPDATE `SalesEntry` SET status = \'INVOICED\', updatedAt = :now WHERE orderId = :oid',
                        [':now' => $now, ':oid' => $orderId]
                    );
                } catch (Throwable $seErr) {
                    Logger::warn("[AdminController] Could not update SalesEntry status: " . $seErr->getMessage());
                }
            }

            Response::json(['success' => true, 'invoiceNumber' => $invoiceNumber]);
        } catch (Throwable $e) {
            Logger::error("[AdminController] sendInvoice failed for invoice {$invoiceId}: " . $e->getMessage());
            Response::error($e->getMessage() ?: 'Failed to send invoice', 400);
        }
    }

    // ── Void (discard) a draft invoice ────────────────────────────────────────

    public function voidInvoice(Request $req): void
    {
        $invoiceId = $req->params['id'] ?? '';
        if (!$invoiceId) {
            Response::error('Missing invoiceId', 400);
            return;
        }

        if (str_starts_with($invoiceId, 'test_draft_') || !defined('ZOHO_BOOKS_SYNC_ENABLED') || !ZOHO_BOOKS_SYNC_ENABLED) {
            Response::json(['success' => true]);
            return;
        }

        try {
            ZohoBooksService::voidInvoice($invoiceId);
            Response::json(['success' => true]);
        } catch (Throwable $e) {
            Logger::error("[AdminController] voidInvoice failed for invoice {$invoiceId}: " . $e->getMessage());
            Response::error($e->getMessage() ?: 'Failed to void invoice', 400);
        }
    }

    // ── Google Workspace Automation Extensions ────────────────────────────────

    private function resolveWorkspaceEmailForUser(int $userId): ?string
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

    public function generateUserBackupCodes(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManage2FABackupCodes'])) {
                Response::error('Forbidden: You do not have permission to manage 2FA backup codes', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $res = GoogleWorkspaceService::generateBackupCodes($wsEmail);
        if (!($res['success'] ?? false)) {
            Response::error($res['error'] ?? 'Failed to generate backup codes', 500);
            return;
        }

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_GENERATED_BACKUP_CODES', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'count'          => count($res['codes'] ?? []),
        ]);

        Response::json([
            'success' => true,
            'codes'   => $res['codes'] ?? [],
            'email'   => $wsEmail,
        ]);
    }

    public function getUserBackupCodes(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManage2FABackupCodes'])) {
                Response::error('Forbidden: You do not have permission to view 2FA backup codes', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['codes' => [], 'provisioned' => false, 'email' => null]);
            return;
        }

        $res = GoogleWorkspaceService::listBackupCodes($wsEmail);
        Response::json([
            'success'     => $res['success'] ?? false,
            'codes'       => $res['codes'] ?? [],
            'provisioned' => true,
            'email'       => $wsEmail,
            'error'       => $res['error'] ?? null,
        ]);
    }

    public function getUserDriveTrash(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canDriveBinRecovery'])) {
                Response::error('Forbidden: You do not have permission to access drive bin recovery', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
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
            'email'       => $wsEmail,
            'error'       => $res['error'] ?? null,
        ]);
    }

    public function restoreUserDriveTrashFile(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        $fileId = trim((string)($req->body['fileId'] ?? ''));
        if (!$userId || !$fileId) Response::error('User ID and File ID required', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canDriveBinRecovery'])) {
                Response::error('Forbidden: You do not have permission to perform drive bin recovery', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $res = GoogleWorkspaceService::restoreDriveTrashFile($wsEmail, $fileId);
        if (!($res['success'] ?? false)) {
            Response::error($res['error'] ?? 'Failed to restore file', 500);
            return;
        }

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_RESTORED_USER_DRIVE_FILE', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'fileId'         => $fileId,
            'name'           => $res['name'] ?? null,
        ]);

        Response::json([
            'success' => true,
            'fileId'  => $fileId,
            'name'    => $res['name'] ?? null,
        ]);
    }

    public function getUserSendAs(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageSendAs'])) {
                Response::error('Forbidden: You do not have permission to view send-as addresses', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json(['sendAs' => [], 'provisioned' => false, 'email' => null]);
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
            'note'        => 'Google Workspace Domain-Wide Delegation scope missing. Showing configured addresses.',
        ]);
    }

    public function addUserSendAs(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageSendAs'])) {
                Response::error('Forbidden: You do not have permission to manage send-as addresses', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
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

        $res = GoogleWorkspaceService::createSendAsAddress($wsEmail, $sendAsEmail, $displayName, $replyTo, $treatAsAlias);
        $liveSuccess = ($res['success'] ?? false);

        // Persist in Workspace metadata for resilience and compatibility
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

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_ADDED_USER_SEND_AS', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'sendAsEmail'    => $sendAsEmail,
            'displayName'    => $displayName,
            'liveSynced'     => $liveSuccess,
        ]);

        Response::json([
            'success'     => true,
            'sendAsEmail' => $sendAsEmail,
            'displayName' => $displayName,
            'liveSynced'  => $liveSuccess,
            'warning'     => $liveSuccess ? null : 'Send-As saved. For live Gmail sync, authorize scope https://www.googleapis.com/auth/gmail.settings.sharing in Google Admin Console.',
        ]);
    }

    public function deleteUserSendAs(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageSendAs'])) {
                Response::error('Forbidden: You do not have permission to delete send-as addresses', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $sendAsEmail = strtolower(trim((string)($req->body['sendAsEmail'] ?? $req->query['email'] ?? '')));
        if (!$sendAsEmail) {
            Response::error('sendAsEmail required', 400);
            return;
        }

        // Try live delete
        GoogleWorkspaceService::deleteSendAsAddress($wsEmail, $sendAsEmail);

        // Remove from Workspace metadata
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

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_DELETED_USER_SEND_AS', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'sendAsEmail'    => $sendAsEmail,
        ]);

        Response::json(['success' => true]);
    }

    public function getUserStorage(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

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

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if ($wsEmail) {
            $info = GoogleWorkspaceService::getStorageInfo($wsEmail);
            if ($info) {
                Database::execute(
                    'UPDATE `User` SET storageUsed = :used WHERE id = :id',
                    [':used' => $info['used'], ':id' => $userId]
                );

                Response::json([
                    'used'          => $info['used'],
                    'limit'         => $planLimitBytes,
                    'planLimit'     => $planLimitBytes,
                    'planStorageGB' => $planGb ?: 500,
                    'planName'      => $planRow['planName'] ?? '500GB Cloud Storage',
                    'breakdown'     => [
                        'drive'      => $info['drive'],
                        'driveTrash' => $info['driveTrash'],
                        'mail'       => $info['mail'],
                    ],
                    'source'        => 'google',
                    'email'         => $wsEmail,
                ]);
                return;
            }
        }

        // Fallback: DB-stored values
        Response::json([
            'used'          => (int) ($userRow['storageUsed']  ?? 0),
            'limit'         => $planLimitBytes,
            'planLimit'     => $planLimitBytes,
            'planStorageGB' => $planGb ?: 500,
            'planName'      => $planRow['planName'] ?? '500GB Cloud Storage',
            'breakdown'     => ['drive' => 0, 'driveTrash' => 0, 'mail' => 0],
            'source'        => 'db',
            'email'         => $wsEmail,
        ]);
    }

    public function getUserPortal(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        $page   = strtolower((string) ($req->query['page'] ?? 'dashboard'));

        $user = null;
        if ($userId > 1000000) {
            $distId = $userId - 1000000;
            $dist = Database::queryOne('SELECT * FROM `Distributor` WHERE id = :id', [':id' => $distId]);
            if (!$dist) Response::error('Distributor not found', 404);
            $user = Database::queryOne('SELECT * FROM `User` WHERE email = :e', [':e' => $dist['email']]);
            if (!$user) {
                $user = [
                    'id'            => $userId,
                    'name'          => $dist['name'],
                    'email'         => $dist['email'],
                    'role'          => 'DISTRIBUTOR',
                    'walletBalance' => (float) $dist['walletBalance'],
                    'referralCode'  => $dist['referralCode'],
                    'storageUsed'   => 0,
                    'storageLimit'  => 500 * 1024 * 1024 * 1024,
                ];
            }
        } else {
            $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        }
        if (!$user) Response::error('User not found', 404);

        $ws = Database::queryOne(
            'SELECT w.*, p.name AS planName, p.storageGB AS planStorageGB, p.price AS planPrice
             FROM `Workspace` w
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE w.userId = :uid
             ORDER BY w.createdAt DESC LIMIT 1',
            [':uid' => $user['id'] ?? $userId]
        );

        $wsEmail = $ws['workspaceEmail'] ?? $user['email'];

        switch ($page) {
            case 'overview':
            case 'dashboard':
                $storage = GoogleWorkspaceService::getStorageInfo($wsEmail);
                $drives  = GoogleWorkspaceService::getSharedDrives($wsEmail);
                $orders  = Database::query(
                    'SELECT id, amount, status, createdAt FROM `Order` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 5',
                    [':uid' => $user['id'] ?? $userId]
                );
                Response::json([
                    'user' => [
                        'id'            => (int) $user['id'],
                        'name'          => $user['name'],
                        'email'         => $user['email'],
                        'role'          => $user['role'],
                        'status'        => $ws['status'] ?? 'ACTIVE',
                        'walletBalance' => (float) $user['walletBalance'],
                        'referralCode'  => $user['referralCode'],
                        'plan'          => $ws['planName'] ?? 'Standard',
                        'planStorageGB' => (int) ($ws['planStorageGB'] ?? 500),
                        'renewalDate'   => $ws['renewalDate'] ?? null,
                    ],
                    'storage' => [
                        'totalUsed'    => (int) ($user['storageUsed'] ?? 0),
                        'limit'        => (int) ($user['storageLimit'] ?: 500 * 1024 * 1024 * 1024),
                        'drive'        => (int) ($storage['drive'] ?? 0),
                        'mail'         => (int) ($storage['mail'] ?? 0),
                        'sharedDrives' => (int) ($user['sharedDrivesStorage'] ?? 0),
                    ],
                    'sharedDrives' => $drives ?? [],
                    'recentOrders' => $orders ?? [],
                ]);
                break;

            case 'drives':
                $drives = GoogleWorkspaceService::getSharedDrives($wsEmail);
                Response::json(['drives' => $drives ?? []]);
                break;

            case 'billing':
                $targetUid = (int) ($user['id'] ?? $userId);
                try {
                    $orders = Database::query(
                        'SELECT o.*, p.name AS planName FROM `Order` o
                         LEFT JOIN `Plan` p ON p.id = o.planId
                         WHERE o.userId = :uid ORDER BY o.createdAt DESC',
                        [':uid' => $targetUid]
                    );
                } catch (Throwable $e) { $orders = []; }

                try {
                    $invoices = Database::query(
                        'SELECT * FROM `invoices` WHERE userId = :uid ORDER BY COALESCE(renewalDate, invoiceDate) DESC, invoiceDate DESC, id DESC',
                        [':uid' => $targetUid]
                    );
                } catch (Throwable $e) { $invoices = []; }

                try {
                    $walletTxs = Database::query(
                        'SELECT * FROM `WalletTransaction` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 50',
                        [':uid' => $targetUid]
                    );
                } catch (Throwable $e) { $walletTxs = []; }

                Response::json([
                    'orders'    => $orders ?? [],
                    'invoices'  => $invoices ?? [],
                    'walletTxs' => $walletTxs ?? [],
                    'workspace' => $ws,
                ]);
                break;

            case 'security':
                $aliases = GoogleWorkspaceService::listUserAliases($wsEmail);
                $twoFactor = GoogleWorkspaceService::get2FAStatus($wsEmail);
                $backupCodes = GoogleWorkspaceService::listBackupCodes($wsEmail);
                Response::json([
                    'twoFactor'     => $twoFactor,
                    'backupCodes'   => $backupCodes ?? [],
                    'aliases'       => $aliases ?? [],
                    'recoveryEmail' => $user['recoveryEmail'] ?? null,
                    'recoveryPhone' => $user['recoveryPhone'] ?? null,
                ]);
                break;

            case 'referrals':
                $referees = Database::query(
                    'SELECT id, name, email, createdAt FROM `User` WHERE id IN (SELECT refereeId FROM `ReferralLog` WHERE referrerId = :uid)',
                    [':uid' => $user['id'] ?? $userId]
                );
                Response::json([
                    'referralCode' => $user['referralCode'],
                    'walletBalance'=> (float) $user['walletBalance'],
                    'referees'     => $referees ?? [],
                ]);
                break;

            default:
                Response::error('Invalid portal page', 400);
        }
    }

    public function impersonateUser(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        $user = null;
        if ($userId > 1000000) {
            $distId = $userId - 1000000;
            $dist = Database::queryOne('SELECT * FROM `Distributor` WHERE id = :id', [':id' => $distId]);
            if (!$dist) Response::error('Distributor not found', 404);
            $user = Database::queryOne('SELECT id, name, email, role FROM `User` WHERE email = :e', [':e' => $dist['email']]);
            if (!$user) {
                $user = ['id' => $userId, 'name' => $dist['name'], 'email' => $dist['email'], 'role' => 'DISTRIBUTOR'];
            }
        } else {
            $user = Database::queryOne('SELECT id, name, email, role FROM `User` WHERE id = :id', [':id' => $userId]);
        }
        if (!$user) Response::error('User not found', 404);

        $callerRole = strtoupper((string) ($req->user['role'] ?? ''));
        $targetRole = strtoupper((string) ($user['role'] ?? 'USER'));
        if (in_array($targetRole, ['ADMIN', 'SUPERADMIN'], true) && $callerRole !== 'SUPERADMIN') {
            Response::error('Forbidden: Only a SUPERADMIN can impersonate administrator accounts', 403);
        }

        $token = JwtHelper::encode([
            'userId' => (int) $user['id'],
            'role'   => $user['role'] ?? 'USER',
            'email'  => $user['email'],
            'impersonatedBy' => $req->user['userId'] ?? 0,
        ]);

        AuditService::log('ADMIN_IMPERSONATE_USER', $req->user['userId'] ?? 0, $req->ip, [
            'targetUserId' => $userId,
            'targetEmail'  => $user['email'],
        ]);

        Response::json([
            'success' => true,
            'token'   => $token,
            'user'    => $user,
        ]);
    }

    public function getUserSharedDrives(Request $req): void
    {
        $this->requireRight($req, 'canManageSharedDrives', 'Forbidden: You do not have permission to manage shared drives');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail || !GoogleWorkspaceService::isProvisioned($wsEmail)) {
            Response::json(['drives' => [], 'provisioned' => false, 'email' => $wsEmail]);
            return;
        }

        $drives = GoogleWorkspaceService::getSharedDrives($wsEmail);
        Response::json(['drives' => $drives ?? [], 'provisioned' => true, 'email' => $wsEmail]);
    }

    public function getAllSharedDrives(Request $req): void
    {
        GoogleWorkspaceService::ensureSharedDriveMembersTable();
        try {
            $drives = Database::query(
                "SELECT id, name, creator_email, domain, member_count, storage_mb, storage_bytes, status, storage_checked_at, created_at, last_synced_at
                 FROM shared_drives
                 WHERE (status IS NULL OR status = '' OR status != 'deleted')
                 ORDER BY GREATEST(COALESCE(storage_bytes, 0), COALESCE(storage_mb, 0) * 1048576) DESC, name ASC"
            );
            Response::json([
                'success' => true,
                'drives'  => $drives,
                'total'   => count($drives),
            ]);
        } catch (Throwable $e) {
            Logger::error('[Admin/getAllSharedDrives] ' . $e->getMessage());
            Response::error('Failed to load shared drives: ' . $e->getMessage(), 500);
        }
    }

    public function syncSharedDrives(Request $req): void
    {
        $this->requireRight($req, 'canSyncGoogleWorkspace', 'Forbidden: You do not have permission to sync Google Workspace shared drives');

        $rawStage = strtolower(trim((string) $req->input('stage', $req->query('stage', 'all'))));
        $stage = in_array($rawStage, ['all', 'drives', 'members', 'storage'], true) ? $rawStage : 'all';

        $rawForceAll = $req->input('forceAll', $req->query('forceAll', false));
        $forceAll = filter_var($rawForceAll, FILTER_VALIDATE_BOOLEAN);

        $rawMaxSeconds = (int) $req->input('maxSeconds', $req->query('maxSeconds', 18));
        $maxSeconds = max(5, min(25, $rawMaxSeconds));

        GoogleWorkspaceService::ensureSharedDriveMembersTable();
        GoogleWorkspaceService::ensureSyncJobTable();

        $drivesRes = null;
        $membersRes = null;
        $storageRes = null;

        if ($stage === 'all' || $stage === 'drives') {
            $drivesRes = GoogleWorkspaceService::syncSharedDrivesToDb();
        }
        if ($stage === 'all' || $stage === 'members') {
            $membersRes = GoogleWorkspaceService::syncMembersToDb($forceAll, $maxSeconds);
        }
        if ($stage === 'all' || $stage === 'storage') {
            $storageRes = GoogleWorkspaceService::syncStorageToDb($maxSeconds, $forceAll);
        }

        $remainingMembers = (int) Database::scalar(
            "SELECT COUNT(*) FROM shared_drives
             WHERE (status IS NULL OR status = '' OR status = 'active')
               AND (members_json IS NULL OR members_json = '[]' OR members_json = '')"
        );
        $remainingStorage = (int) Database::scalar(
            "SELECT COUNT(*) FROM shared_drives
             WHERE (status IS NULL OR status = '' OR status = 'active')
               AND storage_checked_at IS NULL"
        );
        $syncJobs = Database::query('SELECT * FROM sync_jobs');

        Response::json([
            'success'          => true,
            'stage'            => $stage,
            'drives'           => $drivesRes,
            'members'          => $membersRes,
            'storage'          => $storageRes,
            'remainingMembers' => $remainingMembers,
            'remainingStorage' => $remainingStorage,
            'syncJobs'         => $syncJobs,
        ]);
    }

    public function createUserSharedDrive(Request $req): void
    {
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        if ($callerRole !== 'SUPERADMIN') {
            $callerRights = ConfigService::getEffectiveUserRights((int)$caller['userId'], $callerRole);
            if (empty($callerRights['canManageSharedDrives'])) {
                Response::error('Forbidden: You do not have permission to manage shared drives', 403);
            }
        }

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $name = trim($req->body['name'] ?? '');
        if (!$name) Response::error('Drive name is required', 400);

        $members = $req->body['members'] ?? [];
        $res = GoogleWorkspaceService::createSharedDrive($wsEmail, $name, $members);

        if (!($res['success'] ?? false)) {
            Response::error($res['error'] ?? 'Failed to create shared drive', 400);
            return;
        }

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_CREATED_USER_SHARED_DRIVE', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'driveName'      => $name,
            'driveId'        => $res['drive']['id'] ?? null,
        ]);

        Response::json([
            'success' => true,
            'drive'   => $res['drive'],
            'message' => 'Shared drive created successfully on behalf of user',
        ]);
    }

    // ── Superadmin: Email Forwarding & Default CC/BCC ─────────────────────────

    private function loadWorkspaceRecord(int $userId): ?array
    {
        return Database::queryOne(
            'SELECT id, metadata FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
    }

    private function ensureWorkspaceRecord(int $userId, string $wsEmail): array
    {
        $ws = $this->loadWorkspaceRecord($userId);
        if ($ws) {
            return $ws;
        }

        Database::execute(
            'INSERT INTO `Workspace` (userId, planId, status, metadata, createdAt) VALUES (:uid, 1, \'ACTIVE\', :m, NOW())',
            [
                ':uid' => $userId,
                ':m'   => json_encode(['email' => $wsEmail, 'forwardingAddresses' => [], 'defaultCc' => [], 'defaultBcc' => []]),
            ]
        );

        return $this->loadWorkspaceRecord($userId) ?? ['id' => 0, 'metadata' => '{}'];
    }

    /** @return string[] */
    private function normalizeEmailList(mixed $raw): array
    {
        if (!is_array($raw)) {
            return [];
        }

        $seen = [];
        $result = [];
        foreach ($raw as $item) {
            $email = strtolower(trim((string)$item));
            if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL) || isset($seen[$email])) {
                continue;
            }
            $seen[$email] = true;
            $result[] = $email;
        }

        return $result;
    }

    /** @param array<int, array<string, mixed>> $addresses */
    private function annotateForwardingAddresses(array $addresses, array $defaultCc, array $defaultBcc): array
    {
        $ccSet  = array_flip(array_map('strtolower', $defaultCc));
        $bccSet = array_flip(array_map('strtolower', $defaultBcc));

        foreach ($addresses as &$addr) {
            $email = strtolower((string)($addr['forwardingEmail'] ?? ''));
            $addr['inDefaultCc']  = isset($ccSet[$email]);
            $addr['inDefaultBcc'] = isset($bccSet[$email]);
        }
        unset($addr);

        return $addresses;
    }

    private function buildAdminForwardingPayload(int $userId, string $wsEmail): array
    {
        $res = GoogleWorkspaceService::getEmailForwarding($wsEmail);

        $ws = $this->loadWorkspaceRecord($userId);
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $savedAddresses = $meta['forwardingAddresses'] ?? [];
        $savedAutoFw    = $meta['autoForwarding'] ?? null;
        $defaultCc      = $this->normalizeEmailList($meta['defaultCc'] ?? []);
        $defaultBcc     = $this->normalizeEmailList($meta['defaultBcc'] ?? []);

        $addresses = $res['addresses'] ?? [];
        if (empty($addresses) && !empty($savedAddresses)) {
            $addresses = $savedAddresses;
        }

        $autoForwarding = $res['autoForwarding'] ?? $savedAutoFw;
        if (!empty($autoForwarding['email'])) {
            foreach ($addresses as &$addr) {
                if (strtolower((string)($addr['forwardingEmail'] ?? '')) === strtolower((string)$autoForwarding['email'])) {
                    $addr['verificationStatus'] = 'accepted';
                }
            }
            unset($addr);
        }

        $addresses = $this->annotateForwardingAddresses($addresses, $defaultCc, $defaultBcc);

        return [
            'provisioned'    => true,
            'success'        => true,
            'email'          => $wsEmail,
            'addresses'      => $addresses,
            'autoForwarding' => $autoForwarding,
            'defaultCc'      => $defaultCc,
            'defaultBcc'     => $defaultBcc,
            'error'          => $res['error'] ?? null,
        ];
    }

    public function getUserEmailForwarding(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace email forwarding');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::json([
                'provisioned'    => false,
                'success'        => true,
                'addresses'      => [],
                'autoForwarding' => null,
                'defaultCc'      => [],
                'defaultBcc'     => [],
                'email'          => null,
            ]);
            return;
        }

        Response::json($this->buildAdminForwardingPayload($userId, $wsEmail));
    }

    public function addUserEmailForwarding(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace email forwarding');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $forwardingEmail = strtolower(trim((string)($req->body['forwardingEmail'] ?? '')));
        if (!$forwardingEmail || !filter_var($forwardingEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid forwarding email is required', 400);
            return;
        }

        $res = GoogleWorkspaceService::addForwardingAddress($wsEmail, $forwardingEmail);
        $liveSuccess = ($res['success'] ?? false);

        $ws = $this->ensureWorkspaceRecord($userId, $wsEmail);
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $currentAddresses = $meta['forwardingAddresses'] ?? [];
        $currentAddresses = array_values(array_filter(
            $currentAddresses,
            fn($a) => strtolower((string)($a['forwardingEmail'] ?? '')) !== $forwardingEmail
        ));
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

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_ADDED_USER_EMAIL_FORWARDING', $adminId, $req->ip, [
            'targetUserId'    => $userId,
            'workspaceEmail'  => $wsEmail,
            'forwardingEmail' => $forwardingEmail,
            'liveSynced'      => $liveSuccess,
        ]);

        Response::json([
            'success'            => true,
            'forwardingEmail'    => $forwardingEmail,
            'verificationStatus' => $res['verificationStatus'] ?? 'pending',
            'liveSynced'         => $liveSuccess,
            'warning'            => $liveSuccess ? null : ($res['error'] ?? 'Saved locally. Gmail live sync pending.'),
        ]);
    }

    public function updateUserAutoForwarding(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace email forwarding');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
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

        $ws = $this->ensureWorkspaceRecord($userId, $wsEmail);
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $meta['autoForwarding'] = [
            'enabled'     => $enabled,
            'email'       => $forwardingEmail,
            'disposition' => $disposition,
            'updatedAt'   => date('Y-m-d H:i:s'),
            'liveSynced'  => $liveSuccess,
        ];
        if ($liveSuccess && $forwardingEmail && !empty($meta['forwardingAddresses'])) {
            foreach ($meta['forwardingAddresses'] as &$addr) {
                if (strtolower((string)($addr['forwardingEmail'] ?? '')) === $forwardingEmail) {
                    $addr['verificationStatus'] = 'accepted';
                }
            }
            unset($addr);
        }
        Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
            ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':id' => $ws['id'],
        ]);

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_UPDATED_USER_AUTO_FORWARDING', $adminId, $req->ip, [
            'targetUserId'    => $userId,
            'workspaceEmail'  => $wsEmail,
            'enabled'         => $enabled,
            'forwardingEmail' => $forwardingEmail,
            'disposition'     => $disposition,
            'liveSynced'      => $liveSuccess,
        ]);

        Response::json([
            'success'        => true,
            'autoForwarding' => $meta['autoForwarding'],
            'warning'        => $liveSuccess ? null : ($res['error'] ?? 'Saved locally. Gmail live sync pending.'),
        ]);
    }

    public function deleteUserEmailForwarding(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace email forwarding');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $forwardingEmail = strtolower(trim((string)($req->body['forwardingEmail'] ?? $req->query['email'] ?? '')));
        if (!$forwardingEmail) {
            Response::error('forwardingEmail required', 400);
            return;
        }

        GoogleWorkspaceService::deleteForwardingAddress($wsEmail, $forwardingEmail);

        $ws = $this->loadWorkspaceRecord($userId);
        if ($ws) {
            $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
            $currentAddresses = $meta['forwardingAddresses'] ?? [];
            $currentAddresses = array_values(array_filter(
                $currentAddresses,
                fn($a) => strtolower((string)($a['forwardingEmail'] ?? '')) !== $forwardingEmail
            ));
            $meta['forwardingAddresses'] = $currentAddresses;

            if (isset($meta['autoForwarding']) && strtolower((string)($meta['autoForwarding']['email'] ?? '')) === $forwardingEmail) {
                $meta['autoForwarding']['enabled'] = false;
                GoogleWorkspaceService::updateAutoForwarding($wsEmail, false, null, 'leaveInInbox');
            }

            Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
                ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                ':id' => $ws['id'],
            ]);
        }

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_DELETED_USER_EMAIL_FORWARDING', $adminId, $req->ip, [
            'targetUserId'    => $userId,
            'workspaceEmail'  => $wsEmail,
            'forwardingEmail' => $forwardingEmail,
        ]);

        Response::json(['success' => true]);
    }

    public function updateUserDefaultRecipients(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace default CC/BCC');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $ws = $this->ensureWorkspaceRecord($userId, $wsEmail);
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];

        if (array_key_exists('cc', $req->body)) {
            $meta['defaultCc'] = $this->normalizeEmailList($req->body['cc']);
        }
        if (array_key_exists('bcc', $req->body)) {
            $meta['defaultBcc'] = $this->normalizeEmailList($req->body['bcc']);
        }

        Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
            ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':id' => $ws['id'],
        ]);

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_UPDATED_USER_DEFAULT_RECIPIENTS', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'defaultCc'      => $meta['defaultCc'] ?? [],
            'defaultBcc'     => $meta['defaultBcc'] ?? [],
        ]);

        Response::json([
            'success'    => true,
            'defaultCc'  => $meta['defaultCc'] ?? [],
            'defaultBcc' => $meta['defaultBcc'] ?? [],
        ]);
    }

    public function addUserDefaultRecipient(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace default CC/BCC');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $type  = strtolower(trim((string)($req->body['type'] ?? '')));
        $email = strtolower(trim((string)($req->body['email'] ?? '')));
        if (!in_array($type, ['cc', 'bcc'], true)) {
            Response::error('type must be cc or bcc', 400);
            return;
        }
        if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('Valid email is required', 400);
            return;
        }

        $ws = $this->ensureWorkspaceRecord($userId, $wsEmail);
        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $key = $type === 'cc' ? 'defaultCc' : 'defaultBcc';
        $list = $this->normalizeEmailList($meta[$key] ?? []);
        if (!in_array($email, $list, true)) {
            $list[] = $email;
        }
        $meta[$key] = $list;

        Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
            ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':id' => $ws['id'],
        ]);

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_ADDED_USER_DEFAULT_RECIPIENT', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'type'           => $type,
            'email'          => $email,
        ]);

        Response::json([
            'success'    => true,
            'defaultCc'  => $meta['defaultCc'] ?? [],
            'defaultBcc' => $meta['defaultBcc'] ?? [],
        ]);
    }

    public function deleteUserDefaultRecipient(Request $req): void
    {
        $this->requireRight($req, 'canManageGoogleForwarding', 'Forbidden: You do not have permission to manage Google Workspace default CC/BCC');
        $userId = (int)($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
            return;
        }

        $type  = strtolower(trim((string)($req->body['type'] ?? $req->query['type'] ?? '')));
        $email = strtolower(trim((string)($req->body['email'] ?? $req->query['email'] ?? '')));
        if (!in_array($type, ['cc', 'bcc'], true)) {
            Response::error('type must be cc or bcc', 400);
            return;
        }
        if (!$email) {
            Response::error('email required', 400);
            return;
        }

        $ws = $this->loadWorkspaceRecord($userId);
        if (!$ws) {
            Response::json(['success' => true, 'defaultCc' => [], 'defaultBcc' => []]);
            return;
        }

        $meta = @json_decode($ws['metadata'] ?? '', true) ?: [];
        $key = $type === 'cc' ? 'defaultCc' : 'defaultBcc';
        $list = array_values(array_filter(
            $this->normalizeEmailList($meta[$key] ?? []),
            fn($item) => $item !== $email
        ));
        $meta[$key] = $list;

        Database::execute('UPDATE `Workspace` SET metadata = :m WHERE id = :id', [
            ':m'  => json_encode($meta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':id' => $ws['id'],
        ]);

        $adminId = $req->user['userId'] ?? 0;
        AuditService::log('ADMIN_DELETED_USER_DEFAULT_RECIPIENT', $adminId, $req->ip, [
            'targetUserId'   => $userId,
            'workspaceEmail' => $wsEmail,
            'type'           => $type,
            'email'          => $email,
        ]);

        Response::json([
            'success'    => true,
            'defaultCc'  => $meta['defaultCc'] ?? [],
            'defaultBcc' => $meta['defaultBcc'] ?? [],
        ]);
    }

    // ── Renewals & Storage Follow-ups ─────────────────────────────────────────

    public function getRenewalsFollowups(Request $req): void
    {
        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && $callerPerms['renewals'] !== 'none';
            $hasUserAccess = isset($callerPerms['users']) && $callerPerms['users'] !== 'none';
            if (!$hasRenewalAccess && !$hasUserAccess) {
                Response::error('Forbidden: You do not have permission to view renewals & followups', 403);
            }
        }

        $limit  = min(500, max(1, (int) ($req->query['limit'] ?? 50)));
        // Frontend sends `page` (1-based); also accept legacy `skip`
        $pageQ  = max(1, (int) ($req->query['page'] ?? 1));
        $skip   = isset($req->query['skip'])
            ? max(0, (int) $req->query['skip'])
            : ($pageQ - 1) * $limit;
        $search = trim((string) ($req->query['search'] ?? ''));
        $filter = trim((string) ($req->query['filter'] ?? 'all'));
        $status = trim((string) ($req->query['status'] ?? ''));

        $now = date('Y-m-d H:i:s');
        $in7days = date('Y-m-d H:i:s', strtotime('+7 days'));
        $in15days = date('Y-m-d H:i:s', strtotime('+15 days'));
        $in30days = date('Y-m-d H:i:s', strtotime('+30 days'));

        $where = "u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL";
        $params = [];

        if ($search !== '') {
            $where .= " AND (u.name LIKE :s1 OR u.email LIKE :s2 OR u.phone LIKE :s3 OR u.recoveryEmail LIKE :s4 OR p.name LIKE :s5 OR uf.notes LIKE :s6 OR u.recoveryPhone LIKE :s7 OR u.id LIKE :s8 OR u.referralCode LIKE :s9)";
            $params[':s1'] = "%$search%";
            $params[':s2'] = "%$search%";
            $params[':s3'] = "%$search%";
            $params[':s4'] = "%$search%";
            $params[':s5'] = "%$search%";
            $params[':s6'] = "%$search%";
            $params[':s7'] = "%$search%";
            $params[':s8'] = "%$search%";
            $params[':s9'] = "%$search%";
        }

        if ($status !== '' && $status !== 'all') {
            if ($status === 'PENDING') {
                $where .= " AND (uf.status = 'PENDING' OR uf.status IS NULL)";
            } else {
                $where .= " AND uf.status = :fstatus";
                $params[':fstatus'] = $status;
            }
        }

        if ($filter === 'expiring_7') {
            $where .= " AND w.renewalDate IS NOT NULL AND w.renewalDate BETWEEN '$now' AND '$in7days'";
        } elseif ($filter === 'expiring_15') {
            $where .= " AND w.renewalDate IS NOT NULL AND w.renewalDate BETWEEN '$now' AND '$in15days'";
        } elseif ($filter === 'expiring_30') {
            $where .= " AND w.renewalDate IS NOT NULL AND w.renewalDate BETWEEN '$now' AND '$in30days'";
        } elseif ($filter === 'overdue') {
            $where .= " AND w.renewalDate IS NOT NULL AND w.renewalDate < '$now'";
        } elseif ($filter === 'high_storage') {
            $where .= " AND (u.storageUsed > 0 AND u.storageLimit > 0 AND (u.storageUsed / u.storageLimit) >= 0.8)";
        } elseif ($filter === 'pending_followup') {
            $where .= " AND (uf.status IS NULL OR uf.status = 'PENDING' OR uf.status = 'IN_DISCUSSION')";
        } elseif ($filter === 'renewed') {
            $where .= " AND uf.status = 'RENEWED'";
        }

        // Summary KPI counts across all domain accounts
        $kpiExpiring7 = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate BETWEEN '$now' AND '$in7days'"
        );
        $kpiExpiring15 = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate BETWEEN '$now' AND '$in15days'"
        );
        $kpiExpiring30 = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate BETWEEN '$now' AND '$in30days'"
        );
        $kpiOverdue = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND w.renewalDate IS NOT NULL AND w.renewalDate < '$now'"
        );
        $kpiHighStorage = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND u.storageUsed > 0 AND u.storageLimit > 0 AND (u.storageUsed / u.storageLimit) >= 0.8"
        );
        $kpiPendingFollowup = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `UserFollowup` uf ON uf.userId = u.id
             WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL AND (uf.status IS NULL OR uf.status = 'PENDING' OR uf.status = 'IN_DISCUSSION')"
        );
        $kpiTotalStorageUsed = (float) (Database::scalar(
            "SELECT SUM(u.storageUsed) FROM `User` u WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL"
        ) ?? 0);
        $kpiTotalSharedDrives = (int) Database::scalar(
            "SELECT SUM(u.sharedDrivesCount) FROM `User` u WHERE u.role NOT IN ('SUPERADMIN', 'ADMIN') AND u.deletedAt IS NULL"
        );

        $totalFiltered = (int) Database::scalar(
            "SELECT COUNT(*) FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             LEFT JOIN `UserFollowup` uf ON uf.userId = u.id
             WHERE $where",
            $params
        );

        $rows = Database::query(
            "SELECT u.id, u.name, u.email, u.phone, u.recoveryEmail, u.recoveryPhone, u.role, u.isDisabled, u.createdAt,
                    u.storageUsed, u.storageLimit, u.sharedDrivesCount, u.sharedDrivesStorage,
                    w.status AS wsStatus, w.renewalDate, w.billingPeriod, w.autoRenew, w.graceExpiry,
                    p.name AS planName, p.storageGB AS planStorageGB,
                    uf.id AS followupId, uf.status AS followupStatus, uf.contactMethod, uf.notes AS followupNotes,
                    uf.nextFollowupDate, uf.lastContactedAt,
                    a.name AS adminName
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             LEFT JOIN `UserFollowup` uf ON uf.userId = u.id
             LEFT JOIN `User` a ON a.id = uf.adminId
             WHERE $where
             ORDER BY
               CASE
                 WHEN w.renewalDate IS NOT NULL AND w.renewalDate < '$now' THEN 1
                 WHEN w.renewalDate IS NOT NULL AND w.renewalDate <= '$in7days' THEN 2
                 WHEN w.renewalDate IS NOT NULL AND w.renewalDate <= '$in30days' THEN 3
                 ELSE 4
               END ASC,
               w.renewalDate ASC,
               u.createdAt DESC
             LIMIT :lim OFFSET :skip",
            array_merge($params, [':lim' => $limit, ':skip' => $skip])
        );

        $users = [];
        foreach ($rows as $r) {
            $planGb = (int) ($r['planStorageGB'] ?? 0);
            $limitBytes = (int) ($r['storageLimit'] ?: ($planGb > 0 ? $planGb * 1024 * 1024 * 1024 : 500 * 1024 * 1024 * 1024));
            $usedBytes  = (int) ($r['storageUsed'] ?? 0);
            $storagePct = $limitBytes > 0 ? round(($usedBytes / $limitBytes) * 100, 2) : 0;

            $daysUntil = null;
            $isOverdue = false;
            if (!empty($r['renewalDate'])) {
                $renTime = strtotime($r['renewalDate']);
                $diffSec = $renTime - time();
                $daysUntil = (int) round($diffSec / 86400);
                $isOverdue = $diffSec < 0;
            }

            $users[] = [
                'id'                  => (int) $r['id'],
                'name'                => $r['name'],
                'email'               => $r['email'],
                'phone'               => $r['phone'],
                'recoveryEmail'       => $r['recoveryEmail'],
                'recoveryPhone'       => $r['recoveryPhone'],
                'role'                => $r['role'],
                'status'              => $r['wsStatus'] ?? ($r['isDisabled'] ? 'SUSPENDED' : 'ACTIVE'),
                'isDisabled'          => (bool) $r['isDisabled'],
                'plan'                => $r['planName'] ?? '500GB Cloud Storage',
                'planStorageGB'       => $planGb ?: 500,
                'storageUsed'         => $usedBytes,
                'storageLimit'        => $limitBytes,
                'storagePercent'      => $storagePct,
                'sharedDrivesCount'   => (int) ($r['sharedDrivesCount'] ?? 0),
                'sharedDrivesStorage' => (int) ($r['sharedDrivesStorage'] ?? 0),
                'renewalDate'         => $r['renewalDate'],
                'daysUntilRenewal'    => $daysUntil,
                'isOverdue'           => $isOverdue,
                'billingPeriod'       => $r['billingPeriod'] ?? 'yearly',
                'autoRenew'           => (bool) ($r['autoRenew'] ?? false),
                'graceExpiry'         => $r['graceExpiry'],
                'followupStatus'      => $r['followupStatus'] ?? 'PENDING',
                'followupMethod'      => $r['contactMethod'],
                'nextFollowupDate'    => $r['nextFollowupDate'],
                'lastContactedAt'     => $r['lastContactedAt'],
                'latestFollowupNote'  => $r['followupNotes'],
                'followup'            => [
                    'id'               => $r['followupId'] ? (int) $r['followupId'] : null,
                    'status'           => $r['followupStatus'] ?? 'PENDING',
                    'contactMethod'    => $r['contactMethod'],
                    'notes'            => $r['followupNotes'],
                    'nextFollowupDate' => $r['nextFollowupDate'],
                    'lastContactedAt'  => $r['lastContactedAt'],
                    'adminName'        => $r['adminName'],
                ],
            ];
        }

        Response::json([
            'summary' => [
                'totalUsers'            => $totalFiltered,
                'expiringIn7Days'       => $kpiExpiring7,
                'expiringIn15Days'      => $kpiExpiring15,
                'expiringIn30Days'      => $kpiExpiring30,
                'overdue'               => $kpiOverdue,
                'highStorage'           => $kpiHighStorage,
                'pendingFollowups'      => $kpiPendingFollowup,
                'totalStorageUsedBytes' => $kpiTotalStorageUsed,
                'totalSharedDrives'     => $kpiTotalSharedDrives,
            ],
            'users'      => $users,
            'total'      => $totalFiltered,
            'page'       => (int) floor($skip / $limit) + 1,
            'totalPages' => (int) ceil($totalFiltered / $limit),
        ]);
    }

    public function getUserFollowups(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $user = Database::queryOne(
            "SELECT u.id, u.name, u.email, u.phone, u.recoveryEmail, u.recoveryPhone,
                    u.storageUsed, u.storageLimit, u.sharedDrivesCount, u.sharedDrivesStorage,
                    w.renewalDate, w.billingPeriod, w.autoRenew, p.name AS planName, p.storageGB
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.id = :id",
            [':id' => $userId]
        );
        if (!$user) Response::error('User not found', 404);

        $followup = Database::queryOne(
            "SELECT uf.*, a.name AS adminName FROM `UserFollowup` uf
             LEFT JOIN `User` a ON a.id = uf.adminId
             WHERE uf.userId = :uid",
            [':uid' => $userId]
        );

        $notes = Database::query(
            "SELECT ufn.*, COALESCE(a.name, ufn.adminName) AS adminName
             FROM `UserFollowupNote` ufn
             LEFT JOIN `User` a ON a.id = ufn.adminId
             WHERE ufn.userId = :uid
             ORDER BY ufn.createdAt DESC",
            [':uid' => $userId]
        );

        Response::json([
            'user'     => $user,
            'followup' => $followup ?: [
                'status'           => 'PENDING',
                'contactMethod'    => null,
                'notes'            => null,
                'nextFollowupDate' => null,
                'lastContactedAt'  => null,
            ],
            'notes'    => $notes,
        ]);
    }

    public function saveUserFollowup(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && in_array($callerPerms['renewals'], ['view', 'full', 'edit'], true);
            $hasUserAccess = isset($callerPerms['users']) && in_array($callerPerms['users'], ['edit', 'full'], true);
            if (!$hasRenewalAccess && !$hasUserAccess) {
                Response::error('Forbidden: You do not have permission to update followups', 403);
            }
        }
        $adminUser = Database::queryOne('SELECT name FROM `User` WHERE id = :id', [':id' => $adminId]);
        $adminName = $adminUser['name'] ?? 'Admin';

        $status        = strtoupper(trim((string) ($req->body['status'] ?? 'PENDING')));
        $contactMethod = strtoupper(trim((string) ($req->body['contactMethod'] ?? '')));
        $note          = trim((string) ($req->body['note'] ?? ''));
        $nextDate      = !empty($req->body['nextFollowupDate']) ? date('Y-m-d H:i:s', strtotime((string)$req->body['nextFollowupDate'])) : null;
        $markContacted = !empty($req->body['markContacted']) || in_array($status, ['CONTACTED', 'IN_DISCUSSION'], true);
        $phone         = trim((string) ($req->body['phone'] ?? ''));

        if ($phone !== '') {
            Database::execute('UPDATE `User` SET phone = :p WHERE id = :id', [':p' => $phone, ':id' => $userId]);
        }

        $validStatuses = ['PENDING', 'CONTACTED', 'IN_DISCUSSION', 'RENEWED', 'DECLINED', 'CHURNED'];
        if (!in_array($status, $validStatuses, true)) {
            $status = 'PENDING';
        }

        $existing = Database::queryOne('SELECT id, notes FROM `UserFollowup` WHERE userId = :uid', [':uid' => $userId]);
        $now = date('Y-m-d H:i:s');
        $followupId = 0;

        if ($existing) {
            $followupId = (int) $existing['id'];
            $lastContacted = $markContacted ? $now : null;
            $updateSql = 'UPDATE `UserFollowup` SET
                adminId = :aid,
                status = :st,
                contactMethod = :cm,
                notes = :nt,
                nextFollowupDate = :nfd,
                updatedAt = :now' . ($markContacted ? ', lastContactedAt = :lca' : '') . '
                WHERE id = :id';
            $params = [
                ':aid' => $adminId,
                ':st'  => $status,
                ':cm'  => $contactMethod ?: null,
                ':nt'  => $note ?: $existing['notes'],
                ':nfd' => $nextDate,
                ':now' => $now,
                ':id'  => $followupId,
            ];
            if ($markContacted) {
                $params[':lca'] = $lastContacted;
            }
            Database::execute($updateSql, $params);
        } else {
            $followupId = Database::insert(
                'INSERT INTO `UserFollowup` (userId, adminId, status, contactMethod, notes, nextFollowupDate, lastContactedAt, createdAt, updatedAt)
                 VALUES (:uid, :aid, :st, :cm, :nt, :nfd, :lca, :ca, :ua)',
                [
                    ':uid' => $userId,
                    ':aid' => $adminId,
                    ':st'  => $status,
                    ':cm'  => $contactMethod ?: null,
                    ':nt'  => $note ?: null,
                    ':nfd' => $nextDate,
                    ':lca' => $markContacted ? $now : null,
                    ':ca'  => $now,
                    ':ua'  => $now,
                ]
            );
        }

        if ($note !== '' || $status !== '') {
            Database::insert(
                'INSERT INTO `UserFollowupNote` (followupId, userId, adminId, adminName, note, status, contactMethod, createdAt)
                 VALUES (:fid, :uid, :aid, :an, :note, :st, :cm, :now)',
                [
                    ':fid'  => $followupId,
                    ':uid'  => $userId,
                    ':aid'  => $adminId,
                    ':an'   => $adminName,
                    ':note' => $note ?: "Status updated to $status",
                    ':st'   => $status,
                    ':cm'   => $contactMethod ?: null,
                    ':now'  => $now,
                ]
            );
        }

        AuditService::log('ADMIN_SAVED_USER_FOLLOWUP', $adminId, $req->ip, [
            'targetUserId'  => $userId,
            'status'        => $status,
            'contactMethod' => $contactMethod,
            'nextDate'      => $nextDate,
        ]);

        Response::json([
            'success'    => true,
            'followupId' => $followupId,
            'status'     => $status,
            'message'    => 'Follow-up saved successfully',
        ]);
    }

    public function sendRenewalReminder(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $user = Database::queryOne(
            "SELECT u.id, u.name, u.email, u.recoveryEmail, u.storageUsed, u.storageLimit,
                    w.renewalDate, w.billingPeriod, p.name AS planName, p.storageGB, p.yearlyPrice, p.priceINR
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.id = :id",
            [':id' => $userId]
        );
        if (!$user) Response::error('User not found', 404);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && in_array($callerPerms['renewals'], ['view', 'full', 'edit'], true);
            $hasUserAccess = isset($callerPerms['users']) && in_array($callerPerms['users'], ['edit', 'full'], true);
            if (!$hasRenewalAccess && !$hasUserAccess) {
                Response::error('Forbidden: You do not have permission to send renewal reminders', 403);
            }
        }

        $adminUser = Database::queryOne('SELECT name FROM `User` WHERE id = :id', [':id' => $adminId]);
        $adminName = $adminUser['name'] ?? 'Support Team';

        $planName = $user['planName'] ?? '500GB Cloud Storage';
        $dueDate = !empty($user['renewalDate']) ? substr((string) $user['renewalDate'], 0, 10) : null;

        $destEmails = array_values(array_filter([$user['recoveryEmail'] ?? null, $user['email']]));
        if (empty($destEmails)) {
            Response::error('No valid recipient email on user account', 400);
        }

        // Prefer an active unpaid quotation payment link if one exists for this user
        $activeQuote = Database::queryOne(
            "SELECT id, token, status, planName, totalAmount, renewalDate
               FROM `quotations`
              WHERE userId = :u AND status IN ('APPROVED','ACCEPTED','SENT')
              ORDER BY id DESC LIMIT 1",
            [':u' => $userId]
        );
        $baseUrl = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com');
        if ($activeQuote && !empty($activeQuote['token'])) {
            $payLink = $baseUrl . '/pay/' . $activeQuote['token'];
            $amount  = (float) ($activeQuote['totalAmount'] ?? 0);
            $planName = trim((string) ($activeQuote['planName'] ?? '')) ?: $planName;
            $dueDate  = !empty($activeQuote['renewalDate']) ? substr((string) $activeQuote['renewalDate'], 0, 10) : $dueDate;
            $paymentStatus = (string) ($activeQuote['status'] ?? 'PENDING');
            $isPrevGenerated = true;
        } else {
            $payLink = $baseUrl . '/user/plans';
            $amount  = (float) (($user['yearlyPrice'] ?? 0) ?: ($user['priceINR'] ?? 0));
            $paymentStatus = 'PENDING';
            $isPrevGenerated = false;
        }

        $sentCount = 0;
        foreach ($destEmails as $em) {
            if (EmailService::sendRenewalPaymentEmail($em, [
                'customerName'          => $user['name'] ?: 'Customer',
                'planName'              => $planName,
                'amount'                => $amount,
                'paymentLink'           => $payLink,
                'paymentStatus'         => $paymentStatus,
                'dueDate'               => $dueDate,
                'isPreviouslyGenerated' => $isPrevGenerated,
            ])) {
                $sentCount++;
            }
        }

        if ($sentCount === 0) {
            Response::error('Failed to send reminder email. Please verify mail service settings.', 500);
        }

        $now = date('Y-m-d H:i:s');
        $existing = Database::queryOne('SELECT id, status FROM `UserFollowup` WHERE userId = :uid', [':uid' => $userId]);
        $newStatus = ($existing && in_array($existing['status'], ['IN_DISCUSSION', 'RENEWED'], true))
            ? $existing['status']
            : 'CONTACTED';

        if ($existing) {
            Database::execute(
                'UPDATE `UserFollowup` SET status = :st, contactMethod = :cm, lastContactedAt = :lca, updatedAt = :now WHERE id = :id',
                [':st' => $newStatus, ':cm' => 'EMAIL', ':lca' => $now, ':now' => $now, ':id' => $existing['id']]
            );
            $fid = (int) $existing['id'];
        } else {
            $fid = Database::insert(
                'INSERT INTO `UserFollowup` (userId, adminId, status, contactMethod, notes, lastContactedAt, createdAt, updatedAt)
                 VALUES (:uid, :aid, :st, :cm, :nt, :lca, :ca, :ua)',
                [
                    ':uid' => $userId,
                    ':aid' => $adminId,
                    ':st'  => $newStatus,
                    ':cm'  => 'EMAIL',
                    ':nt'  => 'Automated renewal reminder email sent',
                    ':lca' => $now,
                    ':ca'  => $now,
                    ':ua'  => $now,
                ]
            );
        }

        Database::insert(
            'INSERT INTO `UserFollowupNote` (followupId, userId, adminId, adminName, note, status, contactMethod, createdAt)
             VALUES (:fid, :uid, :aid, :an, :note, :st, :cm, :now)',
            [
                ':fid'  => $fid,
                ':uid'  => $userId,
                ':aid'  => $adminId,
                ':an'   => $adminName,
                ':note' => 'Sent renewal reminder email to: ' . implode(', ', $destEmails),
                ':st'   => $newStatus,
                ':cm'   => 'EMAIL',
                ':now'  => $now,
            ]
        );

        AuditService::log('ADMIN_SENT_RENEWAL_REMINDER', $adminId, $req->ip, [
            'targetUserId' => $userId,
            'recipients'   => $destEmails,
            'plan'         => $planName,
        ]);

        Response::json([
            'success'    => true,
            'recipients' => $destEmails,
            'message'    => 'Renewal reminder email sent successfully to ' . implode(', ', $destEmails),
        ]);
    }

    public function syncUserStorage(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $this->requireRight($req, 'canSyncGoogleWorkspace', 'Forbidden: You do not have permission to sync Google Workspace storage');

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $callerRights = ConfigService::getEffectiveUserRights($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && in_array($callerPerms['renewals'], ['view', 'full', 'edit'], true);
            $hasUserAccess = isset($callerPerms['users']) && in_array($callerPerms['users'], ['edit', 'full'], true);
            $hasStorageRight = !empty($callerRights['canRefreshStorage']) || !empty($callerRights['canManageSharedDrives']);
            if (!$hasRenewalAccess && !$hasUserAccess && !$hasStorageRight) {
                Response::error('Forbidden: You do not have permission to sync storage', 403);
            }
        }
        $wsEmail = $this->resolveWorkspaceEmailForUser($userId);
        if (!$wsEmail) {
            Response::error('User does not have an active Google Workspace account', 400);
        }

        $storageInfo = GoogleWorkspaceService::getStorageInfo($wsEmail);
        $drives = GoogleWorkspaceService::getSharedDrives($wsEmail, true);
        if ($storageInfo === null && $drives === null) {
            Response::error('Could not fetch live storage from Google Workspace right now; existing cached value preserved.', 502);
        }

        $usedBytes = $storageInfo ? (int) $storageInfo['used'] : null;
        $driveCount = is_array($drives) ? count($drives) : null;
        $driveStorage = null;
        if (is_array($drives)) {
            $driveStorage = 0;
            foreach ($drives as $d) {
                $driveStorage += (int) ($d['storageUsed'] ?? 0);
            }
        }

        $existingRow = Database::queryOne('SELECT storageUsed, sharedDrivesCount, sharedDrivesStorage FROM `User` WHERE id = :id', [':id' => $userId]);
        $finalUsedBytes = $usedBytes ?? (int) ($existingRow['storageUsed'] ?? 0);
        $finalDriveCount = $driveCount ?? (int) ($existingRow['sharedDrivesCount'] ?? 0);
        $finalDriveStorage = $driveStorage ?? (int) ($existingRow['sharedDrivesStorage'] ?? 0);
        $totalCombinedStorage = ($usedBytes !== null || $driveStorage !== null)
            ? (($usedBytes ?? 0) + ($driveStorage ?? 0))
            : $finalUsedBytes;

        if ($storageInfo !== null) {
            Database::execute(
                'UPDATE `User` SET storageUsed = :used, sharedDrivesCount = :sdc, sharedDrivesStorage = :sds WHERE id = :id',
                [
                    ':used' => $totalCombinedStorage,
                    ':sdc'  => $finalDriveCount,
                    ':sds'  => $finalDriveStorage,
                    ':id'   => $userId,
                ]
            );
        }

        Response::json([
            'success'             => true,
            'storageUsed'         => $totalCombinedStorage,
            'personalUsed'        => $usedBytes ?? 0,
            'sharedDrivesCount'   => $finalDriveCount,
            'sharedDrivesStorage' => $finalDriveStorage,
            'breakdown'           => $storageInfo ? [
                'drive'        => $storageInfo['drive'],
                'driveTrash'   => $storageInfo['driveTrash'],
                'mail'         => $storageInfo['mail'],
                'sharedDrives' => $finalDriveStorage,
            ] : null,
            'drives'              => $drives ?? [],
        ]);
    }

    public function syncAllUsersStorage(Request $req): void
    {
        $this->requireRight($req, 'canSyncGoogleWorkspace', 'Forbidden: You do not have permission to sync Google Workspace storage');
        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            if (empty($callerPerms['users']) || !in_array($callerPerms['users'], ['edit', 'full'], true)) {
                Response::error('Forbidden: You do not have permission to sync storage', 403);
            }
        }

        $limit = min(50, max(1, (int) ($req->query['limit'] ?? 25)));
        $users = Database::query(
            "SELECT id, email FROM `User` 
             WHERE role NOT IN ('SUPERADMIN', 'ADMIN') AND deletedAt IS NULL AND isDisabled = 0
             ORDER BY updatedAt ASC
             LIMIT :lim",
            [':lim' => $limit]
        );

        $synced = 0;
        $errors = [];

        foreach ($users as $u) {
            $wsEmail = $this->resolveWorkspaceEmailForUser((int) $u['id']);
            if (!$wsEmail) continue;

            try {
                $storageInfo = GoogleWorkspaceService::getStorageInfo($wsEmail);
                if ($storageInfo === null) {
                    $errors[] = $u['email'] . ': Google storage lookup returned null (preserved existing)';
                    continue;
                }
                $usedBytes = (int) $storageInfo['used'];

                $drives = GoogleWorkspaceService::getSharedDrives($wsEmail);
                $driveCount = is_array($drives) ? count($drives) : 0;
                $driveStorage = 0;
                if (is_array($drives)) {
                    foreach ($drives as $d) {
                        $driveStorage += (int) ($d['storageUsed'] ?? 0);
                    }
                }

                $totalCombined = $usedBytes + $driveStorage;

                Database::execute(
                    'UPDATE `User` SET storageUsed = :used, sharedDrivesCount = :sdc, sharedDrivesStorage = :sds, updatedAt = NOW() WHERE id = :id',
                    [
                        ':used' => $totalCombined,
                        ':sdc'  => $driveCount,
                        ':sds'  => $driveStorage,
                        ':id'   => $u['id'],
                    ]
                );
                $synced++;
            } catch (Throwable $e) {
                $errors[] = $u['email'] . ': ' . $e->getMessage();
            }
        }

        Response::json([
            'success' => true,
            'synced'  => $synced,
            'total'   => count($users),
            'errors'  => $errors,
        ]);
    }

    public function markUserRenewed(Request $req): void
    {
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) Response::error('Invalid user ID', 400);

        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);

        // Permission check: SUPERADMIN or Admin with 'renewals' or 'users' edit permission
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && in_array($callerPerms['renewals'], ['view', 'full', 'edit'], true);
            $hasUserAccess = isset($callerPerms['users']) && in_array($callerPerms['users'], ['edit', 'full'], true);
            if (!$hasRenewalAccess && !$hasUserAccess) {
                Response::error('Forbidden: You do not have permission to mark renewals', 403);
            }
        }

        $adminUser = Database::queryOne('SELECT name, email FROM `User` WHERE id = :id', [':id' => $adminId]);
        $adminName = $adminUser['name'] ?? 'Admin';

        $user = Database::queryOne(
            "SELECT u.*, w.id AS wsId, w.renewalDate AS wsRenewalDate, w.planId AS wsPlanId,
                    p.name AS planName, p.storageGB, p.yearlyPrice, p.priceINR, p.price AS planPrice
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.id = :id",
            [':id' => $userId]
        );
        if (!$user) Response::error('User not found', 404);

        $duration          = strtolower(trim((string) ($req->body['duration'] ?? '1_year')));
        $customRenewalDate = trim((string) ($req->body['customRenewalDate'] ?? ''));
        $paymentMethod     = strtoupper(trim((string) ($req->body['paymentMethod'] ?? 'UPI')));
        $referenceNumber   = trim((string) ($req->body['referenceNumber'] ?? ''));
        $amount            = (float) ($req->body['amount'] ?? 0);
        $notes             = trim((string) ($req->body['notes'] ?? ''));
        $sendEmail         = !isset($req->body['sendConfirmationEmail']) || (bool) $req->body['sendConfirmationEmail'];

        // Determine base timestamp for cumulative renewal calculation
        $currentRenewal = !empty($user['wsRenewalDate']) ? $user['wsRenewalDate'] : null;
        $hasFutureExpiry = false;

        if ($currentRenewal) {
            $curTs = strtotime($currentRenewal);
            if ($curTs > time()) {
                $hasFutureExpiry = true;
                $baseTs = $curTs;
            } else {
                $baseTs = time();
            }
        } else {
            $baseTs = time();
        }

        // Calculate new renewal date
        if ($customRenewalDate !== '') {
            $newRenewalTs = strtotime($customRenewalDate);
            if (!$newRenewalTs) {
                Response::error('Invalid custom renewal date format', 400);
            }
            $newRenewalDate = date('Y-m-d H:i:s', $newRenewalTs);
        } else {
            switch ($duration) {
                case '1_month':
                    $newRenewalDate = date('Y-m-d H:i:s', strtotime('+1 month', $baseTs));
                    break;
                case '3_months':
                    $newRenewalDate = date('Y-m-d H:i:s', strtotime('+3 months', $baseTs));
                    break;
                case '6_months':
                    $newRenewalDate = date('Y-m-d H:i:s', strtotime('+6 months', $baseTs));
                    break;
                case '2_years':
                    $newRenewalDate = date('Y-m-d H:i:s', strtotime('+2 years', $baseTs));
                    break;
                case '1_year':
                default:
                    $newRenewalDate = date('Y-m-d H:i:s', strtotime('+1 year', $baseTs));
                    break;
            }
        }

        $now = date('Y-m-d H:i:s');

        // Update or insert Workspace
        if (!empty($user['wsId'])) {
            Database::execute(
                'UPDATE `Workspace` SET status = \'ACTIVE\', renewalDate = :rd, updatedAt = :now WHERE id = :wid',
                [':rd' => $newRenewalDate, ':now' => $now, ':wid' => $user['wsId']]
            );
            WhatsappAutomationService::cancelPendingForWorkspace((int) $user['wsId']);
        } else {
            $planId = (int) ($user['wsPlanId'] ?: 1);
            Database::insert(
                'INSERT INTO `Workspace` (userId, planId, status, renewalDate, billingPeriod, autoRenew, createdAt, updatedAt)
                 VALUES (:uid, :pid, \'ACTIVE\', :rd, \'yearly\', 0, :now1, :now2)',
                [':uid' => $userId, ':pid' => $planId, ':rd' => $newRenewalDate, ':now1' => $now, ':now2' => $now]
            );
        }

        // Reactivate / unsuspend user account if it was deactivated or suspended due to expiry
        Database::execute(
            'UPDATE `User` SET isDisabled = 0, deletedAt = NULL, scheduledGwsDeleteAt = NULL, updatedAt = :now WHERE id = :id',
            [':now' => $now, ':id' => $userId]
        );

        // If Google Workspace account exists and was suspended, attempt unsuspend
        try {
            if (!empty($user['email']) && GoogleWorkspaceService::isProvisioned($user['email'])) {
                GoogleWorkspaceService::unsuspendUser($user['email']);
            }
        } catch (\Throwable $gwEx) {
            Logger::warning("Could not unsuspend Google Workspace user {$user['email']}: " . $gwEx->getMessage());
        }

        // Update or Insert UserFollowup
        $fmtNewDate = date('d M Y', strtotime($newRenewalDate));
        $summaryParts = [];
        $summaryParts[] = "Renewed by {$adminName}";
        $summaryParts[] = "Extended to {$fmtNewDate}";
        if ($hasFutureExpiry) {
            $daysPreserved = (int) floor((strtotime($currentRenewal) - time()) / 86400);
            $summaryParts[] = "({$daysPreserved} remaining days preserved cumulatively)";
        }
        $summaryParts[] = "Paid via {$paymentMethod}";
        if ($referenceNumber !== '') $summaryParts[] = "Ref: {$referenceNumber}";
        if ($amount > 0) $summaryParts[] = "Amount: ₹" . number_format($amount, 2);
        if ($notes !== '') $summaryParts[] = "Note: {$notes}";

        $fupSummary = implode(' · ', $summaryParts);

        $existingFup = Database::queryOne('SELECT id FROM `UserFollowup` WHERE userId = :uid', [':uid' => $userId]);
        if ($existingFup) {
            Database::execute(
                'UPDATE `UserFollowup` SET status = \'RENEWED\', adminId = :aid, contactMethod = :cm, notes = :nt, lastContactedAt = :lca, updatedAt = :now WHERE id = :id',
                [
                    ':aid' => $adminId,
                    ':cm'  => $paymentMethod,
                    ':nt'  => $fupSummary,
                    ':lca' => $now,
                    ':now' => $now,
                    ':id'  => $existingFup['id'],
                ]
            );
            $fupId = (int) $existingFup['id'];
        } else {
            $fupId = Database::insert(
                'INSERT INTO `UserFollowup` (userId, adminId, status, contactMethod, notes, lastContactedAt, createdAt, updatedAt)
                 VALUES (:uid, :aid, \'RENEWED\', :cm, :nt, :lca, :now1, :now2)',
                [
                    ':uid'  => $userId,
                    ':aid'  => $adminId,
                    ':cm'   => $paymentMethod,
                    ':nt'   => $fupSummary,
                    ':lca'  => $now,
                    ':now1' => $now,
                    ':now2' => $now,
                ]
            );
        }

        // Add history log note in UserFollowupNote
        Database::insert(
            'INSERT INTO `UserFollowupNote` (followupId, userId, adminId, adminName, note, status, contactMethod, createdAt)
             VALUES (:fid, :uid, :aid, :an, :note, \'RENEWED\', :cm, :now)',
            [
                ':fid'  => $fupId,
                ':uid'  => $userId,
                ':aid'  => $adminId,
                ':an'   => $adminName,
                ':note' => "OFFLINE/MANUAL RENEWAL RECORDED: {$fupSummary}",
                ':cm'   => $paymentMethod,
                ':now'  => $now,
            ]
        );

        // Record in Order table for revenue & accounting records
        try {
            $payRef = $referenceNumber ?: ('ADMIN-RENEW-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8)));
            Database::insert(
                'INSERT INTO `Order` (userId, planId, amount, currency, status, paymentId, gatewayTxId, createdAt, updatedAt)
                 VALUES (:uid, :pid, :amt, \'INR\', \'PAID\', :payId, :ref, :now1, :now2)',
                [
                    ':uid'   => $userId,
                    ':pid'   => (int) ($user['wsPlanId'] ?: 1),
                    ':amt'   => $amount,
                    ':payId' => 'MANUAL_' . $paymentMethod,
                    ':ref'   => $payRef,
                    ':now1'  => $now,
                    ':now2'  => $now,
                ]
            );
        } catch (\Throwable $orderEx) {
            Logger::warning("Could not create Order row: " . $orderEx->getMessage());
        }

        // Send confirmation email to user
        if ($sendEmail) {
            try {
                $planName = $user['planName'] ?? 'Cloud Storage Plan';
                $destEmails = array_values(array_filter([$user['email'], $user['recoveryEmail'] ?? null]));
                $subject = "Renewal Confirmed: Your WebMyDrive Subscription Has Been Extended";
                $portalUrl = (defined('SITE_URL') && SITE_URL !== '' ? rtrim(SITE_URL, '/') : 'https://webmydrive.com') . '/login';

                $htmlContent = "
                <div style='font-family: Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1e293b; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;'>
                    <div style='text-align: center; margin-bottom: 24px;'>
                        <h1 style='color: #059669; font-size: 24px; font-weight: 800; margin: 0;'>WebMyDrive</h1>
                        <p style='color: #64748b; font-size: 13px; margin: 4px 0 0;'>Subscription Renewal Confirmation</p>
                    </div>
                    <div style='background: #f0fdf4; border-radius: 8px; padding: 20px; margin-bottom: 20px; border: 1px solid #bbf7d0;'>
                        <h2 style='font-size: 18px; margin: 0 0 12px; color: #166534;'>Hi " . htmlspecialchars($user['name'] ?: 'Valued Customer') . ",</h2>
                        <p style='font-size: 14px; line-height: 1.6; margin: 0 0 16px; color: #15803d;'>
                            Great news! Your payment has been received and verified. Your subscription for <strong>" . htmlspecialchars($planName) . "</strong> has been successfully extended.
                        </p>
                        <div style='background: #ffffff; border-radius: 6px; padding: 14px; margin-bottom: 16px; border: 1px solid #cbd5e1;'>
                            <p style='margin: 4px 0; font-size: 13px;'><strong>New Renewal / Expiry Date:</strong> <span style='color: #059669; font-weight: 700;'>$fmtNewDate</span></p>
                            <p style='margin: 4px 0; font-size: 13px;'><strong>Payment Method:</strong> " . htmlspecialchars($paymentMethod) . "</p>
                            " . ($referenceNumber ? "<p style='margin: 4px 0; font-size: 13px;'><strong>Transaction / UTR:</strong> " . htmlspecialchars($referenceNumber) . "</p>" : "") . "
                            " . ($amount > 0 ? "<p style='margin: 4px 0; font-size: 13px;'><strong>Amount Paid:</strong> ₹" . number_format($amount, 2) . "</p>" : "") . "
                            <p style='margin: 4px 0; font-size: 13px;'><strong>Account Status:</strong> <span style='color: #059669; font-weight: 700;'>ACTIVE</span></p>
                        </div>
                        <div style='text-align: center; margin: 24px 0;'>
                            <a href='$portalUrl' style='display: inline-block; background: #059669; color: #ffffff; font-weight: 600; font-size: 14px; padding: 12px 28px; text-decoration: none; border-radius: 8px;'>Open Customer Portal →</a>
                        </div>
                    </div>
                    <p style='font-size: 12px; color: #64748b; line-height: 1.5; margin: 0;'>
                        If you have any questions or require an invoice, please contact our support team. Thank you for choosing WebMyDrive!
                    </p>
                </div>";

                $plainContent = "Hi " . ($user['name'] ?: 'Customer') . ",\n\nYour WebMyDrive plan ($planName) renewal has been confirmed.\nNew Expiry Date: $fmtNewDate\nPayment Method: $paymentMethod\nAmount: ₹$amount\n\nLogin: $portalUrl\n\nThank you,\nWebMyDrive Support Team";

                foreach ($destEmails as $em) {
                    EmailService::send($em, $subject, $htmlContent, $plainContent);
                }
            } catch (\Throwable $mailEx) {
                Logger::warning("Could not send renewal confirmation email: " . $mailEx->getMessage());
            }
        }

        // Audit Log
        AuditService::log('ADMIN_MARKED_USER_RENEWED', $adminId, $req->ip, [
            'targetUserId'       => $userId,
            'targetUserEmail'    => $user['email'],
            'oldRenewalDate'     => $currentRenewal,
            'newRenewalDate'     => $newRenewalDate,
            'preservedRemaining' => $hasFutureExpiry,
            'paymentMethod'      => $paymentMethod,
            'referenceNumber'    => $referenceNumber,
            'amount'             => $amount,
            'adminName'          => $adminName,
        ]);

        Response::json([
            'success'            => true,
            'oldRenewalDate'     => $currentRenewal,
            'newRenewalDate'     => $newRenewalDate,
            'formattedDate'      => $fmtNewDate,
            'daysUntilRenewal'   => (int) ceil((strtotime($newRenewalDate) - time()) / 86400),
            'preservedRemaining' => $hasFutureExpiry,
            'message'            => "User successfully renewed until {$fmtNewDate}" . ($hasFutureExpiry ? " (remaining validity preserved)" : ""),
        ]);
    }

    // ── Google Admin Console Connection ───────────────────────────────────────

    private function updateEnvFile(array $setVars = [], array $removeKeys = []): void
    {
        $envFile = BASE_PATH . '/.env';
        $lines = file_exists($envFile) ? file($envFile, FILE_IGNORE_NEW_LINES) : [];
        if ($lines === false) {
            $lines = [];
        }

        $handled = [];
        $updatedLines = [];

        foreach ($lines as $line) {
            $matched = false;
            foreach ($removeKeys as $rmKey) {
                if (preg_match('/^\s*' . preg_quote($rmKey, '/') . '\s*=/', $line)) {
                    $matched = true;
                    break;
                }
            }
            if ($matched) {
                continue;
            }

            foreach ($setVars as $key => $val) {
                if (preg_match('/^\s*' . preg_quote($key, '/') . '\s*=/', $line)) {
                    $updatedLines[] = "{$key}={$val}";
                    $handled[$key] = true;
                    $matched = true;
                    break;
                }
            }
            if (!$matched) {
                $updatedLines[] = $line;
            }
        }

        foreach ($setVars as $key => $val) {
            if (empty($handled[$key])) {
                $updatedLines[] = "{$key}={$val}";
            }
            $_ENV[$key] = $val;
            putenv("{$key}={$val}");
        }

        foreach ($removeKeys as $rmKey) {
            unset($_ENV[$rmKey]);
            putenv($rmKey);
        }

        file_put_contents($envFile, implode("\n", $updatedLines) . "\n", LOCK_EX);
    }

    public function getGoogleConnection(Request $req): void
    {
        $meta        = GoogleWorkspaceService::getLockMetadata();
        $credFile    = $meta['credentialsPath'];
        $hasCreds    = $meta['hasCredentials'];
        $encrypted   = $meta['encrypted'];
        $locked      = $meta['locked'];
        $clientEmail = null;
        $projectId   = null;
        $clientId    = null;

        if ($hasCreds && !$locked) {
            try {
                $parsed      = GoogleWorkspaceService::loadAuthConfig();
                $clientEmail = $parsed['client_email'] ?? null;
                $projectId   = $parsed['project_id'] ?? null;
                $clientId    = $parsed['client_id'] ?? null;
            } catch (Throwable $e) {
                Logger::warn('[AdminController] Unable to read Google credentials metadata: ' . $e->getMessage());
            }
        }

        $domain     = defined('APP_DOMAIN') ? APP_DOMAIN : 'webmydrive.com';
        $adminEmail = GoogleWorkspaceService::getAdminEmail();

        if (!$hasCreds) {
            $testResult = ['connected' => false, 'error' => 'No credentials file configured'];
        } elseif ($locked) {
            $testResult = [
                'connected' => false,
                'error'     => 'Credentials file is password-locked. Enter the lock password to unlock this admin session.',
            ];
        } else {
            $testResult = GoogleWorkspaceService::testConnection($domain, $adminEmail);
        }

        Response::json([
            'domain'           => $domain,
            'adminEmail'       => $adminEmail,
            'hasCredentials'   => $hasCreds,
            'encrypted'        => $encrypted,
            'lockMode'         => $meta['lockMode'],
            'passphraseLocked' => $meta['passphraseLocked'],
            'locked'           => $locked,
            'unlocked'         => $meta['unlocked'],
            'credentialsPath'  => $credFile,
            'projectId'        => $projectId,
            'clientEmail'      => $clientEmail,
            'clientId'         => $clientId,
            'connected'        => $testResult['connected'] ?? false,
            'sampleUsers'      => $testResult['sampleUsers'] ?? [],
            'error'            => $testResult['error'] ?? null,
        ]);
    }

    public function saveGoogleConnection(Request $req): void
    {
        $this->requireRight($req, 'canConfigureGoogleConnection', 'Forbidden: You do not have permission to configure Google Workspace connection');
        $domain       = strtolower(trim((string) ($req->body['domain'] ?? '')));
        $adminEmail   = strtolower(trim((string) ($req->body['adminEmail'] ?? '')));
        $credsJson    = trim((string) ($req->body['credentialsJson'] ?? ''));
        $lockPassword = (string) ($req->body['lockPassword'] ?? '');

        if ($domain === '' || $adminEmail === '') {
            Response::error('Workspace Domain and Delegated Admin Email are required.', 400);
        }
        if (!filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
            Response::error('Delegated Admin Email must be a valid email address.', 400);
        }
        if (strcasecmp($adminEmail, GoogleWorkspaceService::PRIMARY_ADMIN_EMAIL) !== 0) {
            Response::error('Only ' . GoogleWorkspaceService::PRIMARY_ADMIN_EMAIL . ' is allowed as the Google Workspace Admin account.', 403);
        }

        // If new service account JSON is provided, validate and save encrypted (.enc)
        $removeKeys = [];
        if ($credsJson !== '') {
            $parsed = json_decode($credsJson, true);
            if (!is_array($parsed) || empty($parsed['client_email']) || empty($parsed['private_key'])) {
                Response::error('Invalid Google Service Account JSON. Must contain client_email and private_key.', 400);
            }
            if ($lockPassword !== '' && strtoupper((string) ($req->user['role'] ?? '')) !== 'SUPERADMIN') {
                Response::error('Only SUPERADMIN can set a credentials lock password.', 403);
            }
            try {
                GoogleWorkspaceService::saveEncryptedCredentials($parsed, $lockPassword !== '' ? $lockPassword : null);
                if ($lockPassword !== '') {
                    $removeKeys[] = 'GOOGLE_CREDENTIALS_KEY';
                }
            } catch (RuntimeException $e) {
                Response::error($e->getMessage(), $e->getCode() >= 400 ? (int) $e->getCode() : 400);
            }
        }

        // Update backend/.env with APP_DOMAIN and GOOGLE_ADMIN_EMAIL (and purge GOOGLE_CREDENTIALS_KEY if password-locked)
        $this->updateEnvFile([
            'APP_DOMAIN'         => $domain,
            'GOOGLE_ADMIN_EMAIL' => $adminEmail,
        ], $removeKeys);

        $meta = GoogleWorkspaceService::getLockMetadata();
        $testResult = $meta['locked']
            ? ['connected' => false, 'error' => 'Credentials file is password-locked. Unlock to verify connection.']
            : GoogleWorkspaceService::testConnection($domain, $adminEmail);

        AuditService::log('ADMIN_UPDATED_GOOGLE_CONNECTION', $req->user['userId'] ?? null, $req->ip, [
            'domain'      => $domain,
            'adminEmail'  => $adminEmail,
            'updatedJson' => $credsJson !== '',
            'lockMode'    => $meta['lockMode'],
            'connected'   => $testResult['connected'] ?? false,
        ]);

        Response::json([
            'success'          => true,
            'domain'           => $domain,
            'adminEmail'       => $adminEmail,
            'lockMode'         => $meta['lockMode'],
            'passphraseLocked' => $meta['passphraseLocked'],
            'locked'           => $meta['locked'],
            'unlocked'         => $meta['unlocked'],
            'connected'        => $testResult['connected'] ?? false,
            'sampleUsers'      => $testResult['sampleUsers'] ?? [],
            'error'            => $testResult['error'] ?? null,
        ]);
    }

    public function unlockGoogleCredentials(Request $req): void
    {
        $password = (string) ($req->body['password'] ?? '');
        if ($password === '') {
            Response::error('Lock password is required.', 400);
        }

        $meta = GoogleWorkspaceService::getLockMetadata();
        if (!$meta['hasCredentials']) {
            Response::error('No credentials file found on server.', 404);
        }

        try {
            $parsed = GoogleWorkspaceService::verifyPassphrase($password);
            if (class_exists('RateLimiter')) {
                RateLimiter::reset($req->ip ?? 'unknown', 'GWS_UNLOCK');
            }
        } catch (Throwable $e) {
            AuditService::log('ADMIN_GOOGLE_UNLOCK_FAILED', $req->user['userId'] ?? null, $req->ip, [
                'reason' => $e->getMessage(),
            ]);
            Response::error('Invalid credentials lock password.', 401);
        }

        $domain     = defined('APP_DOMAIN') ? APP_DOMAIN : 'webmydrive.com';
        $adminEmail = GoogleWorkspaceService::getAdminEmail();
        $testResult = GoogleWorkspaceService::testConnection($domain, $adminEmail);

        AuditService::log('ADMIN_UNLOCKED_GOOGLE_CREDENTIALS', $req->user['userId'] ?? null, $req->ip, [
            'connected' => $testResult['connected'] ?? false,
        ]);

        Response::json([
            'unlocked'    => true,
            'locked'      => false,
            'projectId'   => $parsed['project_id'] ?? null,
            'clientEmail' => $parsed['client_email'] ?? null,
            'clientId'    => $parsed['client_id'] ?? null,
            'connected'   => $testResult['connected'] ?? false,
            'sampleUsers' => $testResult['sampleUsers'] ?? [],
            'error'       => $testResult['error'] ?? null,
        ]);
    }

    public function setGoogleLockPassword(Request $req): void
    {
        if (strtoupper((string) ($req->user['role'] ?? '')) !== 'SUPERADMIN') {
            Response::error('Forbidden: Only SUPERADMIN can set or change the credentials lock password.', 403);
        }
        $this->requireRight($req, 'canConfigureGoogleConnection', 'Forbidden: Missing Google Connection permission');

        $newPassword     = (string) ($req->body['newPassword'] ?? '');
        $currentPassword = (string) ($req->body['currentPassword'] ?? '');

        if (strlen($newPassword) < 8) {
            Response::error('Lock password must be at least 8 characters long.', 400);
        }

        $meta = GoogleWorkspaceService::getLockMetadata();
        if (!$meta['hasCredentials']) {
            Response::error('No Google credentials file found on server.', 404);
        }

        try {
            GoogleWorkspaceService::rekeyWithPassphrase(
                $newPassword,
                $currentPassword !== '' ? $currentPassword : null
            );
        } catch (Throwable $e) {
            $code = (int) $e->getCode();
            Response::error($e->getMessage(), ($code >= 400 && $code < 500) ? $code : 400);
        }

        // Strip GOOGLE_CREDENTIALS_KEY from .env so zero decryption key remains on cPanel disk
        $this->updateEnvFile([], ['GOOGLE_CREDENTIALS_KEY']);

        $domain     = defined('APP_DOMAIN') ? APP_DOMAIN : 'webmydrive.com';
        $adminEmail = GoogleWorkspaceService::getAdminEmail();
        $testResult = GoogleWorkspaceService::testConnection($domain, $adminEmail);

        AuditService::log('ADMIN_SET_GOOGLE_LOCK_PASSWORD', $req->user['userId'] ?? null, $req->ip, [
            'lockMode'  => 'passphrase',
            'connected' => $testResult['connected'] ?? false,
        ]);

        Response::json([
            'success'          => true,
            'lockMode'         => 'passphrase',
            'passphraseLocked' => true,
            'locked'           => false,
            'unlocked'         => true,
            'connected'        => $testResult['connected'] ?? false,
            'sampleUsers'      => $testResult['sampleUsers'] ?? [],
            'error'            => $testResult['error'] ?? null,
        ]);
    }

    public function testGoogleConnection(Request $req): void
    {
        $this->requireRight($req, 'canConfigureGoogleConnection', 'Forbidden: You do not have permission to test Google Workspace connection');
        $meta = GoogleWorkspaceService::getLockMetadata();
        if ($meta['locked']) {
            Response::json([
                'connected' => false,
                'locked'    => true,
                'error'     => 'Credentials file is password-locked. Unlock it first with your lock password.',
            ]);
        }
        $domain     = trim((string) ($req->body['domain'] ?? '')) ?: null;
        $adminEmail = trim((string) ($req->body['adminEmail'] ?? '')) ?: null;
        $result     = GoogleWorkspaceService::testConnection($domain, $adminEmail);
        Response::json($result);
    }

    public function fixWealthoneSeparation(Request $req): void
    {
        try {
            // 1. Align Email Migration invoice (ID 18) and ensure it has NOTHING to do with Order 38
            // DO NOT TOUCH in Zoho Books/Creator - only align portal DB to match existing PDF
            Database::execute(
                "UPDATE `invoices`
                 SET orderId = NULL,
                     planName = 'Email Migration',
                     itemDetails = 'Email Migration (For: Vhorairfan78@gmail.com, Ticket #2885)',
                     baseAmount = 1000.00,
                     gstAmount = 180.00,
                     totalAmount = 1180.00,
                     notes = 'Email Migration (Ticket #2885) | SO-26-27-000277'
                 WHERE id = 18"
            );

            // 2. Fetch Order 38
            $order = Database::queryOne(
                "SELECT o.*, u.name AS userName, u.email AS userEmail,
                        u.recoveryEmail AS userRecoveryEmail, u.phone AS userPhone,
                        p.name AS planName, w.renewalDate, w.billingPeriod
                 FROM `Order` o
                 JOIN `User` u ON u.id = o.userId
                 JOIN `Plan` p ON p.id = o.planId
                 LEFT JOIN `Workspace` w ON w.userId = o.userId
                 WHERE o.id = 38"
            );
            if (!$order) {
                Response::error("Order 38 not found", 404);
                return;
            }

            // Remove any stale SalesEntry pointing to Order 38 that had INV-26-27-000303
            Database::execute("DELETE FROM `SalesEntry` WHERE orderId = 38");

            // 3. Existing or new invoice number
            $existingInv = Database::queryOne("SELECT * FROM `invoices` WHERE orderId = 38 LIMIT 1");
            $finalInvNumber = (!empty($existingInv['invoiceNumber'])) ? (string) $existingInv['invoiceNumber'] : 'INV-26-27-000308';
            $booksInvoiceId = '2098623000010962004';

            // Resolve existing Creator Customer and Company IDs from INV-26-27-000303
            $foundCustId = '';
            $foundCompId = '';
            $debugRow = null;
            $debugError = null;
            try {
                $owner  = ZOHO_CREATOR_ACCOUNT_OWNER;
                $app    = ZOHO_CREATOR_APP_LINK;
                $report = ZOHO_CREATOR_SALES_REPORT;
                $cResp  = ZohoCreatorService::call('GET', "/creator/v2.1/data/{$owner}/{$app}/report/{$report}?max_records=50");
                $debugRow = 'total_rows_' . count($cResp['data'] ?? []);
                foreach ($cResp['data'] ?? [] as $r) {
                    if (strpos((string) ($r['Invoice_No'] ?? ''), '000303') !== false) {
                        $debugRow = $r;
                        $foundCustId = is_array($r['Customer_GSTIN'] ?? null) ? ($r['Customer_GSTIN']['ID'] ?? '') : (string) ($r['Customer_GSTIN'] ?? '');
                        if ($foundCustId === '' && !empty($r['Customer'])) {
                            $foundCustId = is_array($r['Customer']) ? ($r['Customer']['ID'] ?? '') : (string) $r['Customer'];
                        }
                        $foundCompId = is_array($r['Company'] ?? null) ? ($r['Company']['ID'] ?? '') : (string) ($r['Company'] ?? '');
                        break;
                    }
                }
            } catch (Throwable $e) {
                $debugError = $e->getMessage();
                Logger::warn("[AdminController] Could not fetch Creator row 000303: " . $e->getMessage());
            }

            // 4. Create Creator Sales Entry for Order 38
            $customerEmail = 'wealthonefinancials@gmail.com';
            $customerName  = 'Wealthone Financials';
            $customerPhone = '9898096754';
            $billingAddress = [
                'address' => '',
                'city'    => '',
                'state'   => 'Gujarat',
                'zip'     => '',
                'country' => 'India',
            ];

            $salesEntry = SalesEntryService::syncForOrder(38, [
                'planName'          => 'Cloud Storage - Enterprise',
                'customerEmail'     => $customerEmail,
                'customerName'      => $customerName,
                'customerPhone'     => $customerPhone,
                'companyName'       => 'Wealthone Financials',
                'gstNumber'         => '24AABFW1808M1Z4',
                'billingAddress'    => $billingAddress,
                'planRate'          => 15000.00,
                'discountPercent'   => 0.40,
                'discountAmount'    => 6000.00,
                'invoiceNumber'     => $finalInvNumber,
                'paymentId'         => (string) ($order['paymentId'] ?? '5930000000695033'),
                'amount'            => 10620.00,
                'booksInvoiceId'    => $booksInvoiceId,
                'creatorCustomerId' => $foundCustId,
                'creatorCompanyId'  => $foundCompId,
            ], true);

            SalesEntryService::linkBooksInvoice(38, $finalInvNumber, $booksInvoiceId);

            // 6. Insert/Upsert new invoice record in `invoices` table
            $existingInv = Database::queryOne("SELECT id FROM `invoices` WHERE orderId = 38");
            if ($existingInv) {
                Database::execute(
                    "UPDATE `invoices`
                     SET invoiceNumber = :inv, planName = 'Cloud Storage - Enterprise',
                         itemDetails = 'WebMyDrive - Cloud Storage - Enterprise (Yearly) [40% off]',
                         baseAmount = 9000.00, gstAmount = 1620.00, totalAmount = 10620.00,
                         status = 'PAID', notes = :notes
                     WHERE id = :id",
                    [
                        ':inv'   => $finalInvNumber,
                        ':notes' => 'Payment ID: ' . ($order['paymentId'] ?? '5930000000695033') . ' | Zoho Books ' . $booksInvoiceId,
                        ':id'    => $existingInv['id']
                    ]
                );
            } else {
                Database::execute(
                    "INSERT INTO `invoices`
                     (userId, orderId, invoiceNumber, invoiceDate, renewalDate, planName, itemDetails, baseAmount, gstAmount, totalAmount, currency, status, source, notes)
                     VALUES
                     (100, 38, :inv, '2026-09-29', '2027-09-29', 'Cloud Storage - Enterprise', 'WebMyDrive - Cloud Storage - Enterprise (Yearly) [40% off]', 9000.00, 1620.00, 10620.00, 'INR', 'PAID', 'SYSTEM', :notes)",
                    [
                        ':inv'   => $finalInvNumber,
                        ':notes' => 'Payment ID: ' . ($order['paymentId'] ?? '5930000000695033') . ' | Zoho Books ' . $booksInvoiceId,
                    ]
                );
            }

            Response::json([
                'success'        => true,
                'emailMigration' => [
                    'invoiceId'     => 18,
                    'invoiceNumber' => 'INV-26-27-000303',
                    'totalAmount'   => 1180.00,
                    'service'       => 'Email Migration',
                    'touched'       => false,
                ],
                'planPurchase'   => [
                    'orderId'        => 38,
                    'invoiceNumber'  => $finalInvNumber,
                    'booksInvoiceId' => $booksInvoiceId,
                    'totalAmount'    => 10620.00,
                    'service'        => 'Cloud Storage - Enterprise (Yearly)',
                    'salesEntry'     => $salesEntry,
                ]
            ]);
        } catch (Throwable $e) {
            Logger::error("[AdminController] fixWealthoneSeparation failed: " . $e->getMessage() . "\n" . $e->getTraceAsString());
            Response::error($e->getMessage(), 500);
        }
    }

    /**
     * POST /api/admin/zoho/daily-journal { date?: "YYYY-MM-DD" }
     * Manually triggers ZohoBooksService::postDailyWebsiteSalesJournal() for the given date (or yesterday).
     */
    public function postDailyZohoJournal(Request $req): void
    {
        $body = is_array($req->body) ? $req->body : [];
        $date = trim((string) ($body['date'] ?? ''));

        try {
            $res = ZohoBooksService::postDailyWebsiteSalesJournal($date);
            $status = (string) ($res['status'] ?? '');
            if ($status === 'error') {
                Response::error((string) ($res['message'] ?? $res['reason'] ?? 'Failed to post Zoho Books journal'), 400);
                return;
            }
            if ($status === 'created') {
                AuditService::log(
                    'ZOHO_DAILY_JOURNAL_POSTED',
                    (int) ($req->user['userId'] ?? 0),
                    $req->ip ?? null,
                    $res
                );
            }
            Response::json(['success' => true] + $res);
        } catch (Throwable $e) {
            Logger::error('[AdminController] postDailyZohoJournal failed: ' . $e->getMessage());
            Response::error($e->getMessage() ?: 'Failed to post daily journal', 500);
        }
    }

    /**
     * GET /api/admin/zoho/daily-journal/status
     */
    public function getDailyZohoJournalStatus(Request $req): void
    {
        Response::json([
            'enabled' => ConfigService::isZohoDailyJournalEnabled(),
        ]);
    }

    /**
     * PUT /api/admin/zoho/daily-journal/status { enabled: bool }
     */
    public function setDailyZohoJournalStatus(Request $req): void
    {
        $body = is_array($req->body) ? $req->body : [];
        if (!array_key_exists('enabled', $body)) {
            Response::error('enabled boolean is required', 400);
            return;
        }
        $enabled = (bool) $body['enabled'];
        ConfigService::setZohoDailyJournalEnabled($enabled);
        AuditService::log(
            'ZOHO_DAILY_JOURNAL_TOGGLED',
            (int) ($req->user['userId'] ?? 0),
            $req->ip ?? null,
            ['enabled' => $enabled]
        );
        Response::json([
            'success' => true,
            'enabled' => $enabled,
        ]);
    }

    /**
     * GET /api/admin/renewal-templates
     */
    public function getRenewalTemplates(Request $req): void
    {
        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && $callerPerms['renewals'] !== 'none';
            $hasUserAccess = isset($callerPerms['users']) && $callerPerms['users'] !== 'none';
            if (!$hasRenewalAccess && !$hasUserAccess) {
                Response::error('Forbidden: You do not have permission to view renewal templates', 403);
            }
        }

        Response::json([
            'templates' => ConfigService::getRenewalWhatsappTemplates(),
            'defaults'  => ConfigService::defaultRenewalWhatsappTemplates(),
        ]);
    }

    /**
     * PUT /api/admin/renewal-templates
     */
    public function saveRenewalTemplates(Request $req): void
    {
        $caller = $req->user;
        $callerRole = strtoupper($caller['role'] ?? '');
        $adminId = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            if (ConfigService::isReadOnlyAdmin($adminId, $callerRole)) {
                Response::error('Forbidden: Read-only admins cannot edit renewal templates', 403);
            }
            $callerPerms = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $hasRenewalAccess = isset($callerPerms['renewals']) && in_array($callerPerms['renewals'], ['edit', 'full'], true);
            if (!$hasRenewalAccess) {
                Response::error('Forbidden: You do not have permission to edit renewal templates', 403);
            }
        }

        $body = is_array($req->body) ? $req->body : [];
        $templates = $body['templates'] ?? null;
        if (!is_array($templates) || count($templates) === 0) {
            Response::error('Invalid templates payload', 400);
            return;
        }

        $saved = ConfigService::saveRenewalWhatsappTemplates($templates);
        AuditService::log(
            'RENEWAL_TEMPLATES_UPDATED',
            $adminId,
            $req->ip ?? null,
            ['count' => count($saved)]
        );

        Response::json([
            'success'   => true,
            'templates' => $saved,
        ]);
    }
}

