<?php
/**
 * WhatsappController — Admin API & Webhook endpoints for AiSensy WhatsApp Automation.
 */

declare(strict_types=1);

class WhatsappController
{
    private static function requireAdminPermission(Request $req, string $action = 'view'): void
    {
        $caller     = $req->user ?? [];
        $callerRole = strtoupper((string) ($caller['role'] ?? ''));
        if ($callerRole === 'SUPERADMIN') {
            return;
        }
        $adminId = (int) ($caller['userId'] ?? 0);
        $perms   = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
        $level   = $perms['renewals'] ?? ($perms['settings'] ?? 'none');
        $allowed = $action === 'view' ? ['full', 'limited', 'read', 'view'] : ['full', 'limited', 'edit'];
        if (!in_array($level, $allowed, true)) {
            Response::error('Forbidden: insufficient permissions for WhatsApp Automation', 403);
        }
    }

    public function dashboard(Request $req): void
    {
        self::requireAdminPermission($req, 'view');
        $stats    = WhatsappAutomationService::getDashboardStats();
        $settings = WhatsappAutomationService::getSettings();
        Response::json([
            'stats'    => $stats,
            'settings' => $settings,
        ]);
    }

    public function getSettings(Request $req): void
    {
        self::requireAdminPermission($req, 'view');
        Response::json([
            'settings'   => WhatsappAutomationService::getSettings(),
            'connection' => AiSensyService::testConnection(),
        ]);
    }

    public function saveSettings(Request $req): void
    {
        self::requireAdminPermission($req, 'edit');
        $adminId  = (int) ($req->user['userId'] ?? 0) ?: null;
        $settings = WhatsappAutomationService::saveSettings($req->body ?? [], $adminId);
        AuditService::log('WHATSAPP_SETTINGS_UPDATED', $adminId, $_SERVER['REMOTE_ADDR'] ?? null, [
            'settingsId'   => $settings['id'],
            'isEnabled'    => $settings['isEnabled'],
            'dryRun'       => $settings['dryRun'],
            'campaignName' => $settings['campaignName'],
            'scheduleDays' => $settings['scheduleDays'],
        ]);
        Response::json([
            'success'  => true,
            'settings' => $settings,
        ]);
    }

    public function testConnection(Request $req): void
    {
        self::requireAdminPermission($req, 'view');
        Response::json(AiSensyService::testConnection());
    }

    public function renewals(Request $req): void
    {
        self::requireAdminPermission($req, 'view');
        WhatsappAutomationService::ensureTables();

        $search = trim((string) ($req->query['search'] ?? ''));
        $filter = trim((string) ($req->query['filter'] ?? 'all'));
        $showAll = ($req->query['all'] ?? '') === '1';
        $page   = max(1, (int) ($req->query['page'] ?? 1));
        $limit  = min(500, max(10, (int) ($req->query['limit'] ?? 25)));
        $offset = ($page - 1) * $limit;

        $where  = ["u.deletedAt IS NULL", "u.isDisabled = 0"];
        if (!$showAll) {
            $where[] = "w.status = 'ACTIVE'";
        }
        $params = [];

        if ($search !== '') {
            $where[] = '(u.name LIKE :s1 OR u.email LIKE :s2 OR u.phone LIKE :s3 OR u.recoveryPhone LIKE :s4 OR p.name LIKE :s5)';
            $like    = '%' . $search . '%';
            $params[':s1'] = $like;
            $params[':s2'] = $like;
            $params[':s3'] = $like;
            $params[':s4'] = $like;
            $params[':s5'] = $like;
        }

        if ($filter === 'due_30') {
            $where[] = 'w.renewalDate IS NOT NULL AND DATE(w.renewalDate) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)';
        } elseif ($filter === 'due_7') {
            $where[] = 'w.renewalDate IS NOT NULL AND DATE(w.renewalDate) BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)';
        } elseif ($filter === 'expired') {
            $where[] = 'w.renewalDate IS NOT NULL AND DATE(w.renewalDate) < CURDATE()';
        } elseif ($filter === 'invalid_phone') {
            $where[] = "(COALESCE(NULLIF(TRIM(u.phone), ''), NULLIF(TRIM(u.recoveryPhone), '')) IS NULL)";
        }

        $whereSql = implode(' AND ', $where);

        $countRow = Database::queryOne(
            "SELECT COUNT(*) AS cnt
             FROM `Workspace` w
             INNER JOIN `User` u ON u.id = w.userId
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE {$whereSql}",
            $params
        );
        $total = (int) ($countRow['cnt'] ?? 0);

        $rows = Database::query(
            "SELECT w.id AS workspaceId, w.userId, w.status AS workspaceStatus, w.renewalDate, w.billingPeriod,
                    u.name, u.email, u.phone, u.recoveryPhone, u.storageUsed, u.storageLimit, u.sharedDrivesCount,
                    COALESCE(u.whatsappOptIn, 1) AS whatsappOptIn,
                    p.name AS planName, p.storageGB,
                    (SELECT MAX(sentAt) FROM `WhatsappMessageLog` l WHERE l.workspaceId = w.id AND l.status IN ('ACCEPTED','DELIVERED','READ','DRY_RUN')) AS lastReminderAt,
                    (SELECT status FROM `WhatsappMessageLog` l2 WHERE l2.workspaceId = w.id ORDER BY l2.id DESC LIMIT 1) AS lastReminderStatus
             FROM `Workspace` w
             INNER JOIN `User` u ON u.id = w.userId
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE {$whereSql}
             ORDER BY w.renewalDate IS NULL ASC, w.renewalDate ASC
             LIMIT {$limit} OFFSET {$offset}",
            $params
        );

        $settings     = WhatsappAutomationService::getSettings();
        $scheduleDays = $settings['scheduleDays'];
        $today        = new DateTimeImmutable('today', new DateTimeZone('Asia/Kolkata'));

        $items = [];
        foreach ($rows as $r) {
            $rawPhone   = ($r['phone'] ?? '') ?: ($r['recoveryPhone'] ?? '');
            $normalized = AiSensyService::normalizePhone($rawPhone);

            $daysRemaining = null;
            $nextReminderDate = null;
            if (!empty($r['renewalDate'])) {
                $cycleDateStr  = substr((string) $r['renewalDate'], 0, 10);
                $cycleDate     = new DateTimeImmutable($cycleDateStr, new DateTimeZone('Asia/Kolkata'));
                $daysRemaining = (int) $today->diff($cycleDate)->format('%r%a');

                foreach ($scheduleDays as $d) {
                    $candidate = $cycleDate->modify("-{$d} days");
                    if ($candidate >= $today) {
                        $nextReminderDate = $candidate->format('Y-m-d');
                    }
                }
            }

            $items[] = [
                'workspaceId'        => (int) $r['workspaceId'],
                'userId'             => (int) $r['userId'],
                'name'               => $r['name'] ?: 'Valued Customer',
                'email'              => $r['email'],
                'rawPhone'           => $rawPhone,
                'normalizedPhone'    => $normalized,
                'whatsappOptIn'      => (bool) $r['whatsappOptIn'],
                'planName'           => $r['planName'] ?: 'WebMyDrive Plan',
                'renewalDate'        => $r['renewalDate'],
                'daysRemaining'      => $daysRemaining,
                'storageUsed'        => WhatsappAutomationService::formatStorageBytes($r['storageUsed'] ?? 0),
                'storageTotal'       => !empty($r['storageGB'])
                    ? (class_exists('ZohoFlowHelper') ? ZohoFlowHelper::formatStorageLabel((int) $r['storageGB']) : ($r['storageGB'] . ' GB'))
                    : WhatsappAutomationService::formatStorageBytes($r['storageLimit'] ?? 0),
                'sharedDrivesCount'  => (int) ($r['sharedDrivesCount'] ?? 0),
                'workspaceStatus'    => $r['workspaceStatus'],
                'lastReminderAt'     => $r['lastReminderAt'],
                'lastReminderStatus' => $r['lastReminderStatus'],
                'nextReminderDate'   => $nextReminderDate,
            ];
        }

        Response::json([
            'items' => $items,
            'total' => $total,
            'page'  => $page,
            'limit' => $limit,
        ]);
    }

    public function logs(Request $req): void
    {
        self::requireAdminPermission($req, 'view');

        $status = strtoupper(trim((string) ($req->query['status'] ?? '')));
        $search = trim((string) ($req->query['search'] ?? ''));
        $page   = max(1, (int) ($req->query['page'] ?? 1));
        $limit  = min(100, max(10, (int) ($req->query['limit'] ?? 25)));
        $offset = ($page - 1) * $limit;

        $where  = ['1=1'];
        $params = [];

        if ($status !== '' && $status !== 'ALL') {
            $where[] = 'l.status = :st';
            $params[':st'] = $status;
        }
        if ($search !== '') {
            $where[] = '(u.name LIKE :s1 OR u.email LIKE :s2 OR l.destination LIKE :s3 OR l.failureReason LIKE :s4)';
            $like = '%' . $search . '%';
            $params[':s1'] = $like;
            $params[':s2'] = $like;
            $params[':s3'] = $like;
            $params[':s4'] = $like;
        }

        $whereSql = implode(' AND ', $where);
        $countRow = Database::queryOne(
            "SELECT COUNT(*) AS cnt
             FROM `WhatsappMessageLog` l
             LEFT JOIN `User` u ON u.id = l.userId
             WHERE {$whereSql}",
            $params
        );
        $total = (int) ($countRow['cnt'] ?? 0);

        $rows = Database::query(
            "SELECT l.*, u.name AS customerName, u.email AS customerEmail
             FROM `WhatsappMessageLog` l
             LEFT JOIN `User` u ON u.id = l.userId
             WHERE {$whereSql}
             ORDER BY l.id DESC
             LIMIT {$limit} OFFSET {$offset}",
            $params
        );

        Response::json([
            'items' => $rows,
            'total' => $total,
            'page'  => $page,
            'limit' => $limit,
        ]);
    }

    public function retry(Request $req): void
    {
        self::requireAdminPermission($req, 'edit');
        $logId = (int) ($req->params['id'] ?? 0);
        if ($logId <= 0) {
            Response::error('Invalid log ID', 400);
        }
        $res = WhatsappAutomationService::retryLog($logId);
        if (!$res['success']) {
            Response::error($res['error'] ?? 'Retry failed', 400);
        }
        Response::json($res);
    }

    public function preview(Request $req): void
    {
        self::requireAdminPermission($req, 'view');
        $userId      = (int) ($req->body['userId'] ?? $req->query['userId'] ?? 0);
        $workspaceId = !empty($req->body['workspaceId'] ?? $req->query['workspaceId'] ?? null)
            ? (int) ($req->body['workspaceId'] ?? $req->query['workspaceId'])
            : null;

        if ($userId <= 0) {
            Response::error('userId is required', 400);
        }

        $ctx = WhatsappAutomationService::getWorkspaceContext($userId, $workspaceId);
        if (!$ctx) {
            Response::error('Customer not found', 404);
        }

        $params      = WhatsappAutomationService::buildTemplateParams($ctx);
        $rawPhone    = ($ctx['phone'] ?? '') ?: ($ctx['recoveryPhone'] ?? '');
        $destination = AiSensyService::normalizePhone($rawPhone);
        $baseUrl     = (defined('SITE_URL') && SITE_URL !== '') ? rtrim(SITE_URL, '/') : 'https://webmydrive.com';
        $reactivateLink = class_exists('PublicShortLinkService')
            ? PublicShortLinkService::buildShortUrl($userId, true, $baseUrl)
            : ($baseUrl . '/reactivate');

        Response::json([
            'userId'          => $userId,
            'workspaceId'     => $ctx['workspaceId'] ? (int) $ctx['workspaceId'] : null,
            'customerName'    => $ctx['name'] ?: 'Valued Customer',
            'email'           => $ctx['email'],
            'rawPhone'        => $rawPhone,
            'normalizedPhone' => $destination,
            'templateName'    => WhatsappAutomationService::DEFAULT_TEMPLATE_NAME,
            'params'          => $params,
            'renewLink'       => $params[6] ?? '',
            'reactivateLink'  => $reactivateLink,
            'previewText'     => WhatsappAutomationService::renderPreviewText($params),
        ]);
    }

    public function sendManual(Request $req): void
    {
        self::requireAdminPermission($req, 'edit');
        $userId        = (int) ($req->body['userId'] ?? 0);
        $workspaceId   = !empty($req->body['workspaceId']) ? (int) $req->body['workspaceId'] : null;
        $messageType   = strtoupper(trim((string) ($req->body['messageType'] ?? 'MANUAL')));
        $overridePhone = isset($req->body['phone']) ? trim((string) $req->body['phone']) : null;

        if (!in_array($messageType, ['MANUAL', 'TEST'], true)) {
            $messageType = 'MANUAL';
        }
        if ($userId <= 0) {
            Response::error('userId is required', 400);
        }

        $res = WhatsappAutomationService::sendManualReminder($userId, $workspaceId, $messageType, $overridePhone);
        if (!$res['success']) {
            Response::error($res['error'] ?? 'Failed to send WhatsApp message', 400);
        }

        $adminId = (int) ($req->user['userId'] ?? 0) ?: null;
        AuditService::log('WHATSAPP_MANUAL_SEND', $adminId, $_SERVER['REMOTE_ADDR'] ?? null, [
            'targetUserId' => $userId,
            'messageType'  => $messageType,
            'destination'  => $res['destination'] ?? null,
            'status'       => $res['status'] ?? null,
            'dryRun'       => $res['dryRun'] ?? true,
        ]);

        Response::json($res);
    }

    public function runNow(Request $req): void
    {
        self::requireAdminPermission($req, 'edit');
        $force = (bool) ($req->body['force'] ?? false);
        $res   = WhatsappAutomationService::runDailyScheduler($force);
        Response::json($res);
    }

    public function webhook(Request $req): void
    {
        $payload = is_array($req->body) ? $req->body : [];
        $res     = WhatsappAutomationService::handleWebhook($payload);
        Response::json(['success' => true, 'result' => $res]);
    }
}
