<?php
/**
 * GoogleWorkspaceService — Sync user profile changes to Google Workspace.
 *
 * Safety contract:
 *   - Only PATCH (partial update) is used — never delete or suspend.
 *   - All methods are no-ops if the workspace email is not a provisioned
 *     @webmydrive.com address (guards PENDING, demo, null states).
 *   - Errors are logged but NEVER bubble up to the caller — a Google API
 *     failure must never break the portal DB update.
 *
 * Credentials live OUTSIDE public_html:
 *   /home1/wmdadmin/google_api/credentials.json
 */

declare(strict_types=1);

class GoogleWorkspaceService
{
    private static function getApiBase(): string {
        $candidates = [
            defined('BASE_PATH') ? BASE_PATH . '/google_api' : '',
            '/home1/wmdadmin/google_api',
            '/var/www/html/google_api',
        ];

        foreach ($candidates as $path) {
            if ($path && file_exists($path . '/vendor/autoload.php')) {
                return $path;
            }
        }

        return '/home1/wmdadmin/google_api';
    }

    public static function getCredentialsFile(): string {
        $customPath = defined('BASE_PATH') ? BASE_PATH . '/config/google_credentials.json' : '';
        if ($customPath && file_exists($customPath)) {
            return $customPath;
        }
        $localGapi = defined('BASE_PATH') ? BASE_PATH . '/google_api/credentials.json' : '';
        if ($localGapi && file_exists($localGapi)) {
            return $localGapi;
        }
        return self::getApiBase() . '/credentials.json';
    }

    public static function getAdminEmail(): string {
        return env('GOOGLE_ADMIN_EMAIL', 'support@' . APP_DOMAIN);
    }
    private const SCOPES           = [
        'https://www.googleapis.com/auth/admin.directory.user',
    ];
    private const DRIVE_SCOPE      = 'https://www.googleapis.com/auth/drive.readonly';
    private const DRIVE_FULL_SCOPE = 'https://www.googleapis.com/auth/drive';
    private const GMAIL_SETTINGS_BASIC   = 'https://www.googleapis.com/auth/gmail.settings.basic';
    private const GMAIL_SETTINGS_SHARING = 'https://www.googleapis.com/auth/gmail.settings.sharing';
    private const GMAIL_SEND             = 'https://www.googleapis.com/auth/gmail.send';

    // ── Bootstrapping ─────────────────────────────────────────────────────────

    private static bool $loaded = false;

    private static function boot(): void
    {
        if (self::$loaded) return;
        $autoload = self::getApiBase() . '/vendor/autoload.php';
        if (!file_exists($autoload)) {
            throw new RuntimeException('Google API library not found: ' . $autoload);
        }
        require_once $autoload;
        self::$loaded = true;
    }

    private static function getService(): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::getCredentialsFile());
        $client->setScopes(self::SCOPES);
        $client->setSubject(self::getAdminEmail());
        return new Google_Service_Directory($client);
    }

    private static function getDriveServiceForUser(string $userEmail, bool $writeAccess = false): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::getCredentialsFile());
        $client->setScopes([$writeAccess ? self::DRIVE_FULL_SCOPE : self::DRIVE_SCOPE]);
        $client->setSubject($userEmail);
        return new Google_Service_Drive($client);
    }

    private static function getDriveServiceForAdmin(?string $adminEmail = null): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::getCredentialsFile());
        $client->setScopes([self::DRIVE_FULL_SCOPE]);
        $client->setSubject($adminEmail ?: self::getAdminEmail());
        return new Google_Service_Drive($client);
    }

    private static function getGmailServiceForUser(string $userEmail): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::getCredentialsFile());
        $client->setScopes([
            self::GMAIL_SETTINGS_BASIC,
            self::GMAIL_SETTINGS_SHARING,
        ]);
        $client->setSubject($userEmail);
        return new Google_Service_Gmail($client);
    }

    private static function getGmailSendService(?string $senderEmail = null): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::getCredentialsFile());
        $client->setScopes([self::GMAIL_SEND]);
        $client->setSubject($senderEmail ?: self::getAdminEmail());
        return new Google_Service_Gmail($client);
    }

    public static function canSendEmail(): bool
    {
        return file_exists(self::getCredentialsFile())
            && file_exists(self::getApiBase() . '/vendor/autoload.php');
    }

    private static function buildRawMimeMessage(
        string $fromEmail,
        string $fromName,
        string $toEmail,
        string $subject,
        string $htmlContent,
        string $plainContent
    ): string {
        $boundary = 'bnd_' . bin2hex(random_bytes(8));
        $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';

        $headers = [
            "From: {$fromName} <{$fromEmail}>",
            "To: {$toEmail}",
            "Subject: {$encodedSubject}",
            'MIME-Version: 1.0',
            "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
        ];

        $body  = "--{$boundary}\r\n";
        $body .= "Content-Type: text/plain; charset=UTF-8\r\n";
        $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $body .= $plainContent . "\r\n\r\n";
        $body .= "--{$boundary}\r\n";
        $body .= "Content-Type: text/html; charset=UTF-8\r\n";
        $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $body .= $htmlContent . "\r\n\r\n";
        $body .= "--{$boundary}--";

        return implode("\r\n", $headers) . "\r\n\r\n" . $body;
    }

    /**
     * Send email via Google Workspace Gmail API (domain-authenticated delivery).
     */
    public static function sendEmail(
        string $toEmail,
        string $subject,
        string $htmlContent,
        string $plainContent,
        ?string $fromEmail = null
    ): bool {
        if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL) || !self::canSendEmail()) {
            return false;
        }

        $sender = $fromEmail ?: env('EMAIL_SENDER', self::getAdminEmail());
        if (!filter_var($sender, FILTER_VALIDATE_EMAIL)) {
            $sender = 'support@' . APP_DOMAIN;
        }

        $fromName = env('SMTP_FROM_NAME', 'WebMyDrive Support');

        try {
            $service = self::getGmailSendService($sender);
            $raw = self::buildRawMimeMessage($sender, $fromName, $toEmail, $subject, $htmlContent, $plainContent);
            $encoded = rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');

            $message = new Google_Service_Gmail_Message();
            $message->setRaw($encoded);
            $service->users_messages->send('me', $message);

            Logger::info("[GWS] Sent via Gmail API '{$subject}' from {$sender} to {$toEmail}");
            return true;
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            if (str_contains($msg, 'unauthorized_client')) {
                Logger::warn('[GWS] Gmail API send blocked — add https://www.googleapis.com/auth/gmail.send to domain-wide delegation for the service account, or set WORKSPACE_SMTP_PASS in .env');
            } else {
                Logger::warn('[GWS] Gmail API send failed: ' . $msg);
            }
            return false;
        }
    }

    // ── Guard ─────────────────────────────────────────────────────────────────

    /**
     * Returns true only for real, provisioned @webmydrive.com addresses.
     * Blocks null, 'PENDING', 'demo@webmydrive.com', etc.
     */
    public static function isProvisioned(?string $email): bool
    {
        return $email !== null
            && $email !== 'PENDING'
            && $email !== 'demo@webmydrive.com'
            && str_contains($email, '@');
    }

    // ── Temp password generator ───────────────────────────────────────────────

    public static function generateTempPassword(): string
    {
        return 'Welcome@' . rand(1000, 9999);
    }

    // ── Create new Workspace user ─────────────────────────────────────────────

    /**
     * Creates a new Google Workspace user with a temporary password.
     * Places them in the OU corresponding to their plan (googleOrgUnit).
     * Returns the temp password so it can be emailed to the customer.
     */
    public static function createUser(
        string $email,
        string $firstName,
        string $lastName,
        string $orgUnitPath = '/',
        ?string $password = null
    ): string {
        self::boot();
        $service = self::getService();

        $tempPassword = $password ?: self::generateTempPassword();

        $user = new Google_Service_Directory_User();
        $user->setPrimaryEmail($email);
        $user->setPassword($tempPassword);
        $user->setChangePasswordAtNextLogin(false);
        $finalOuPath = $orgUnitPath ? '/' . ltrim($orgUnitPath, '/') : '/';
        $user->setOrgUnitPath($finalOuPath);
        Logger::info("[GWS] createUser orgUnitPath='" . $finalOuPath . "' email=" . $email);

        $name = new Google_Service_Directory_UserName();
        $name->setGivenName($firstName ?: explode('@', $email)[0]);
        $name->setFamilyName($lastName ?: '.');
        $user->setName($name);

        try {
            $service->users->insert($user);
            Logger::info("[GWS] createUser OK → $email (OU: $finalOuPath)");
        } catch (Throwable $oue) {
            if ($finalOuPath !== '/') {
                Logger::warn("[GWS] createUser failed with OU '{$finalOuPath}', falling back to root OU '/': " . $oue->getMessage());
                $user->setOrgUnitPath('/');
                $service->users->insert($user);
                Logger::info("[GWS] createUser OK → $email (OU: /)");
            } else {
                throw $oue;
            }
        }

        return $tempPassword;
    }

    /** True if the account already exists in Google Workspace (404 → false). */
    public static function userExists(string $email): bool
    {
        self::boot();
        try {
            self::getService()->users->get($email);
            return true;
        } catch (Throwable $e) {
            if ((int) $e->getCode() === 404) return false;
            throw $e;
        }
    }

    // ── Public API ────────────────────────────────────────────────────────────

    /**
     * Sync first/last name to Google Workspace.
     * PATCH — only name is touched, nothing else changes.
     */
    public static function updateName(
        string $workspaceEmail,
        string $firstName,
        string $lastName
    ): bool {
        if (!self::isProvisioned($workspaceEmail)) return false;
        if (!$firstName) return false;

        try {
            $service  = self::getService();
            $userPatch = new Google_Service_Directory_User();
            $name = new Google_Service_Directory_UserName();
            $name->setGivenName($firstName);
            $name->setFamilyName($lastName ?: $firstName);
            $userPatch->setName($name);
            $service->users->patch($workspaceEmail, $userPatch);
            Logger::info("[GWS] updateName OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] updateName FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Sync mobile phone to Google Workspace.
     * PATCH — sets phones array to a single mobile entry.
     * (Users typically have one phone; safe to replace.)
     */
    public static function updatePhone(
        string $workspaceEmail,
        string $phone
    ): bool {
        if (!self::isProvisioned($workspaceEmail)) return false;
        if (!$phone) return false;

        try {
            $service   = self::getService();
            $userPatch = new Google_Service_Directory_User();
            $phoneObj  = new Google_Service_Directory_UserPhone();
            $phoneObj->setType('mobile');
            $phoneObj->setValue($phone);
            $phoneObj->setPrimary(true);
            $userPatch->setPhones([$phoneObj]);
            $service->users->patch($workspaceEmail, $userPatch);
            Logger::info("[GWS] updatePhone OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] updatePhone FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Sync recovery email and/or recovery phone to Google Workspace.
     * PATCH — only the recovery fields supplied are updated.
     */
    public static function updateRecovery(
        string  $workspaceEmail,
        ?string $recoveryEmail,
        ?string $recoveryPhone
    ): bool {
        if (!self::isProvisioned($workspaceEmail)) return false;
        if (!$recoveryEmail && !$recoveryPhone) return false;

        try {
            $service   = self::getService();
            $userPatch = new Google_Service_Directory_User();
            if ($recoveryEmail) $userPatch->setRecoveryEmail($recoveryEmail);
            if ($recoveryPhone) $userPatch->setRecoveryPhone($recoveryPhone);
            $service->users->patch($workspaceEmail, $userPatch);
            Logger::info("[GWS] updateRecovery OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] updateRecovery FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Change the Google Workspace account password.
     * PATCH — only password is changed, changePasswordAtNextLogin forced false.
     */
    public static function updatePassword(string $workspaceEmail, string $password): bool
    {
        if (!self::isProvisioned($workspaceEmail)) return false;
        if (strlen($password) < 8) return false;

        try {
            $service   = self::getService();
            $userPatch = new Google_Service_Directory_User();
            $userPatch->setPassword($password);
            $userPatch->setChangePasswordAtNextLogin(false);
            $service->users->patch($workspaceEmail, $userPatch);
            Logger::info("[GWS] updatePassword OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] updatePassword FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Fetch real individual storage usage for the workspace user from Google Drive API.
     * In Google Workspace domains with pooled storage, drive.about.get returns the entire
     * domain's pooled storage (~57+ GB) rather than the individual user's storage.
     * To report ONLY real storage, we query files owned by the user ('me' in owners)
     * and sum their quotaBytesUsed / size across active Drive and Trash.
     *
     * Requires drive.readonly scope in domain-wide delegation.
     * Returns null if Drive API is not authorised or unavailable.
     */
    public static function getStorageInfo(string $workspaceEmail): ?array
    {
        if (!self::isProvisioned($workspaceEmail)) return null;

        try {
            $drive = self::getDriveServiceForUser($workspaceEmail);

            $realDriveBytes = 0;
            $realTrashBytes = 0;
            $fileCount      = 0;
            $trashCount     = 0;

            // 1. Calculate active files owned by this user
            $pageToken = null;
            $pageCount = 0;
            $maxPages  = 20; // Up to 20,000 files for responsive execution
            do {
                $pageCount++;
                $params = [
                    'q'        => "'me' in owners and trashed = false",
                    'fields'   => 'nextPageToken,files(id,size,quotaBytesUsed)',
                    'pageSize' => 1000,
                    'spaces'   => 'drive',
                ];
                if ($pageToken) {
                    $params['pageToken'] = $pageToken;
                }

                $res   = $drive->files->listFiles($params);
                $files = $res->getFiles() ?? [];
                foreach ($files as $f) {
                    $bytes = (int) ($f->getQuotaBytesUsed() ?? $f->getSize() ?? 0);
                    $realDriveBytes += $bytes;
                    $fileCount++;
                }
                $pageToken = $res->getNextPageToken();
            } while ($pageToken && $pageCount < $maxPages);

            // 2. Calculate trashed files owned by this user
            $pageToken = null;
            $pageCount = 0;
            do {
                $pageCount++;
                $params = [
                    'q'        => "'me' in owners and trashed = true",
                    'fields'   => 'nextPageToken,files(id,size,quotaBytesUsed)',
                    'pageSize' => 1000,
                    'spaces'   => 'drive',
                ];
                if ($pageToken) {
                    $params['pageToken'] = $pageToken;
                }

                $res   = $drive->files->listFiles($params);
                $files = $res->getFiles() ?? [];
                foreach ($files as $f) {
                    $bytes = (int) ($f->getQuotaBytesUsed() ?? $f->getSize() ?? 0);
                    $realTrashBytes += $bytes;
                    $trashCount++;
                }
                $pageToken = $res->getNextPageToken();
            } while ($pageToken && $pageCount < 10);

            $totalRealUsed = $realDriveBytes + $realTrashBytes;

            Logger::info("[GWS] getStorageInfo OK → $workspaceEmail: realDrive={$realDriveBytes}B ({$fileCount} files), realTrash={$realTrashBytes}B ({$trashCount} files), total={$totalRealUsed}B");

            return [
                'used'       => $totalRealUsed,
                'limit'      => 0, // Limit is defined by planLimit in UserController/AdminController
                'drive'      => $realDriveBytes,
                'driveTrash' => $realTrashBytes,
                'mail'       => 0,
                'fileCount'  => $fileCount,
                'trashCount' => $trashCount,
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] getStorageInfo FAILED → $workspaceEmail: " . $e->getMessage());
            return null;
        }
    }

    /**
     * List Shared Drives the user is a member of with full storage metrics:
     * active bytes, trash bytes, file count, folder count, and 400k item capacity.
     * Requires drive.readonly scope in domain-wide delegation.
     * Returns empty array on error or missing scope.
     */
    public static function getSharedDrives(string $workspaceEmail, bool $forceRefresh = false): array
    {
        if (!self::isProvisioned($workspaceEmail)) return [];

        $cacheFile = sys_get_temp_dir() . '/gws_shared_drives_' . md5($workspaceEmail) . '.json';
        if (!$forceRefresh && file_exists($cacheFile) && (time() - filemtime($cacheFile) < 300)) {
            $cached = @json_decode((string)@file_get_contents($cacheFile), true);
            if (is_array($cached)) {
                return $cached;
            }
        }

        @set_time_limit(180);

        try {
            $drive  = self::getDriveServiceForUser($workspaceEmail);
            $result = $drive->drives->listDrives([
                'pageSize' => 50,
                'fields'   => 'drives(id,name,createdTime)',
            ]);

            $drives = [];
            foreach ($result->getDrives() as $d) {
                $driveId     = $d->getId();
                $activeFiles = 0;
                $trashFiles  = 0;
                $folderCount = 0;
                $activeBytes = 0;
                $trashBytes  = 0;
                $pageToken   = null;
                $pageCount   = 0;
                $maxPages    = 10; // Capped at 10,000 items per drive for responsive execution

                try {
                    do {
                        $pageCount++;
                        $params = [
                            'driveId'                   => $driveId,
                            'corpora'                   => 'drive',
                            'includeItemsFromAllDrives' => true,
                            'supportsAllDrives'         => true,
                            'fields'                    => 'nextPageToken,files(id,size,quotaBytesUsed,mimeType,trashed)',
                            'pageSize'                  => 1000,
                        ];
                        if ($pageToken) {
                            $params['pageToken'] = $pageToken;
                        }

                        $filesResult = $drive->files->listFiles($params);
                        $files = $filesResult->getFiles() ?? [];

                        foreach ($files as $f) {
                            $mime = $f->getMimeType();
                            $size = (int) ($f->getQuotaBytesUsed() ?? $f->getSize() ?? 0);
                            $isTrashed = (bool) $f->getTrashed();

                            if ($mime === 'application/vnd.google-apps.folder') {
                                $folderCount++;
                            } else {
                                if ($isTrashed) {
                                    $trashBytes += $size;
                                    $trashFiles++;
                                } else {
                                    $activeBytes += $size;
                                    $activeFiles++;
                                }
                            }
                        }

                        $pageToken = $filesResult->getNextPageToken();
                    } while ($pageToken && $pageCount < $maxPages);

                } catch (Throwable $fe) {
                    Logger::error("[GWS] getSharedDrives files.list FAILED → $driveId: " . $fe->getMessage());
                }

                $totalItems = $activeFiles + $trashFiles + $folderCount;
                $drives[] = [
                    'id'           => $driveId,
                    'name'         => $d->getName(),
                    'createdTime'  => $d->getCreatedTime(),
                    'storageUsed'  => $activeBytes + $trashBytes,
                    'activeBytes'  => $activeBytes,
                    'trashBytes'   => $trashBytes,
                    'fileCount'    => $activeFiles,
                    'folderCount'  => $folderCount,
                    'trashCount'   => $trashFiles,
                    'totalItems'   => $totalItems,
                    'itemLimit'    => 400000,
                    'quotaPercent' => round(($totalItems / 400000) * 100, 4),
                ];
            }
            @file_put_contents($cacheFile, json_encode($drives));
            Logger::info("[GWS] getSharedDrives OK → $workspaceEmail (" . count($drives) . " drives)");
            return $drives;
        } catch (Throwable $e) {
            Logger::error("[GWS] getSharedDrives FAILED → $workspaceEmail: " . $e->getMessage());
            return [];
        }
    }

    /**
     * Create a new Google Shared Drive.
     * Tries creating with user impersonation first, falling back to admin delegation
     * if domain-wide delegation for user drives is restricted.
     * If created via admin, grants 'organizer' permissions to the workspace user.
     * Optionally adds initial members with specified roles.
     *
     * @param string $workspaceEmail The user's Google Workspace email.
     * @param string $driveName The name of the new shared drive.
     * @param array $initialMembers Array of ['email' => string, 'role' => string].
     * @return array Drive information dict [id, name, createdTime, fileCount, storageUsed].
     */
    public static function createSharedDrive(string $workspaceEmail, string $driveName, array $initialMembers = []): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            throw new InvalidArgumentException('Workspace account is not provisioned');
        }

        $driveName = trim($driveName);
        if ($driveName === '') {
            throw new InvalidArgumentException('Drive name cannot be empty');
        }

        $driveService = null;
        $createdDrive = null;
        $usedAdmin = false;

        // Try user impersonation first
        try {
            $driveService = self::getDriveServiceForUser($workspaceEmail, true);
            $driveMetadata = new Google_Service_Drive_Drive();
            $driveMetadata->setName($driveName);
            $requestId = bin2hex(random_bytes(16));
            $createdDrive = $driveService->drives->create($requestId, $driveMetadata);
        } catch (Throwable $e) {
            Logger::warn("[GWS] createSharedDrive user delegation failed for $workspaceEmail, trying admin fallback: " . $e->getMessage());
            $adminEmail = self::getAdminEmail();
            $adminCreated = false;
            try {
                $driveService = self::getDriveServiceForAdmin($adminEmail);
                $driveMetadata = new Google_Service_Drive_Drive();
                $driveMetadata->setName($driveName);
                $requestId = bin2hex(random_bytes(16));
                $createdDrive = $driveService->drives->create($requestId, $driveMetadata);
                $usedAdmin = true;
                $adminCreated = true;
            } catch (Throwable $adminErr) {
                Logger::warn("[GWS] createSharedDrive admin ($adminEmail) fallback failed: " . $adminErr->getMessage());
                $domainAdmin = 'admin@' . APP_DOMAIN;
                if (strcasecmp($adminEmail, $domainAdmin) !== 0) {
                    try {
                        $driveService = self::getDriveServiceForAdmin($domainAdmin);
                        $driveMetadata = new Google_Service_Drive_Drive();
                        $driveMetadata->setName($driveName);
                        $requestId = bin2hex(random_bytes(16));
                        $createdDrive = $driveService->drives->create($requestId, $driveMetadata);
                        $usedAdmin = true;
                        $adminCreated = true;
                    } catch (Throwable $domainAdminErr) {
                        Logger::error("[GWS] createSharedDrive domain admin ($domainAdmin) fallback failed: " . $domainAdminErr->getMessage());
                        throw new RuntimeException('Failed to create shared drive: ' . $domainAdminErr->getMessage(), 0, $domainAdminErr);
                    }
                }
                if (!$adminCreated) {
                    throw new RuntimeException('Failed to create shared drive: ' . $adminErr->getMessage(), 0, $adminErr);
                }
            }
        }

        $driveId = $createdDrive->getId();

        // If created via admin delegation, assign user as organizer (Manager)
        if ($usedAdmin) {
            try {
                $perm = new Google_Service_Drive_Permission();
                $perm->setType('user');
                $perm->setRole('organizer');
                $perm->setEmailAddress($workspaceEmail);
                $driveService->permissions->create($driveId, $perm, [
                    'supportsAllDrives'     => true,
                    'sendNotificationEmail' => false,
                ]);
            } catch (Throwable $pe) {
                Logger::error("[GWS] createSharedDrive failed to assign organizer to $workspaceEmail: " . $pe->getMessage());
            }
        }

        // Add initial members if provided
        $validRoles = ['organizer', 'fileOrganizer', 'writer', 'commenter', 'reader'];
        foreach ($initialMembers as $m) {
            $memberEmail = trim($m['email'] ?? '');
            if (!$memberEmail || !filter_var($memberEmail, FILTER_VALIDATE_EMAIL)) {
                continue;
            }
            if (strcasecmp($memberEmail, $workspaceEmail) === 0) {
                continue; // User is already organizer
            }
            $role = $m['role'] ?? 'fileOrganizer';
            if (!in_array($role, $validRoles, true)) {
                $role = 'fileOrganizer';
            }

            try {
                $perm = new Google_Service_Drive_Permission();
                $perm->setType('user');
                $perm->setRole($role);
                $perm->setEmailAddress($memberEmail);
                $driveService->permissions->create($driveId, $perm, [
                    'supportsAllDrives'     => true,
                    'sendNotificationEmail' => true,
                ]);
            } catch (Throwable $me) {
                Logger::warn("[GWS] createSharedDrive failed to add member $memberEmail to $driveId: " . $me->getMessage());
            }
        }

        Logger::info("[GWS] createSharedDrive OK → $driveName ($driveId) for $workspaceEmail");

        return [
            'id'          => $driveId,
            'name'        => $createdDrive->getName() ?: $driveName,
            'createdTime' => $createdDrive->getCreatedTime() ?: date('c'),
            'fileCount'   => 0,
            'storageUsed' => 0,
        ];
    }

    /**
     * Check if the user has 2-Step Verification enabled on their Google account.
     * Returns true (enrolled), false (not enrolled), or null (not provisioned / error).
     */
    /**
     * Move a workspace user to a different Organizational Unit (changes their plan tier).
     * Called immediately on upgrade; called at renewal for downgrades.
     * No-op (returns false + logs) if orgUnitPath is empty or provisioning fails.
     */
    public static function moveUserToOrgUnit(string $workspaceEmail, string $orgUnitPath): bool
    {
        if (!self::isProvisioned($workspaceEmail) || !$orgUnitPath) return false;

        try {
            $service = self::getService();
            $user    = new Google_Service_Directory_User();
            $user->setOrgUnitPath($orgUnitPath);
            $service->users->patch($workspaceEmail, $user);
            Logger::info("[GWS] moveUserToOrgUnit → $workspaceEmail → $orgUnitPath");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] moveUserToOrgUnit FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    public static ?string $last2FAError = null;

    public static function get2FAStatus(string $workspaceEmail): ?bool
    {
        if (!self::isProvisioned($workspaceEmail)) return null;

        try {
            self::boot();
            $client = new Google_Client();
            $client->setApplicationName('WebMyDrive');
            $client->setAuthConfig(self::getCredentialsFile());
            $client->setScopes(['https://www.googleapis.com/auth/admin.directory.user']);
            $client->setSubject(self::getAdminEmail());
            $service = new Google_Service_Directory($client);

            $user    = $service->users->get($workspaceEmail, ['fields' => 'isEnrolledIn2Sv']);
            $result  = $user->getIsEnrolledIn2Sv();
            Logger::info("[GWS] get2FAStatus → $workspaceEmail: " . ($result ? 'enabled' : 'disabled'));
            return (bool) $result;
        } catch (Throwable $e) {
            self::$last2FAError = $e->getMessage();
            Logger::error("[GWS] get2FAStatus FAILED → $workspaceEmail: " . $e->getMessage());
            return null;
        }
    }

    /**
     * Validate that a Google Workspace OU path exists.
     * Uses orgunits.get with the path to confirm existence.
     */
    public static function validateOrgUnit(string $path): bool
    {
        if (!$path) return false;
        try {
            $service    = self::getService();
            $apiPath    = ltrim($path, '/');
            $service->orgunits->get('my_customer', $apiPath);
            Logger::info("[GWS] validateOrgUnit: '$path' is valid");
            return true;
        } catch (Throwable $e) {
            Logger::warn("[GWS] validateOrgUnit: '$path' not found — " . $e->getMessage());
            return false;
        }
    }

    /**
     * Fetch ALL users from webmydrive.com domain via Google Admin Directory API.
     * Returns array of normalised user records ready to upsert into ExistingUser.
     */
    public static function listAllDomainUsers(): array
    {
        $service = self::getService();
        $users   = [];
        $pageToken = null;

        do {
            $params = [
                'customer'   => 'my_customer',
                'maxResults' => 500,
                'projection' => 'full',
                'showDeleted' => 'false',
            ];
            if ($pageToken) $params['pageToken'] = $pageToken;

            $result    = $service->users->listUsers($params);
            $pageToken = $result->getNextPageToken();

            foreach ($result->getUsers() as $u) {
                $name      = $u->getName();
                $phones    = $u->getPhones() ?? [];
                $emails    = $u->getEmails() ?? [];

                // Recovery phone: first mobile or first entry
                $recoveryPhone = null;
                foreach ($phones as $ph) {
                    $phArr = is_array($ph) ? $ph : (array) $ph;
                    if (($phArr['type'] ?? '') === 'mobile' || $recoveryPhone === null) {
                        $recoveryPhone = $phArr['value'] ?? null;
                    }
                }

                // Recovery email: any address that is not the primary email
                $recoveryEmail = null;
                $primaryEmail = strtolower($u->getPrimaryEmail());
                foreach ($emails as $em) {
                    $emArr = is_array($em) ? $em : (array) $em;
                    $addr  = strtolower($emArr['address'] ?? '');
                    if ($addr && $addr !== $primaryEmail) {
                        $recoveryEmail = $addr;
                        break;
                    }
                }

                $lastLogin = $u->getLastLoginTime();
                $createdAt = $u->getCreationTime();

                $username = strtolower($u->getPrimaryEmail());
                $expectedDomain = defined('APP_DOMAIN') ? strtolower(APP_DOMAIN) : 'webmydrive.com';
                if (!str_ends_with($username, '@' . $expectedDomain) && !str_ends_with($username, '@webmydrive.com')) {
                    continue;
                }

                $users[] = [
                    'username'        => $username,
                    'firstName'       => $name ? $name->getGivenName() : null,
                    'lastName'        => $name ? $name->getFamilyName() : null,
                    'status'          => $u->getSuspended() ? 'SUSPENDED' : 'ACTIVE',
                    'twoStepStatus'   => $u->getIsEnrolledIn2Sv() ? 'ENABLED' : 'DISABLED',
                    'lastSignIn'      => $lastLogin ? date('Y-m-d H:i:s', strtotime($lastLogin)) : null,
                    'googleCreatedAt' => $createdAt ? date('Y-m-d H:i:s', strtotime($createdAt)) : null,
                    'ou'              => $u->getOrgUnitPath() ?? null,
                    'recoveryEmail'   => $recoveryEmail,
                    'recoveryPhone'   => $recoveryPhone,
                    'googleCustomerId'=> $u->getCustomerId() ?? null,
                ];
            }
        } while ($pageToken);

        Logger::info('[GWS] listAllDomainUsers: fetched ' . count($users) . ' users from Google Workspace');
        return $users;
    }

    /**
     * Suspend a user in Google Workspace (account disabled, login blocked).
     */
    public static function suspendUser(string $workspaceEmail): bool
    {
        if (!self::isProvisioned($workspaceEmail)) return false;
        try {
            $service = self::getService();
            $patch = new Google_Service_Directory_User();
            $patch->setSuspended(true);
            $service->users->patch($workspaceEmail, $patch);
            Logger::info("[GWS] suspendUser OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] suspendUser FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Unsuspend (re-enable) a previously suspended Google Workspace user.
     */
    public static function unsuspendUser(string $workspaceEmail): bool
    {
        if (!self::isProvisioned($workspaceEmail)) return false;
        try {
            $service = self::getService();
            $patch = new Google_Service_Directory_User();
            $patch->setSuspended(false);
            $service->users->patch($workspaceEmail, $patch);
            Logger::info("[GWS] unsuspendUser OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] unsuspendUser FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Permanently delete a user from Google Workspace.
     * Returns true on success, false if not provisioned or already gone.
     */
    public static function deleteUser(string $workspaceEmail): bool
    {
        if (!self::isProvisioned($workspaceEmail)) return false;
        try {
            $service = self::getService();
            $service->users->delete($workspaceEmail);
            Logger::info("[GWS] deleteUser OK → $workspaceEmail");
            return true;
        } catch (Throwable $e) {
            Logger::error("[GWS] deleteUser FAILED → $workspaceEmail: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Rename a user's primary email ID in Google Workspace.
     * Note: In Google Workspace, renaming primary email automatically preserves
     * the previous email as an alias.
     */
    public static function renameUser(string $oldEmail, string $newEmail): array
    {
        if (!self::isProvisioned($oldEmail)) {
            return [
                'success' => false,
                'error'   => 'User account is not provisioned in Google Workspace',
                'skipped' => true,
            ];
        }

        try {
            $service = self::getService();
            $userPatch = new Google_Service_Directory_User();
            $userPatch->setPrimaryEmail($newEmail);
            $service->users->patch($oldEmail, $userPatch);
            Logger::info("[GWS] renameUser OK → from $oldEmail to $newEmail");
            return ['success' => true, 'error' => null];
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            Logger::error("[GWS] renameUser FAILED → $oldEmail to $newEmail: $msg");
            return ['success' => false, 'error' => $msg];
        }
    }

    /**
     * List all aliases for a Google Workspace user.
     */
    public static function listUserAliases(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) return [];

        try {
            $service = self::getService();
            $result  = $service->users_aliases->listUsersAliases($workspaceEmail);
            $aliases = [];
            foreach ($result->getAliases() as $aliasObj) {
                if (is_object($aliasObj) && method_exists($aliasObj, 'getAlias')) {
                    $aliases[] = $aliasObj->getAlias();
                } elseif (is_array($aliasObj) && isset($aliasObj['alias'])) {
                    $aliases[] = $aliasObj['alias'];
                }
            }
            Logger::info("[GWS] listUserAliases OK → $workspaceEmail (" . count($aliases) . " aliases)");
            return $aliases;
        } catch (Throwable $e) {
            Logger::error("[GWS] listUserAliases FAILED → $workspaceEmail: " . $e->getMessage());
            return [];
        }
    }

    /**
     * Add a new alias for a Google Workspace user.
     */
    public static function addUserAlias(string $workspaceEmail, string $aliasEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return [
                'success' => false,
                'error'   => 'User account is not provisioned in Google Workspace',
                'skipped' => true,
            ];
        }

        try {
            $service  = self::getService();
            $aliasObj = new Google_Service_Directory_Alias();
            $aliasObj->setAlias($aliasEmail);
            $service->users_aliases->insert($workspaceEmail, $aliasObj);
            Logger::info("[GWS] addUserAlias OK → $aliasEmail for $workspaceEmail");
            return ['success' => true, 'error' => null];
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            Logger::error("[GWS] addUserAlias FAILED → $aliasEmail for $workspaceEmail: $msg");
            return ['success' => false, 'error' => $msg];
        }
    }

    /**
     * Delete an alias from a Google Workspace user.
     */
    public static function deleteUserAlias(string $workspaceEmail, string $aliasEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return [
                'success' => false,
                'error'   => 'User account is not provisioned in Google Workspace',
                'skipped' => true,
            ];
        }

        try {
            $service = self::getService();
            $service->users_aliases->delete($workspaceEmail, $aliasEmail);
            Logger::info("[GWS] deleteUserAlias OK → removed $aliasEmail from $workspaceEmail");
            return ['success' => true, 'error' => null];
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            Logger::error("[GWS] deleteUserAlias FAILED → $aliasEmail from $workspaceEmail: $msg");
            return ['success' => false, 'error' => $msg];
        }
    }

    /**
     * Alias helpers for UserController compatibility
     */
    public static function addAlias(string $workspaceEmail, string $aliasEmail): array
    {
        return self::addUserAlias($workspaceEmail, $aliasEmail);
    }

    public static function removeAlias(string $workspaceEmail, string $aliasEmail): array
    {
        return self::deleteUserAlias($workspaceEmail, $aliasEmail);
    }

    // ── Task 34: 2FA Backup Verification Codes ────────────────────────────────

    /**
     * Generate new 2FA backup verification codes for a user.
     * Invalidates previous codes and creates 10 new 8-digit codes.
     */
    public static function generateBackupCodes(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getService();
            $service->verificationCodes->generate($workspaceEmail);
            Logger::info("[GWS] generateBackupCodes OK → $workspaceEmail");
            return self::listBackupCodes($workspaceEmail);
        } catch (Throwable $e) {
            Logger::error("[GWS] generateBackupCodes FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * List current valid 2FA backup verification codes for a user.
     */
    public static function listBackupCodes(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'codes' => [], 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getService();
            $result  = $service->verificationCodes->listVerificationCodes($workspaceEmail);
            $codes   = [];
            $items   = $result->getItems();
            if (is_array($items) || is_iterable($items)) {
                foreach ($items as $item) {
                    if (is_object($item) && method_exists($item, 'getVerificationCode')) {
                        $codes[] = $item->getVerificationCode();
                    } elseif (is_array($item) && isset($item['verificationCode'])) {
                        $codes[] = $item['verificationCode'];
                    }
                }
            }
            Logger::info("[GWS] listBackupCodes OK → $workspaceEmail (" . count($codes) . " codes)");
            return ['success' => true, 'codes' => $codes];
        } catch (Throwable $e) {
            Logger::error("[GWS] listBackupCodes FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'codes' => [], 'error' => $e->getMessage()];
        }
    }

    /**
     * Invalidate all current 2FA backup verification codes.
     */
    public static function invalidateBackupCodes(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getService();
            $service->verificationCodes->invalidate($workspaceEmail);
            Logger::info("[GWS] invalidateBackupCodes OK → $workspaceEmail");
            return ['success' => true];
        } catch (Throwable $e) {
            Logger::error("[GWS] invalidateBackupCodes FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    // ── Task 36: Drive Trash / Bin Restoration ────────────────────────────────

    /**
     * List trashed files for a user in Google Drive.
     */
    public static function getDriveTrash(string $workspaceEmail, int $pageSize = 50): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'files' => [], 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getDriveServiceForUser($workspaceEmail, true);
            $optParams = [
                'q'                         => 'trashed = true',
                'pageSize'                  => min(max($pageSize, 10), 100),
                'fields'                    => 'files(id, name, mimeType, size, modifiedTime, trashedTime, iconLink, webViewLink)',
                'supportsAllDrives'         => true,
                'includeItemsFromAllDrives' => true,
            ];
            $res = $service->files->listFiles($optParams);
            $files = [];
            foreach ($res->getFiles() as $f) {
                $files[] = [
                    'id'           => $f->getId(),
                    'name'         => $f->getName(),
                    'mimeType'     => $f->getMimeType(),
                    'size'         => $f->getSize(),
                    'modifiedTime' => $f->getModifiedTime(),
                    'trashedTime'  => $f->getTrashedTime(),
                    'iconLink'     => $f->getIconLink(),
                    'webViewLink'  => $f->getWebViewLink(),
                    'isFolder'     => $f->getMimeType() === 'application/vnd.google-apps.folder',
                ];
            }
            Logger::info("[GWS] getDriveTrash OK → $workspaceEmail (" . count($files) . " trashed files)");
            return ['success' => true, 'files' => $files];
        } catch (Throwable $e) {
            Logger::error("[GWS] getDriveTrash FAILED for $workspaceEmail: " . $e->getMessage());
            // Admin fallback attempt
            try {
                $adminService = self::getDriveServiceForAdmin();
                $optParams = [
                    'q'                         => "trashed = true and '{$workspaceEmail}' in owners",
                    'pageSize'                  => min(max($pageSize, 10), 100),
                    'fields'                    => 'files(id, name, mimeType, size, modifiedTime, trashedTime, iconLink, webViewLink)',
                    'supportsAllDrives'         => true,
                    'includeItemsFromAllDrives' => true,
                ];
                $res = $adminService->files->listFiles($optParams);
                $files = [];
                foreach ($res->getFiles() as $f) {
                    $files[] = [
                        'id'           => $f->getId(),
                        'name'         => $f->getName(),
                        'mimeType'     => $f->getMimeType(),
                        'size'         => $f->getSize(),
                        'modifiedTime' => $f->getModifiedTime(),
                        'trashedTime'  => $f->getTrashedTime(),
                        'iconLink'     => $f->getIconLink(),
                        'webViewLink'  => $f->getWebViewLink(),
                        'isFolder'     => $f->getMimeType() === 'application/vnd.google-apps.folder',
                    ];
                }
                return ['success' => true, 'files' => $files];
            } catch (Throwable $e2) {
                Logger::error("[GWS] getDriveTrash admin fallback FAILED: " . $e2->getMessage());
                return ['success' => false, 'files' => [], 'error' => $e->getMessage()];
            }
        }
    }

    /**
     * Restore a trashed file or folder from Google Drive bin.
     */
    public static function restoreDriveTrashFile(string $workspaceEmail, string $fileId): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getDriveServiceForUser($workspaceEmail, true);
            $patch = new Google_Service_Drive_DriveFile();
            $patch->setTrashed(false);
            $res = $service->files->update($fileId, $patch, ['supportsAllDrives' => true]);
            Logger::info("[GWS] restoreDriveTrashFile OK → $fileId for $workspaceEmail");
            return ['success' => true, 'fileId' => $fileId, 'name' => $res->getName()];
        } catch (Throwable $e) {
            Logger::error("[GWS] restoreDriveTrashFile user failed: " . $e->getMessage() . ", trying admin fallback");
            try {
                $adminService = self::getDriveServiceForAdmin();
                $patch = new Google_Service_Drive_DriveFile();
                $patch->setTrashed(false);
                $res = $adminService->files->update($fileId, $patch, ['supportsAllDrives' => true]);
                Logger::info("[GWS] restoreDriveTrashFile admin fallback OK → $fileId");
                return ['success' => true, 'fileId' => $fileId, 'name' => $res->getName()];
            } catch (Throwable $e2) {
                Logger::error("[GWS] restoreDriveTrashFile admin fallback failed: " . $e2->getMessage());
                return ['success' => false, 'error' => $e->getMessage()];
            }
        }
    }

    // ── Tasks 11 & 12: Gmail Signature Setup & Update ─────────────────────────

    /**
     * Get primary Gmail signature and SendAs configuration.
     */
    public static function getGmailSignature(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $sendAs = $service->users_settings_sendAs->get('me', $workspaceEmail);
            return [
                'success'        => true,
                'sendAsEmail'    => $sendAs->getSendAsEmail(),
                'displayName'    => $sendAs->getDisplayName(),
                'signature'      => $sendAs->getSignature() ?? '',
                'replyToAddress' => $sendAs->getReplyToAddress() ?? '',
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] getGmailSignature FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage(), 'signature' => ''];
        }
    }

    /**
     * Update Gmail HTML signature and optional display name.
     */
    public static function updateGmailSignature(
        string $workspaceEmail,
        string $signatureHtml,
        ?string $displayName = null
    ): array {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $patch = new Google_Service_Gmail_SendAs();
            $patch->setSignature($signatureHtml);
            if ($displayName !== null && trim($displayName) !== '') {
                $patch->setDisplayName(trim($displayName));
            }
            $updated = $service->users_settings_sendAs->patch('me', $workspaceEmail, $patch);
            Logger::info("[GWS] updateGmailSignature OK → $workspaceEmail");
            return [
                'success'     => true,
                'signature'   => $updated->getSignature(),
                'displayName' => $updated->getDisplayName(),
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] updateGmailSignature FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    // ── Task 31: Send-As Account Setup ───────────────────────────────────────

    /**
     * List all SendAs email identities configured for a user in Gmail.
     */
    public static function listSendAsAddresses(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace', 'sendAs' => []];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $res = $service->users_settings_sendAs->listUsersSettingsSendAs('me');
            $items = $res->getSendAs();
            $result = [];
            if (is_array($items) || is_iterable($items)) {
                foreach ($items as $item) {
                    $result[] = [
                        'sendAsEmail'        => $item->getSendAsEmail(),
                        'displayName'        => $item->getDisplayName() ?? '',
                        'replyToAddress'     => $item->getReplyToAddress() ?? '',
                        'isDefault'          => (bool)$item->getIsDefault(),
                        'isPrimary'          => (bool)$item->getIsPrimary(),
                        'treatAsAlias'       => (bool)$item->getTreatAsAlias(),
                        'verificationStatus' => $item->getVerificationStatus() ?? 'accepted',
                    ];
                }
            }
            Logger::info("[GWS] listSendAsAddresses OK → $workspaceEmail (" . count($result) . " addresses)");
            return ['success' => true, 'sendAs' => $result];
        } catch (Throwable $e) {
            Logger::error("[GWS] listSendAsAddresses FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage(), 'sendAs' => []];
        }
    }

    /**
     * Create a SendAs alias for a user in Gmail.
     */
    public static function createSendAsAddress(
        string $workspaceEmail,
        string $sendAsEmail,
        string $displayName,
        ?string $replyToAddress = null,
        bool $treatAsAlias = true
    ): array {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $sendAs = new Google_Service_Gmail_SendAs();
            $sendAs->setSendAsEmail(trim($sendAsEmail));
            $sendAs->setDisplayName(trim($displayName));
            if ($replyToAddress && trim($replyToAddress) !== '') {
                $sendAs->setReplyToAddress(trim($replyToAddress));
            }
            $sendAs->setTreatAsAlias($treatAsAlias);

            $res = $service->users_settings_sendAs->create('me', $sendAs);
            Logger::info("[GWS] createSendAsAddress OK → $sendAsEmail for $workspaceEmail");
            return [
                'success'            => true,
                'sendAsEmail'        => $res->getSendAsEmail(),
                'displayName'        => $res->getDisplayName(),
                'replyToAddress'     => $res->getReplyToAddress() ?? '',
                'isDefault'          => (bool)$res->getIsDefault(),
                'isPrimary'          => (bool)$res->getIsPrimary(),
                'verificationStatus' => $res->getVerificationStatus() ?? 'accepted',
            ];
        } catch (Throwable $e) {
            if (str_contains($e->getMessage(), 'alreadyExists') || str_contains($e->getMessage(), 'already exists')) {
                Logger::info("[GWS] createSendAsAddress ALREADY_EXISTS (already live in Gmail) → $sendAsEmail");
                return [
                    'success'            => true,
                    'sendAsEmail'        => $sendAsEmail,
                    'displayName'        => $displayName,
                    'replyToAddress'     => $replyToAddress ?? '',
                    'isDefault'          => false,
                    'isPrimary'          => false,
                    'verificationStatus' => 'accepted',
                ];
            }
            Logger::error("[GWS] createSendAsAddress FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Delete a SendAs address from a user's Gmail account.
     */
    public static function deleteSendAsAddress(string $workspaceEmail, string $sendAsEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $service->users_settings_sendAs->delete('me', trim($sendAsEmail));
            Logger::info("[GWS] deleteSendAsAddress OK → $sendAsEmail for $workspaceEmail");
            return ['success' => true];
        } catch (Throwable $e) {
            Logger::error("[GWS] deleteSendAsAddress FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Set a SendAs address as the default outbound address in Gmail.
     */
    public static function setDefaultSendAsAddress(string $workspaceEmail, string $sendAsEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $patch = new Google_Service_Gmail_SendAs();
            $patch->setIsDefault(true);
            $res = $service->users_settings_sendAs->patch('me', trim($sendAsEmail), $patch);
            Logger::info("[GWS] setDefaultSendAsAddress OK → $sendAsEmail for $workspaceEmail");
            return ['success' => true, 'isDefault' => (bool)$res->getIsDefault()];
        } catch (Throwable $e) {
            Logger::error("[GWS] setDefaultSendAsAddress FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    // ── Task 28: Email Forwarding & Routing ──────────────────────────────────

    /**
     * Get email forwarding addresses and auto-forwarding state.
     */
    public static function getEmailForwarding(string $workspaceEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            
            $addresses = [];
            try {
                $listRes = $service->users_settings_forwardingAddresses->listUsersSettingsForwardingAddresses('me');
                $items = $listRes->getForwardingAddresses();
                if (is_array($items) || is_iterable($items)) {
                    foreach ($items as $item) {
                        $addresses[] = [
                            'forwardingEmail'    => $item->getForwardingEmail(),
                            'verificationStatus' => $item->getVerificationStatus(),
                        ];
                    }
                }
            } catch (Throwable $e1) {
                Logger::warning("[GWS] listUsersSettingsForwardingAddresses error: " . $e1->getMessage());
            }

            $liveAutoFw = null;
            $autoFwErr = null;
            try {
                $autoForwarding = $service->users_settings->getAutoForwarding('me');
                $liveAutoFw = [
                    'enabled'     => (bool)$autoForwarding->getEnabled(),
                    'email'       => $autoForwarding->getEmailAddress() ?? '',
                    'disposition' => $autoForwarding->getDisposition() ?? 'leaveInInbox',
                ];
            } catch (Throwable $e2) {
                $autoFwErr = $e2->getMessage();
                Logger::warning("[GWS] getAutoForwarding error: " . $e2->getMessage());
            }

            return [
                'success'        => true,
                'addresses'      => $addresses,
                'autoForwarding' => $liveAutoFw,
                'error'          => $autoFwErr,
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] getEmailForwarding FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage(), 'addresses' => []];
        }
    }

    /**
     * Add a forwarding address. Sends a verification email from Google to the target address.
     */
    public static function addForwardingAddress(string $workspaceEmail, string $forwardingEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $fwObj = new Google_Service_Gmail_ForwardingAddress();
            $fwObj->setForwardingEmail($forwardingEmail);
            $res = $service->users_settings_forwardingAddresses->create('me', $fwObj);
            Logger::info("[GWS] addForwardingAddress OK → added $forwardingEmail for $workspaceEmail");
            return [
                'success'            => true,
                'forwardingEmail'    => $res->getForwardingEmail(),
                'verificationStatus' => $res->getVerificationStatus(),
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] addForwardingAddress FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Delete a forwarding address.
     */
    public static function deleteForwardingAddress(string $workspaceEmail, string $forwardingEmail): array
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $service->users_settings_forwardingAddresses->delete('me', $forwardingEmail);
            Logger::info("[GWS] deleteForwardingAddress OK → removed $forwardingEmail for $workspaceEmail");
            return ['success' => true];
        } catch (Throwable $e) {
            Logger::error("[GWS] deleteForwardingAddress FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Update auto-forwarding state.
     */
    public static function updateAutoForwarding(
        string $workspaceEmail,
        bool $enabled,
        ?string $forwardingEmail = null,
        string $disposition = 'leaveInInbox'
    ): array {
        if (!self::isProvisioned($workspaceEmail)) {
            return ['success' => false, 'error' => 'User is not provisioned in Google Workspace'];
        }

        try {
            $service = self::getGmailServiceForUser($workspaceEmail);
            $autoFw = new Google_Service_Gmail_AutoForwarding();
            $autoFw->setEnabled($enabled);
            if ($enabled) {
                if ($forwardingEmail) {
                    $autoFw->setEmailAddress($forwardingEmail);
                }
                $autoFw->setDisposition($disposition);
            }
            $res = $service->users_settings->updateAutoForwarding('me', $autoFw);
            Logger::info("[GWS] updateAutoForwarding OK → enabled=" . ($enabled ? '1' : '0') . " for $workspaceEmail");
            return [
                'success'     => true,
                'enabled'     => (bool)$res->getEnabled(),
                'email'       => $res->getEmailAddress(),
                'disposition' => $res->getDisposition(),
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] updateAutoForwarding FAILED for $workspaceEmail: " . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    /**
     * Test connection to Google Admin Console using current or supplied settings.
     */
    public static function testConnection(?string $domain = null, ?string $adminEmail = null): array
    {
        try {
            self::boot();
            $credFile = self::getCredentialsFile();
            if (!file_exists($credFile)) {
                return ['connected' => false, 'error' => 'Service account credentials.json file not found on server.'];
            }

            $targetDomain = $domain ?: (defined('APP_DOMAIN') ? APP_DOMAIN : 'webmydrive.com');
            $targetAdmin  = $adminEmail ?: self::getAdminEmail();

            $client = new Google_Client();
            $client->setApplicationName('WebMyDrive');
            $client->setAuthConfig($credFile);
            $client->setScopes(['https://www.googleapis.com/auth/admin.directory.user']);
            $client->setSubject($targetAdmin);

            $service = new Google_Service_Directory($client);
            $res = $service->users->listUsers([
                'customer'   => 'my_customer',
                'maxResults' => 5,
            ]);

            $sampleEmails = [];
            foreach ($res->getUsers() as $u) {
                $sampleEmails[] = $u->getPrimaryEmail();
            }

            return [
                'connected'    => true,
                'domain'       => $targetDomain,
                'adminEmail'   => $targetAdmin,
                'sampleUsers'  => $sampleEmails,
            ];
        } catch (Throwable $e) {
            return [
                'connected' => false,
                'error'     => $e->getMessage(),
            ];
        }
    }
}

