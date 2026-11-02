<?php
/**
 * DistributorApplicationController — Resell WebMyDrive flow.
 *
 * Public:
 *   GET  /api/distributor/check-eligibility?email=...
 *   POST /api/distributor/apply   (multipart: form fields + panFile, aadharFile)
 *
 * Admin-only:
 *   GET    /api/admin/distributor-applications
 *   GET    /api/admin/distributor-applications/:id
 *   PATCH  /api/admin/distributor-applications/:id          body: { status, reviewNotes }
 *   GET    /api/admin/distributor-applications/:id/files/:type   (pan|aadhar)
 */

declare(strict_types=1);

class DistributorApplicationController
{
    /** Minimum storage (GB) required to become a distributor. */
    private const MIN_STORAGE_GB = 50000; // 50 TB

    /** Where uploaded docs are stored. Outside web root. */
    private static function uploadBase(): string
    {
        $p = '/home1/wmdadmin/secure_uploads/distributor-applications';
        if (!is_dir($p)) @mkdir($p, 0755, true);
        return $p;
    }

    // ── Public ────────────────────────────────────────────────────────────────

    public function checkEligibility(Request $req): void
    {
        $email = strtolower(trim((string) ($req->query['email'] ?? '')));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::json(['eligible' => false, 'reason' => 'invalid_email']);
        }

        $user = Database::queryOne(
            'SELECT id FROM `User` WHERE email = :e1 OR displayEmail = :e2',
            [':e1' => $email, ':e2' => $email]
        );
        if (!$user) {
            Response::json(['eligible' => false, 'reason' => 'no_account']);
        }

        // Qualifying plan via Workspace
        $row = Database::queryOne(
            'SELECT p.name AS planName, p.storage AS storage
             FROM `Workspace` w
             JOIN "Plan" p ON p.id = w.planId
             WHERE w.userId = :uid AND (w.status IS NULL OR w.status <> :cancel)
             ORDER BY p.storage DESC
             LIMIT 1',
            [':uid' => $user['id'], ':cancel' => 'CANCELLED']
        );

        // Also check Subscription by plan_name (some flows write only here)
        if (!$row) {
            $sub = Database::queryOne(
                'SELECT s.plan_name AS planName, p.storage AS storage
                 FROM "Subscription" s
                 LEFT JOIN "Plan" p ON p.name = s.plan_name
                 WHERE s.user_id = :uid AND s.status = :active
                 ORDER BY p.storage DESC
                 LIMIT 1',
                [':uid' => $user['id'], ':active' => 'active']
            );
            if ($sub) $row = $sub;
        }

        if (!$row) {
            Response::json(['eligible' => false, 'reason' => 'no_plan', 'userId' => (int) $user['id']]);
        }

        $storage = (int) ($row['storage'] ?? 0);
        $eligible = $storage >= self::MIN_STORAGE_GB;
        Response::json([
            'eligible' => $eligible,
            'reason'   => $eligible ? 'ok' : 'plan_too_small',
            'userId'   => (int) $user['id'],
            'planName' => $row['planName'] ?? null,
            'storage'  => $storage,
        ]);
    }

    public function apply(Request $req): void
    {
        // multipart/form-data: body via $_POST, files via $_FILES
        $post = $_POST;
        $email = strtolower(trim((string) ($post['accountEmail'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('Invalid account email', 400);
        }

        // Re-check eligibility server-side
        $user = Database::queryOne(
            'SELECT id FROM `User` WHERE email = :e1 OR displayEmail = :e2',
            [':e1' => $email, ':e2' => $email]
        );
        if (!$user) Response::error('Account not found. Please subscribe to a qualifying plan first.', 400);

        $plan = Database::queryOne(
            'SELECT MAX(p.storage) AS storage
             FROM `Workspace` w JOIN "Plan" p ON p.id = w.planId
             WHERE w.userId = :uid AND (w.status IS NULL OR w.status <> :cancel)',
            [':uid' => $user['id'], ':cancel' => 'CANCELLED']
        );
        $maxStorage = (int) ($plan['storage'] ?? 0);
        if ($maxStorage < self::MIN_STORAGE_GB) {
            $sub = Database::queryOne(
                'SELECT MAX(p.storage) AS storage
                 FROM "Subscription" s LEFT JOIN "Plan" p ON p.name = s.plan_name
                 WHERE s.user_id = :uid AND s.status = :active',
                [':uid' => $user['id'], ':active' => 'active']
            );
            $maxStorage = max($maxStorage, (int) ($sub['storage'] ?? 0));
        }
        if ($maxStorage < self::MIN_STORAGE_GB) {
            Response::error('Your account does not have a qualifying plan (50 TB+).', 400);
        }

        // Validate bank details server-side
        $bankAccountHolder = trim((string) ($post['bankAccountHolder'] ?? ''));
        $bankName          = trim((string) ($post['bankName']          ?? ''));
        $bankAccountNumber = trim((string) ($post['bankAccountNumber'] ?? ''));
        $bankIfscCode      = strtoupper(trim((string) ($post['bankIfscCode'] ?? '')));
        $bankAccountType   = in_array($post['bankAccountType'] ?? '', ['SAVINGS', 'CURRENT'], true)
                             ? $post['bankAccountType'] : 'SAVINGS';
        $upiId             = trim((string) ($post['upiId'] ?? '')) ?: null;

        if (!$bankAccountHolder || !$bankName || !$bankAccountNumber) {
            Response::error('Bank account holder, bank name, and account number are required.', 400);
        }
        if (!preg_match('/^[A-Z]{4}0[A-Z0-9]{6}$/', $bankIfscCode)) {
            Response::error('Invalid IFSC code format.', 400);
        }

        // Entity type + GST
        $validEntityTypes = ['INDIVIDUAL','PROPRIETOR','PARTNERSHIP','LLP','PVT_LTD'];
        $entityType = strtoupper(trim((string)($post['entityType'] ?? '')));
        if (!in_array($entityType, $validEntityTypes, true)) $entityType = null;
        $gstin = strtoupper(trim((string)($post['gstin'] ?? ''))) ?: null;
        if ($gstin && !preg_match('/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/', $gstin)) {
            Response::error('Invalid GSTIN format.', 400);
        }

        // Insert row first so we have an id for the folder
        $id = Database::insert(
            'INSERT INTO "DistributorApplication"
                 (accountEmail, linkedUserId, firstName, lastName, whatsapp, recoveryEmail,
                  companyName, panNumber, aadharNumber, entityType, gstin,
                  addressLine1, addressLine2, area, city, state,
                  teamSize, accountantName, accountantPhone, accountantEmail,
                  bankAccountHolder, bankName, bankAccountNumber, bankIfscCode, bankAccountType, upiId,
                  status)
             VALUES
                 (:accountEmail, :linkedUserId, :firstName, :lastName, :whatsapp, :recoveryEmail,
                  :companyName, :panNumber, :aadharNumber, :entityType, :gstin,
                  :addressLine1, :addressLine2, :area, :city, :state,
                  :teamSize, :accountantName, :accountantPhone, :accountantEmail,
                  :bankAccountHolder, :bankName, :bankAccountNumber, :bankIfscCode, :bankAccountType, :upiId,
                  :status)',
            [
                ':accountEmail'       => $email,
                ':linkedUserId'       => (int) $user['id'],
                ':firstName'          => $post['firstName']      ?? null,
                ':lastName'           => $post['lastName']       ?? null,
                ':whatsapp'           => $post['whatsapp']       ?? null,
                ':recoveryEmail'      => $post['recoveryEmail']  ?? null,
                ':companyName'        => $post['companyName']    ?? null,
                ':panNumber'          => strtoupper(trim((string)($post['panNumber']    ?? ''))) ?: null,
                ':aadharNumber'       => preg_replace('/\s+/', '', (string)($post['aadharNumber'] ?? '')) ?: null,
                ':entityType'         => $entityType,
                ':gstin'              => $gstin,
                ':addressLine1'       => $post['addressLine1']   ?? null,
                ':addressLine2'       => $post['addressLine2']   ?? null,
                ':area'               => $post['area']           ?? null,
                ':city'               => $post['city']           ?? null,
                ':state'              => $post['state']          ?? null,
                ':teamSize'           => $post['teamSize']       ?? null,
                ':accountantName'     => $post['accountantName'] ?? null,
                ':accountantPhone'    => $post['accountantPhone']?? null,
                ':accountantEmail'    => $post['accountantEmail']?? null,
                ':bankAccountHolder'  => $bankAccountHolder,
                ':bankName'           => $bankName,
                ':bankAccountNumber'  => $bankAccountNumber,
                ':bankIfscCode'       => $bankIfscCode,
                ':bankAccountType'    => $bankAccountType,
                ':upiId'              => $upiId,
                ':status'             => 'PENDING',
            ]
        );

        // Save uploaded files
        $dir = self::uploadBase() . "/$id";
        if (!is_dir($dir)) @mkdir($dir, 0755, true);
        $panPath    = self::saveUpload($_FILES['panFile']    ?? null, $dir, "pan");
        $aadharPath = self::saveUpload($_FILES['aadharFile'] ?? null, $dir, "aadhar");
        $gstPath    = self::saveUpload($_FILES['gstFile']    ?? null, $dir, "gst");

        Database::execute(
            'UPDATE "DistributorApplication" SET panFilePath = :p, aadharFilePath = :a, gstFilePath = :g WHERE id = :id',
            [':p' => $panPath, ':a' => $aadharPath, ':g' => $gstPath, ':id' => $id]
        );

        Logger::info("[DistributorApp] submitted id=$id email=$email");
        Response::json(['success' => true, 'id' => $id]);
    }

    /** @param array|null $file one entry from $_FILES */
    private static function saveUpload(?array $file, string $dir, string $prefix): ?string
    {
        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) return null;
        if (($file['size'] ?? 0) > 5 * 1024 * 1024) return null; // 5 MB cap
        $allowed = ['application/pdf', 'image/jpeg', 'image/png'];
        $mime = mime_content_type($file['tmp_name']) ?: '';
        if (!in_array($mime, $allowed, true)) return null;
        $ext = match ($mime) {
            'application/pdf' => 'pdf',
            'image/jpeg'      => 'jpg',
            'image/png'       => 'png',
            default           => 'bin',
        };
        $dest = "$dir/{$prefix}.{$ext}";
        if (!@move_uploaded_file($file['tmp_name'], $dest)) return null;
        @chmod($dest, 0644);
        return $dest;
    }

    // ── Admin ─────────────────────────────────────────────────────────────────

    public function adminList(Request $req): void
    {
        $status = (string) ($req->query['status'] ?? '');
        $where = '';
        $params = [];
        if ($status !== '') { $where = 'WHERE status = :s'; $params[':s'] = $status; }
        $rows = Database::query(
            "SELECT id, accountEmail, firstName, lastName, companyName, city, state, status, createdAt
             FROM \"DistributorApplication\" $where
             ORDER BY createdAt DESC",
            $params
        );
        Response::json(['applications' => $rows]);
    }

    public function adminDetail(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $row = Database::queryOne('SELECT * FROM "DistributorApplication" WHERE id = :id', [':id' => $id]);
        if (!$row) Response::error('Not found', 404);
        $row['hasPanFile'] = !empty($row['panFilePath']) && file_exists($row['panFilePath']);
        $row['hasAadharFile'] = !empty($row['aadharFilePath']) && file_exists($row['aadharFilePath']);
        $row['hasGstFile'] = !empty($row['gstFilePath']) && file_exists($row['gstFilePath']);
        // Never leak server paths to client
        unset($row['panFilePath'], $row['aadharFilePath'], $row['gstFilePath']);
        Response::json(['application' => $row]);
    }

    /** Add any Distributor columns the approval flow needs (older databases may lack them). */
    private static function ensureDistributorColumns(): void
    {
        $want = [
            'tier'              => "VARCHAR(50) NOT NULL DEFAULT 'Silver'",
            'commissionPct'     => 'DECIMAL(5,2) NOT NULL DEFAULT 10',
            'linkedUserId'      => 'INT NULL',
            'entityType'        => 'VARCHAR(50) NULL',
            'panNumber'         => 'VARCHAR(20) NULL',
            'gstin'             => 'VARCHAR(20) NULL',
            'bankAccountHolder' => 'VARCHAR(255) NULL',
            'bankName'          => 'VARCHAR(255) NULL',
            'bankAccountNumber' => 'VARCHAR(50) NULL',
            'bankIfscCode'      => 'VARCHAR(20) NULL',
            'bankAccountType'   => "VARCHAR(20) NULL DEFAULT 'SAVINGS'",
            'upiId'             => 'VARCHAR(100) NULL',
        ];
        $have = array_map('strtolower', array_column(Database::query('SHOW COLUMNS FROM `Distributor`'), 'Field'));
        foreach ($want as $col => $ddl) {
            if (!in_array(strtolower($col), $have, true)) {
                Database::execute("ALTER TABLE `Distributor` ADD COLUMN `$col` $ddl");
            }
        }
    }

    /**
     * Make sure an approved application has a Distributor account.
     * @return array{id:int,created:bool}
     * @throws RuntimeException when the account cannot be created
     */
    public static function ensureDistributorForApplication(array $app): array
    {
        $linkedUserId = (int) ($app['linkedUserId'] ?? 0);
        $accountEmail = strtolower(trim((string) ($app['accountEmail'] ?? '')));

        self::ensureDistributorColumns();

        // 1) Find the user account first: by canonical account email, then fall back to linkedUserId
        $user = null;
        if ($accountEmail !== '') {
            $user = Database::queryOne(
                'SELECT * FROM `User` WHERE LOWER(email) = LOWER(:e1) OR LOWER(displayEmail) = LOWER(:e2) LIMIT 1',
                [':e1' => $accountEmail, ':e2' => $accountEmail]
            );
        }
        if (!$user && $linkedUserId > 0) {
            $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $linkedUserId]);
        }
        if (!$user) {
            throw new RuntimeException("No user account exists for $accountEmail (stored link #$linkedUserId is stale).");
        }
        $linkedUserId = (int) $user['id'];
        if ((int) ($app['linkedUserId'] ?? 0) !== $linkedUserId && !empty($app['id'])) {
            Database::execute('UPDATE "DistributorApplication" SET linkedUserId = :u WHERE id = :id', [':u' => $linkedUserId, ':id' => $app['id']]);
        }

        // 2) A Distributor for this applicant may already exist (by email or by linked user).
        $existing = Database::queryOne(
            'SELECT id FROM "Distributor" WHERE (LOWER(email) = :e1 OR LOWER(displayEmail) = :e2) OR (:uid1 > 0 AND linkedUserId = :uid2) LIMIT 1',
            [':e1' => $accountEmail, ':e2' => $accountEmail, ':uid1' => $linkedUserId, ':uid2' => $linkedUserId]
        );
        if ($existing) {
            Database::execute('UPDATE "Distributor" SET status = \'ACTIVE\' WHERE id = :id', [':id' => $existing['id']]);
            return ['id' => (int) $existing['id'], 'created' => false];
        }

        $name = trim(($app['firstName'] ?? '') . ' ' . ($app['lastName'] ?? '')) ?: ($user['name'] ?? $accountEmail);
        $rawLetters = strtoupper(preg_replace('/[^A-Z]/', '', strtoupper($name)));
        if (strlen($rawLetters) >= 4) {
            $prefix = substr($rawLetters, 0, 4);
            $suffixLen = 2;
        } else {
            $prefix = str_pad($rawLetters, 3, 'D');
            $suffixLen = 3;
        }
        $refCode = $prefix . str_pad('1', $suffixLen, '0', STR_PAD_LEFT);
        for ($attempt = 1; $attempt <= 10; $attempt++) {
            $conflict = Database::queryOne('SELECT id FROM "Distributor" WHERE referralCode = :code', [':code' => $refCode]);
            if (!$conflict) break;
            $refCode = $prefix . mt_rand((int) pow(10, $suffixLen - 1), (int) (pow(10, $suffixLen) - 1));
        }
        $now = date('Y-m-d H:i:s');

        $newDistId = Database::insert(
            'INSERT INTO "Distributor"
                 (name, email, displayEmail, passwordHash, referralCode, tier, commissionPct, walletBalance, status,
                  passwordResetRequired, linkedUserId,
                  entityType, panNumber, gstin,
                  bankAccountHolder, bankName, bankAccountNumber, bankIfscCode, bankAccountType, upiId,
                  createdAt, updatedAt)
             VALUES
                 (:name, :email, :display, :hash, :ref, \'Silver\', 10, 0, \'ACTIVE\', 0, :uid,
                  :entityType, :panNumber, :gstin,
                  :bankAccountHolder, :bankName, :bankAccountNumber, :bankIfscCode, :bankAccountType, :upiId,
                  :now1, :now2)',
            [
                ':name'               => $name,
                ':email'              => $accountEmail,
                ':display'            => $accountEmail,
                ':hash'               => $user['passwordHash'],
                ':ref'                => $refCode,
                ':uid'                => $linkedUserId,
                ':entityType'         => $app['entityType']        ?? null,
                ':panNumber'          => $app['panNumber']         ?? null,
                ':gstin'              => $app['gstin']             ?? null,
                ':bankAccountHolder'  => $app['bankAccountHolder'] ?? null,
                ':bankName'           => $app['bankName']          ?? null,
                ':bankAccountNumber'  => $app['bankAccountNumber'] ?? null,
                ':bankIfscCode'       => $app['bankIfscCode']      ?? null,
                ':bankAccountType'    => $app['bankAccountType']   ?? 'SAVINGS',
                ':upiId'              => $app['upiId']             ?? null,
                ':now1'               => $now,
                ':now2'               => $now,
            ]
        );
        if (!$newDistId) {
            throw new RuntimeException('Distributor account could not be created.');
        }
        try { ReferralLinkService::getActiveLink((int) $newDistId, 'DISTRIBUTOR'); } catch (Throwable $e) {
            Logger::warn('[DistributorApp] referral link creation failed for distributor ' . $newDistId . ': ' . $e->getMessage());
        }
        return ['id' => (int) $newDistId, 'created' => true];
    }

    public function adminUpdate(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $row = Database::queryOne('SELECT * FROM "DistributorApplication" WHERE id = :id', [':id' => $id]);
        if (!$row) Response::error('Not found', 404);

        $status = strtoupper((string) ($req->body['status'] ?? $row['status']));
        $notes  = $req->body['reviewNotes'] ?? $row['reviewNotes'];
        if (!in_array($status, ['PENDING', 'APPROVED', 'REJECTED'], true)) {
            Response::error('Invalid status', 400);
        }

        // Approving must produce a Distributor account first; only then flip the status,
        // so an application can never show APPROVED without a matching Distributor.
        $distributor = null;
        if ($status === 'APPROVED') {
            try {
                $distributor = self::ensureDistributorForApplication($row);
            } catch (Throwable $e) {
                Logger::error("[DistributorApp] approve id=$id FAILED: " . $e->getMessage());
                Response::error('Could not approve: ' . $e->getMessage(), 422);
            }
        }

        Database::execute(
            'UPDATE "DistributorApplication" SET status = :s, reviewNotes = :n WHERE id = :id',
            [':s' => $status, ':n' => $notes, ':id' => $id]
        );

        Logger::info("[DistributorApp] id=$id status -> $status by user=" . ($req->user['userId'] ?? '?')
            . ($distributor ? " distributorId={$distributor['id']} created=" . ($distributor['created'] ? 'yes' : 'no') : ''));
        Response::json([
            'success'       => true,
            'status'        => $status,
            'distributorId' => $distributor['id'] ?? null,
            'created'       => $distributor['created'] ?? false,
        ]);
    }

    /**
     * Create/link Distributor accounts for every APPROVED application that doesn't have one yet.
     */
    public static function syncApprovedInternal(): array
    {
        $apps = Database::query('SELECT * FROM "DistributorApplication" WHERE status = \'APPROVED\' ORDER BY id');
        $created = [];
        $linked = [];
        $failed = [];
        foreach ($apps as $app) {
            try {
                $r = self::ensureDistributorForApplication($app);
                if ($r['created']) $created[] = (int) $app['id'];
                else $linked[] = (int) $app['id'];
            } catch (Throwable $e) {
                Logger::error('[DistributorApp] sync id=' . $app['id'] . ' FAILED: ' . $e->getMessage());
                $failed[] = ['id' => (int) $app['id'], 'email' => $app['accountEmail'], 'error' => $e->getMessage()];
            }
        }
        return ['created' => $created, 'linked' => $linked, 'failed' => $failed];
    }

    /**
     * Create/link Distributor accounts for every APPROVED application that doesn't have one yet.
     * POST /api/admin/distributor-applications/sync-approved
     */
    public function adminSyncApproved(Request $req): void
    {
        $res = self::syncApprovedInternal();
        Logger::info('[DistributorApp] sync approved: created=' . count($res['created']) . ' linked=' . count($res['linked']) . ' failed=' . count($res['failed']));
        Response::json(array_merge(['success' => true], $res));
    }

    public function adminDownload(Request $req): void
    {
        $id   = (int) ($req->params['id'] ?? 0);
        $type = (string) ($req->params['type'] ?? '');
        if (!in_array($type, ['pan', 'aadhar', 'gst'], true)) Response::error('Invalid file type', 400);
        $row = Database::queryOne('SELECT panFilePath, aadharFilePath, gstFilePath FROM "DistributorApplication" WHERE id = :id', [':id' => $id]);
        if (!$row) Response::error('Not found', 404);
        $path = $type === 'pan' ? $row['panFilePath'] : ($type === 'aadhar' ? $row['aadharFilePath'] : $row['gstFilePath']);
        if (!$path || !file_exists($path)) Response::error('File not found', 404);

        $mime = mime_content_type($path) ?: 'application/octet-stream';
        header_remove('Content-Type');
        header('Content-Type: ' . $mime);
        header('Content-Disposition: inline; filename="' . basename($path) . '"');
        header('Content-Length: ' . filesize($path));
        readfile($path);
        exit;
    }
}
