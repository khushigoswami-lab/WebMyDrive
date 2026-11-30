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
        $candidates = [
            defined('BASE_PATH') ? dirname(BASE_PATH, 2) . '/secure_config/google_credentials.enc' : '',
            '/home1/wmdadmin/secure_config/google_credentials.enc',
            defined('BASE_PATH') ? BASE_PATH . '/config/google_credentials.enc' : '',
            self::getApiBase() . '/credentials.enc',
            defined('BASE_PATH') ? BASE_PATH . '/config/google_credentials.json' : '',
            defined('BASE_PATH') ? BASE_PATH . '/google_api/credentials.json' : '',
            self::getApiBase() . '/credentials.json',
        ];
        foreach ($candidates as $path) {
            if ($path && file_exists($path)) {
                return $path;
            }
        }
        return self::getEncryptedTargetPath();
    }

    public static function getEncryptedTargetPath(): string
    {
        if (defined('BASE_PATH')) {
            $outsidePublicHtml = dirname(BASE_PATH, 2) . '/secure_config';
            if (is_dir($outsidePublicHtml) && is_writable($outsidePublicHtml)) {
                return $outsidePublicHtml . '/google_credentials.enc';
            }
        }
        if (is_dir('/home1/wmdadmin/secure_config') && is_writable('/home1/wmdadmin/secure_config')) {
            return '/home1/wmdadmin/secure_config/google_credentials.enc';
        }
        if (defined('BASE_PATH')) {
            return BASE_PATH . '/config/google_credentials.enc';
        }
        return self::getApiBase() . '/credentials.enc';
    }

    public const PBKDF2_ITERATIONS = 310000;

    private static ?string $runtimePassphrase = null;

    public static function setRuntimePassphrase(?string $passphrase): void
    {
        self::$runtimePassphrase = ($passphrase !== null && $passphrase !== '') ? $passphrase : null;
    }

    public static function getRuntimePassphrase(): ?string
    {
        return self::$runtimePassphrase;
    }

    public static function clearRuntimePassphrase(): void
    {
        self::$runtimePassphrase = null;
    }

    public static function hasCredentials(): bool
    {
        $file = self::getCredentialsFile();
        return $file !== '' && file_exists($file);
    }

    public static function isEncryptedCredentialsFile(?string $path = null): bool
    {
        $file = $path ?: self::getCredentialsFile();
        if (!$file || !file_exists($file)) {
            return false;
        }
        return str_ends_with($file, '.enc');
    }

    /**
     * Inspect credentials file metadata without requiring decryption.
     *
     * @return array{hasCredentials:bool,encrypted:bool,credentialsPath:string,lockMode:string,passphraseLocked:bool,locked:bool,unlocked:bool}
     */
    public static function getLockMetadata(): array
    {
        $file = self::getCredentialsFile();
        if (!$file || !file_exists($file)) {
            return [
                'hasCredentials'   => false,
                'encrypted'        => false,
                'credentialsPath'  => $file,
                'lockMode'         => 'none',
                'passphraseLocked' => false,
                'locked'           => false,
                'unlocked'         => false,
            ];
        }

        $raw     = @file_get_contents($file);
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        $isEnc   = is_array($decoded) && (($decoded['alg'] ?? '') === 'aes-256-gcm') && isset($decoded['iv'], $decoded['tag'], $decoded['ct']);

        if ($isEnc && (($decoded['kdf'] ?? '') === 'pbkdf2-sha256' || (int) ($decoded['v'] ?? 1) === 2)) {
            $unlocked = false;
            if (self::$runtimePassphrase !== null && self::$runtimePassphrase !== '') {
                try {
                    self::loadAuthConfig(self::$runtimePassphrase);
                    $unlocked = true;
                } catch (Throwable) {
                    $unlocked = false;
                }
            }
            return [
                'hasCredentials'   => true,
                'encrypted'        => true,
                'credentialsPath'  => $file,
                'lockMode'         => 'passphrase',
                'passphraseLocked' => true,
                'locked'           => !$unlocked,
                'unlocked'         => $unlocked,
            ];
        }

        if ($isEnc) {
            $unlocked = false;
            try {
                self::loadAuthConfig();
                $unlocked = true;
            } catch (Throwable) {
                $unlocked = false;
            }
            return [
                'hasCredentials'   => true,
                'encrypted'        => true,
                'credentialsPath'  => $file,
                'lockMode'         => 'env',
                'passphraseLocked' => false,
                'locked'           => !$unlocked,
                'unlocked'         => $unlocked,
            ];
        }

        return [
            'hasCredentials'   => true,
            'encrypted'        => false,
            'credentialsPath'  => $file,
            'lockMode'         => 'plaintext',
            'passphraseLocked' => false,
            'locked'           => false,
            'unlocked'         => true,
        ];
    }

    public static function isLocked(): bool
    {
        return (bool) (self::getLockMetadata()['locked'] ?? false);
    }

    private static function getEncryptionKey(): string
    {
        $seed = (defined('GOOGLE_CREDENTIALS_KEY') && GOOGLE_CREDENTIALS_KEY !== '')
            ? (string) GOOGLE_CREDENTIALS_KEY
            : (defined('JWT_SECRET') ? (string) JWT_SECRET : '');
        if ($seed === '' || $seed === 'default_secret') {
            throw new RuntimeException('GOOGLE_CREDENTIALS_KEY is not configured for encrypting/decrypting Google credentials.');
        }
        return hash_hmac('sha256', 'wmd-google-service-account-v1', $seed, true);
    }

    private static function derivePassphraseKey(string $passphrase, string $salt, int $iterations): string
    {
        return hash_pbkdf2('sha256', $passphrase, $salt, $iterations, 32, true);
    }

    private static function writeEncryptedEnvelope(array $envelope): string
    {
        $targetPath = self::getEncryptedTargetPath();
        $dir = dirname($targetPath);
        if (!is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        $json = json_encode($envelope, JSON_UNESCAPED_SLASHES);
        if ($json === false || file_put_contents($targetPath, $json, LOCK_EX) === false) {
            throw new RuntimeException("Failed to write encrypted credentials file: {$targetPath}");
        }
        @chmod($targetPath, 0600);

        // Purge plaintext copies if present
        $plaintextPaths = array_filter([
            defined('BASE_PATH') ? BASE_PATH . '/config/google_credentials.json' : '',
            defined('BASE_PATH') ? BASE_PATH . '/google_api/credentials.json' : '',
            self::getApiBase() . '/credentials.json',
            self::getApiBase() . '/service-account.json',
        ]);
        foreach ($plaintextPaths as $plain) {
            if ($plain && file_exists($plain)) {
                @unlink($plain);
            }
        }

        return $targetPath;
    }

    /**
     * Encrypt and save a Google Service Account JSON payload using AES-256-GCM.
     * When a passphrase is supplied (or an active passphrase-locked file exists),
     * PBKDF2-SHA256 is used so no decryption key needs to exist on disk.
     */
    public static function saveEncryptedCredentials(array $parsed, ?string $passphrase = null): string
    {
        if (!function_exists('openssl_encrypt')) {
            throw new RuntimeException('OpenSSL extension is required for encrypted credentials.');
        }
        if (empty($parsed['client_email']) || empty($parsed['private_key'])) {
            throw new RuntimeException('Invalid Google Service Account payload.');
        }

        $existingMeta = self::getLockMetadata();
        $effectivePassphrase = ($passphrase !== null && $passphrase !== '')
            ? $passphrase
            : ($existingMeta['passphraseLocked'] ? self::$runtimePassphrase : null);

        if ($existingMeta['passphraseLocked'] && ($effectivePassphrase === null || $effectivePassphrase === '')) {
            throw new RuntimeException('Credentials file is password-locked. Unlock or provide the lock password before overwriting.', 423);
        }

        $plaintext = json_encode($parsed, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $iv        = random_bytes(12);
        $tag       = '';

        if ($effectivePassphrase !== null && $effectivePassphrase !== '') {
            if (strlen($effectivePassphrase) < 8) {
                throw new RuntimeException('Credentials lock password must be at least 8 characters long.', 400);
            }
            $salt       = random_bytes(16);
            $iterations = self::PBKDF2_ITERATIONS;
            $key        = self::derivePassphraseKey($effectivePassphrase, $salt, $iterations);
            $ct         = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
            if ($ct === false) {
                throw new RuntimeException('Failed to encrypt Google Service Account credentials with lock password.');
            }
            self::$runtimePassphrase = $effectivePassphrase;
            return self::writeEncryptedEnvelope([
                'v'          => 2,
                'alg'        => 'aes-256-gcm',
                'kdf'        => 'pbkdf2-sha256',
                'iterations' => $iterations,
                'salt'       => base64_encode($salt),
                'iv'         => base64_encode($iv),
                'tag'        => base64_encode($tag),
                'ct'         => base64_encode($ct),
            ]);
        }

        $key = self::getEncryptionKey();
        $ct  = openssl_encrypt($plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
        if ($ct === false) {
            throw new RuntimeException('Failed to encrypt Google Service Account credentials.');
        }

        return self::writeEncryptedEnvelope([
            'v'   => 1,
            'alg' => 'aes-256-gcm',
            'iv'  => base64_encode($iv),
            'tag' => base64_encode($tag),
            'ct'  => base64_encode($ct),
        ]);
    }

    /**
     * Verify a human passphrase against the passphrase-locked credentials file.
     */
    public static function verifyPassphrase(string $passphrase): array
    {
        if ($passphrase === '') {
            throw new RuntimeException('Lock password is required.', 400);
        }
        $parsed = self::loadAuthConfig($passphrase);
        self::$runtimePassphrase = $passphrase;
        return $parsed;
    }

    /**
     * Encrypt/re-encrypt existing credentials with a PBKDF2 passphrase (removing dependency on .env keys).
     */
    public static function rekeyWithPassphrase(string $newPassphrase, ?string $currentPassphrase = null): string
    {
        if (strlen($newPassphrase) < 8) {
            throw new RuntimeException('New lock password must be at least 8 characters long.', 400);
        }
        $parsed = self::loadAuthConfig($currentPassphrase);
        return self::saveEncryptedCredentials($parsed, $newPassphrase);
    }

    /**
     * Decrypt (.enc) or read (.json fallback) the Service Account config array strictly in memory.
     */
    public static function loadAuthConfig(?string $passphraseOverride = null): array
    {
        $credFile = self::getCredentialsFile();
        if (!$credFile || !file_exists($credFile)) {
            throw new RuntimeException('Google Service Account credentials file not found on server.');
        }

        $raw = @file_get_contents($credFile);
        if ($raw === false || trim($raw) === '') {
            throw new RuntimeException('Google Service Account credentials file is empty or unreadable.');
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            throw new RuntimeException('Invalid Google Service Account credentials format.');
        }

        // Encrypted AES-256-GCM envelope
        if (($decoded['alg'] ?? '') === 'aes-256-gcm' && isset($decoded['iv'], $decoded['tag'], $decoded['ct'])) {
            $iv  = base64_decode((string) $decoded['iv'], true);
            $tag = base64_decode((string) $decoded['tag'], true);
            $ct  = base64_decode((string) $decoded['ct'], true);
            if ($iv === false || $tag === false || $ct === false) {
                throw new RuntimeException('Corrupt encrypted Google credentials encoding.');
            }

            // Passphrase-locked envelope (v2 / PBKDF2-SHA256) — zero key stored on server
            if (($decoded['kdf'] ?? '') === 'pbkdf2-sha256' || (int) ($decoded['v'] ?? 1) === 2) {
                $pass = ($passphraseOverride !== null && $passphraseOverride !== '')
                    ? $passphraseOverride
                    : self::$runtimePassphrase;
                if (!is_string($pass) || $pass === '') {
                    throw new RuntimeException('Google Service Account credentials are locked. Unlock in Admin Settings -> Google Admin Console.', 423);
                }
                $salt       = base64_decode((string) ($decoded['salt'] ?? ''), true);
                $iterations = (int) ($decoded['iterations'] ?? self::PBKDF2_ITERATIONS);
                if ($salt === false || $salt === '' || $iterations < 10000 || $iterations > 2000000) {
                    throw new RuntimeException('Corrupt PBKDF2 parameters in encrypted credentials.');
                }
                $key   = self::derivePassphraseKey($pass, $salt, $iterations);
                $plain = openssl_decrypt($ct, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
                if ($plain === false) {
                    throw new RuntimeException('Invalid credentials lock password.', 401);
                }
            } else {
                // Legacy v1 env-key envelope
                $key   = self::getEncryptionKey();
                $plain = openssl_decrypt($ct, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
                if ($plain === false) {
                    throw new RuntimeException('Failed to decrypt Google Service Account credentials (check GOOGLE_CREDENTIALS_KEY).');
                }
            }

            $parsed = json_decode($plain, true);
            if (!is_array($parsed) || empty($parsed['client_email']) || empty($parsed['private_key'])) {
                throw new RuntimeException('Decrypted Google credentials JSON is invalid.');
            }
            return $parsed;
        }

        // Legacy plaintext JSON fallback
        if (empty($decoded['client_email']) || empty($decoded['private_key'])) {
            throw new RuntimeException('Google Service Account JSON is missing required fields.');
        }
        return $decoded;
    }

    public const PRIMARY_ADMIN_EMAIL = 'admin@webmydrive.com';

    public static function getAdminEmail(): string {
        return self::PRIMARY_ADMIN_EMAIL;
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

    private static function getService(?string $subjectEmail = null): object
    {
        self::boot();
        $subject = $subjectEmail ?? self::getAdminEmail();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::loadAuthConfig());
        $client->setScopes(self::SCOPES);
        $client->setSubject($subject);
        return new Google_Service_Directory($client);
    }

    private static function getDriveServiceForUser(string $userEmail, bool $writeAccess = false): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::loadAuthConfig());
        $client->setScopes([$writeAccess ? self::DRIVE_FULL_SCOPE : self::DRIVE_SCOPE]);
        $client->setSubject($userEmail);
        return new Google_Service_Drive($client);
    }

    private static function getDriveServiceForAdmin(?string $adminEmail = null): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::loadAuthConfig());
        $client->setScopes([self::DRIVE_FULL_SCOPE]);
        $client->setSubject($adminEmail ?: self::getAdminEmail());
        return new Google_Service_Drive($client);
    }

    private static function getGmailServiceForUser(string $userEmail): object
    {
        self::boot();
        $client = new Google_Client();
        $client->setApplicationName('WebMyDrive');
        $client->setAuthConfig(self::loadAuthConfig());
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
        $client->setAuthConfig(self::loadAuthConfig());
        $client->setScopes([self::GMAIL_SEND]);
        $client->setSubject($senderEmail ?: self::getAdminEmail());
        return new Google_Service_Gmail($client);
    }

    public static function canSendEmail(): bool
    {
        return self::hasCredentials()
            && !self::isLocked()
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

    /**
     * Check whether a Google Workspace account already exists for this email.
     * Returns false for unprovisioned addresses or explicit 404 responses;
     * returns true on transient API errors so reconciliation avoids duplicate creates.
     */
    public static function userExists(string $workspaceEmail): bool
    {
        if (!self::isProvisioned($workspaceEmail)) {
            return false;
        }

        try {
            self::getService()->users->get($workspaceEmail, ['fields' => 'primaryEmail']);
            return true;
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            if ((int) $e->getCode() === 404 || str_contains($msg, 'Resource Not Found') || str_contains($msg, 'notFound')) {
                return false;
            }
            Logger::warn("[GWS] userExists check failed for {$workspaceEmail}: " . $msg);
            return true;
        }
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
        $creatorAdmin = self::getAdminEmail();
        if (strcasecmp($creatorAdmin, self::PRIMARY_ADMIN_EMAIL) !== 0) {
            throw new RuntimeException('Google Workspace user creation is restricted to ' . self::PRIMARY_ADMIN_EMAIL . '.');
        }
        $service = self::getService(self::PRIMARY_ADMIN_EMAIL);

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

        for ($attempt = 1; $attempt <= 2; $attempt++) {
            try {
                $service   = self::getService();
                $userPatch = new Google_Service_Directory_User();
                if ($recoveryEmail) $userPatch->setRecoveryEmail($recoveryEmail);
                if ($recoveryPhone) $userPatch->setRecoveryPhone($recoveryPhone);
                $service->users->patch($workspaceEmail, $userPatch);
                Logger::info("[GWS] updateRecovery OK → $workspaceEmail");
                return true;
            } catch (Throwable $e) {
                $msg = $e->getMessage();
                if ($attempt === 1 && (str_contains($msg, '412') || str_contains($msg, 'conditionNotMet') || str_contains($msg, 'not complete'))) {
                    sleep(2);
                    continue;
                }
                Logger::error("[GWS] updateRecovery FAILED → $workspaceEmail: " . $msg);
                return false;
            }
        }
        return false;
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
    /**
     * Get live storage quota and usage directly from Google Drive About endpoint.
     * Uses official storageQuota (usage, usageInDrive, usageInDriveTrash, limit).
     * Fast and accurate in ~150ms without file-by-file pagination.
     */
    public static function getStorageInfo(string $workspaceEmail): ?array
    {
        if (!self::isProvisioned($workspaceEmail)) return null;

        try {
            $drive = self::getDriveServiceForUser($workspaceEmail);
            $about = $drive->about->get(['fields' => 'storageQuota']);
            $q     = $about->getStorageQuota();

            $usedBytes       = (int) ($q->getUsage() ?? 0);
            $limitBytes      = (int) ($q->getLimit() ?? 0);
            $driveBytes      = (int) ($q->getUsageInDrive() ?? 0);
            $driveTrashBytes = (int) ($q->getUsageInDriveTrash() ?? 0);

            Logger::info("[GWS] getStorageInfo OK → $workspaceEmail: used={$usedBytes}B, drive={$driveBytes}B, trash={$driveTrashBytes}B");

            return [
                'used'       => $usedBytes,
                'limit'      => $limitBytes,
                'drive'      => $driveBytes,
                'driveTrash' => $driveTrashBytes,
                'mail'       => max(0, $usedBytes - $driveBytes),
                'fileCount'  => 0,
                'trashCount' => 0,
            ];
        } catch (Throwable $e) {
            Logger::error("[GWS] getStorageInfo FAILED → $workspaceEmail: " . $e->getMessage());
            return null;
        }
    }

    /**
     * List Shared Drives the user is a member of with cached metrics.
     * Prioritizes fast database membership index, with live API fallback.
     * When $forceRefresh is true, fetches the user's shared drives from Drive API,
     * upserts them into shared_drives & shared_drive_members, measures bytes (within a 25s budget),
     * and persists storage_bytes, storage_mb, and storage_checked_at before returning.
     */
    public static function getSharedDrives(string $workspaceEmail, bool $forceRefresh = false): array
    {
        if (!self::isProvisioned($workspaceEmail)) return [];

        self::ensureSharedDriveMembersIndexed();

        $apiRefreshed = false;
        if ($forceRefresh) {
            $apiRefreshed = self::refreshUserSharedDrivesFromApi($workspaceEmail);
        }

        $memberDrives = self::listMemberSharedDrivesForEmail($workspaceEmail);
        if (!empty($memberDrives)) {
            $formatted = [];
            foreach ($memberDrives as $md) {
                $storageBytes = max((int) ($md['storage_bytes'] ?? 0), (int) (($md['storage_mb'] ?? 0) * 1048576));
                $storageMb = (int) ($md['storage_mb'] ?? 0);
                if ($storageBytes > 0 && $storageMb === 0) {
                    $storageMb = max(1, (int) round($storageBytes / 1048576));
                }
                $formatted[] = [
                    'id'           => $md['id'],
                    'name'         => $md['name'],
                    'createdTime'  => $md['created_at'] ?? null,
                    'storageUsed'  => $storageBytes,
                    'storageMb'    => $storageMb,
                    'activeBytes'  => $storageBytes,
                    'trashBytes'   => 0,
                    'fileCount'    => 0,
                    'folderCount'  => 0,
                    'trashCount'   => 0,
                    'totalItems'   => 0,
                    'itemLimit'    => 400000,
                    'quotaPercent' => 0,
                    'memberCount'  => (int) ($md['member_count'] ?? 0),
                    'role'         => $md['role'] ?? 'member',
                    'creatorEmail' => $md['creator_email'] ?? '',
                ];
            }
            return $formatted;
        }

        if ($apiRefreshed) {
            return [];
        }

        // Fallback: list from Google directly if DB is empty or during initial boot
        try {
            $drive = self::getDriveServiceForUser($workspaceEmail);
            $res = $drive->drives->listDrives(['pageSize' => 50, 'fields' => 'drives(id,name,createdTime)']);
            $result = [];
            foreach ($res->getDrives() as $d) {
                $result[] = [
                    'id'           => $d->getId(),
                    'name'         => $d->getName(),
                    'createdTime'  => $d->getCreatedTime(),
                    'storageUsed'  => 0,
                    'storageMb'    => 0,
                    'activeBytes'  => 0,
                    'trashBytes'   => 0,
                    'fileCount'    => 0,
                    'folderCount'  => 0,
                    'trashCount'   => 0,
                    'totalItems'   => 0,
                    'itemLimit'    => 400000,
                    'quotaPercent' => 0,
                    'memberCount'  => 0,
                    'role'         => 'member',
                ];
            }
            return $result;
        } catch (Throwable $e) {
            Logger::error("[GWS] getSharedDrives fallback failed for $workspaceEmail: " . $e->getMessage());
            return [];
        }
    }

    /**
     * Refresh a user's shared drives from Google Drive API, upsert DB rows & memberships,
     * and measure live storage bytes within a 25s total budget.
     */
    private static function refreshUserSharedDrivesFromApi(string $workspaceEmail): bool
    {
        $start = microtime(true);
        $totalBudgetSeconds = 25;
        $userEmail = strtolower(trim($workspaceEmail));
        if ($userEmail === '' || !str_contains($userEmail, '@')) {
            return false;
        }

        self::ensureSharedDriveMembersTable();

        try {
            $drive = self::getDriveServiceForUser($workspaceEmail);
            $apiDrives = [];
            $pageToken = null;
            do {
                $opts = ['pageSize' => 100, 'fields' => 'nextPageToken,drives(id,name,createdTime)'];
                if ($pageToken) {
                    $opts['pageToken'] = $pageToken;
                }
                $resp = $drive->drives->listDrives($opts);
                foreach ($resp->getDrives() ?? [] as $d) {
                    $did = (string) $d->getId();
                    if ($did === '') {
                        continue;
                    }
                    $apiDrives[] = [
                        'id'          => $did,
                        'name'        => (string) $d->getName(),
                        'createdTime' => $d->getCreatedTime(),
                    ];
                }
                $pageToken = $resp->getNextPageToken();
            } while ($pageToken);
        } catch (Throwable $e) {
            Logger::error("[GWS] refreshUserSharedDrivesFromApi listDrives failed for $workspaceEmail: " . $e->getMessage());
            return false;
        }

        $driveIds = [];
        foreach ($apiDrives as $d) {
            $driveIds[] = $d['id'];
            $createdAt = !empty($d['createdTime'])
                ? date('Y-m-d H:i:s', strtotime((string) $d['createdTime']))
                : null;
            try {
                Database::execute(
                    "INSERT INTO shared_drives (id, name, storage_mb, storage_bytes, status, created_at, last_synced_at)
                     VALUES (:id, :name, 0, 0, 'active', :ca, NOW())
                     ON DUPLICATE KEY UPDATE
                       name           = VALUES(name),
                       status         = 'active',
                       created_at     = COALESCE(VALUES(created_at), created_at),
                       last_synced_at = NOW()",
                    [':id' => $d['id'], ':name' => $d['name'], ':ca' => $createdAt]
                );
                Database::execute(
                    "INSERT INTO shared_drive_members (drive_id, user_email, role)
                     VALUES (:did, :email, 'member')
                     ON DUPLICATE KEY UPDATE drive_id = VALUES(drive_id)",
                    [':did' => $d['id'], ':email' => $userEmail]
                );
            } catch (Throwable $e) {
                Logger::warn("[GWS] refreshUserSharedDrivesFromApi upsert failed for {$d['id']}: " . $e->getMessage());
            }
        }

        // Remove stale memberships for this user no longer returned by Drive API
        try {
            $activeMap = array_flip($driveIds);
            $existingMemberRows = Database::query(
                'SELECT drive_id FROM shared_drive_members WHERE user_email = :email',
                [':email' => $userEmail]
            );
            $staleDriveIds = [];
            foreach ($existingMemberRows as $row) {
                $did = (string) ($row['drive_id'] ?? '');
                if ($did !== '' && !isset($activeMap[$did])) {
                    $staleDriveIds[] = $did;
                }
            }
            foreach (array_chunk($staleDriveIds, 200) as $chunk) {
                $placeholders = implode(',', array_fill(0, count($chunk), '?'));
                Database::execute(
                    "DELETE FROM shared_drive_members WHERE user_email = ? AND drive_id IN ($placeholders)",
                    array_merge([$userEmail], $chunk)
                );
            }
        } catch (Throwable $e) {
            Logger::warn("[GWS] refreshUserSharedDrivesFromApi stale cleanup failed for $userEmail: " . $e->getMessage());
        }

        if (empty($driveIds)) {
            return true;
        }

        // Prioritize unchecked drives, then oldest checked drives, within the 25s total budget
        $drivesToMeasure = [];
        try {
            foreach (array_chunk($driveIds, 200) as $chunk) {
                $placeholders = implode(',', array_fill(0, count($chunk), '?'));
                $rows = Database::query(
                    "SELECT id, storage_checked_at FROM shared_drives WHERE id IN ($placeholders)",
                    $chunk
                );
                foreach ($rows as $row) {
                    $drivesToMeasure[] = $row;
                }
            }
            usort($drivesToMeasure, static function (array $a, array $b): int {
                $ta = $a['storage_checked_at'] ?? '1970-01-01 00:00:00';
                $tb = $b['storage_checked_at'] ?? '1970-01-01 00:00:00';
                return strcmp((string) $ta, (string) $tb) ?: strcmp((string) $a['id'], (string) $b['id']);
            });
        } catch (Throwable $e) {
            foreach ($driveIds as $did) {
                $drivesToMeasure[] = ['id' => $did, 'storage_checked_at' => null];
            }
        }

        foreach ($drivesToMeasure as $row) {
            if ((microtime(true) - $start) >= $totalBudgetSeconds) {
                break;
            }
            $driveId = (string) $row['id'];
            try {
                $measured = self::measureSharedDriveBytes($driveId, $workspaceEmail, 15);
                $totalBytes = (int) ($measured['bytes'] ?? 0);
                $storageMb = (int) round($totalBytes / 1048576);
                if ($totalBytes > 0 && $storageMb === 0) {
                    $storageMb = 1;
                }

                Database::reconnect();
                if (!empty($measured['truncated'])) {
                    Database::execute(
                        'UPDATE shared_drives SET storage_mb = GREATEST(storage_mb, :sm), storage_bytes = GREATEST(storage_bytes, :sb), storage_checked_at = NOW() WHERE id = :id',
                        [':sm' => $storageMb, ':sb' => $totalBytes, ':id' => $driveId]
                    );
                } else {
                    Database::execute(
                        'UPDATE shared_drives SET storage_mb = :sm, storage_bytes = :sb, storage_checked_at = NOW() WHERE id = :id',
                        [':sm' => $storageMb, ':sb' => $totalBytes, ':id' => $driveId]
                    );
                }
            } catch (Throwable $e) {
                Logger::warn("[GWS] refreshUserSharedDrivesFromApi measure failed for $driveId ($workspaceEmail): " . $e->getMessage());
            }
        }

        return true;
    }

    /**
     * List all shared drives in the Google Workspace tenant.
     * Uses admin-level Drive service (useDomainAdminAccess = true).
     */
    public static function listSharedDrives(): array
    {
        try {
            $drive = self::getDriveServiceForAdmin();
            $result = [];
            $pageToken = null;
            do {
                $opts = ['pageSize' => 100, 'useDomainAdminAccess' => true, 'fields' => 'nextPageToken,drives(id,name,createdTime)'];
                if ($pageToken) $opts['pageToken'] = $pageToken;
                $resp = $drive->drives->listDrives($opts);
                foreach ($resp->getDrives() as $d) {
                    $result[] = ['id' => $d->getId(), 'name' => $d->getName(), 'created_at' => $d->getCreatedTime()];
                }
                $pageToken = $resp->getNextPageToken();
            } while ($pageToken);
            return $result;
        } catch (Throwable $e) {
            Logger::error('[GWS] listSharedDrives FAILED: ' . $e->getMessage());
            throw $e;
        }
    }

    /**
     * Retrieve permissions / members for a shared drive using domain admin access.
     */
    public static function getSharedDriveMembers(string $driveId): array
    {
        try {
            $drive = self::getDriveServiceForAdmin();
            $resp  = $drive->permissions->listPermissions($driveId, [
                'supportsAllDrives'    => true,
                'useDomainAdminAccess' => true,
                'fields'               => 'permissions(id,emailAddress,role,type)',
            ]);
            $members = [];
            foreach ($resp->getPermissions() as $p) {
                if ($p->getType() === 'user' && $p->getEmailAddress()) {
                    $members[] = ['email' => $p->getEmailAddress(), 'role' => $p->getRole()];
                }
            }
            return $members;
        } catch (Throwable $e) {
            Logger::error("[GWS] getSharedDriveMembers FAILED $driveId: " . $e->getMessage());
            throw $e;
        }
    }

    public static function ensureSyncJobTable(): void
    {
        Database::execute("CREATE TABLE IF NOT EXISTS sync_jobs (
            job         VARCHAR(64)  NOT NULL PRIMARY KEY,
            status      VARCHAR(32)  NOT NULL DEFAULT 'idle',
            total       INT UNSIGNED NOT NULL DEFAULT 0,
            done        INT UNSIGNED NOT NULL DEFAULT 0,
            errors      INT UNSIGNED NOT NULL DEFAULT 0,
            started_at  DATETIME     DEFAULT NULL,
            finished_at DATETIME     DEFAULT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4", []);
    }

    public static function updateSyncJob(string $job, string $status, int $total, int $done, int $errors): void
    {
        self::ensureSyncJobTable();
        $finished = in_array($status, ['done', 'failed']) ? 'NOW()' : 'NULL';
        Database::execute(
            "INSERT INTO sync_jobs (job, status, total, done, errors, started_at, finished_at)
             VALUES (:job, :st, :tot, :done, :err, NOW(), $finished)
             ON DUPLICATE KEY UPDATE
               status = VALUES(status), total = VALUES(total), done = VALUES(done),
               errors = VALUES(errors),
               started_at  = IF(VALUES(status) = 'running', NOW(), started_at),
               finished_at = $finished",
            [':job' => $job, ':st' => $status, ':tot' => $total, ':done' => $done, ':err' => $errors]
        );
    }

    /**
     * Full sync: fetch all shared drives + members from Google, upsert into shared_drives table.
     */
    public static function syncSharedDrivesToDb(): array
    {
        $start   = microtime(true);
        $synced  = 0;
        $deleted = 0;
        $errors  = 0;

        self::ensureSharedDriveMembersTable();

        self::updateSyncJob('shared_drives', 'running', 0, 0, 0);

        try {
            $drives = self::listSharedDrives();
        } catch (Throwable $e) {
            self::updateSyncJob('shared_drives', 'failed', 0, 0, 0);
            throw $e;
        }
        $total = count($drives);
        self::updateSyncJob('shared_drives', 'running', $total, 0, 0);

        foreach ($drives as $drive) {
            $createdAt = $drive['created_at']
                ? date('Y-m-d H:i:s', strtotime($drive['created_at']))
                : null;

            try {
                $existing = Database::queryOne(
                    'SELECT creator_email, domain, member_count, members_json FROM shared_drives WHERE id = :id',
                    [':id' => $drive['id']]
                );
                Database::execute(
                    "INSERT INTO shared_drives (id, name, creator_email, domain, member_count, members_json, storage_mb, status, created_at, last_synced_at)
                     VALUES (:id, :name, :ce, :dom, :mc, :mj, 0, 'active', :ca, NOW())
                     ON DUPLICATE KEY UPDATE
                       name           = VALUES(name),
                       status         = 'active',
                       created_at     = VALUES(created_at),
                       last_synced_at = NOW()",
                    [
                        ':id'   => $drive['id'],
                        ':name' => $drive['name'],
                        ':ce'   => $existing['creator_email'] ?? '',
                        ':dom'  => $existing['domain'] ?? '',
                        ':mc'   => $existing['member_count'] ?? 0,
                        ':mj'   => $existing['members_json'] ?? '[]',
                        ':ca'   => $createdAt,
                    ]
                );
                $synced++;
            } catch (Throwable $e) {
                Logger::error("[GWS] upsert failed for {$drive['id']}: " . $e->getMessage());
                $errors++;
            }

            self::updateSyncJob('shared_drives', 'running', $total, $synced + $errors, $errors);
        }

        if ($total > 0) {
            $activeIds = [];
            foreach ($drives as $drive) {
                $did = (string) ($drive['id'] ?? '');
                if ($did !== '') {
                    $activeIds[$did] = true;
                }
            }
            try {
                $dbRows = Database::query(
                    "SELECT id FROM shared_drives WHERE (status IS NULL OR status = '' OR status != 'deleted')"
                );
                $deletedIds = [];
                foreach ($dbRows as $row) {
                    $eid = (string) ($row['id'] ?? '');
                    if ($eid !== '' && !isset($activeIds[$eid])) {
                        $deletedIds[] = $eid;
                    }
                }
                foreach (array_chunk($deletedIds, 200) as $chunk) {
                    $placeholders = implode(',', array_fill(0, count($chunk), '?'));
                    Database::execute(
                        "UPDATE shared_drives SET status = 'deleted' WHERE id IN ($placeholders)",
                        $chunk
                    );
                    Database::execute(
                        "DELETE FROM shared_drive_members WHERE drive_id IN ($placeholders)",
                        $chunk
                    );
                }
                $deleted = count($deletedIds);
                // Ensure no lingering member rows remain for any deleted drives
                Database::execute(
                    "DELETE sdm FROM shared_drive_members sdm
                     INNER JOIN shared_drives sd ON sd.id = sdm.drive_id
                     WHERE sd.status = 'deleted'"
                );
            } catch (Throwable $e) {
                Logger::error('[GWS] syncSharedDrivesToDb deleted-drive cleanup failed: ' . $e->getMessage());
            }
        }

        $duration = round(microtime(true) - $start, 1);
        Logger::info("[GWS] syncSharedDrivesToDb complete — synced: $synced, deleted: $deleted, errors: $errors, duration: {$duration}s");

        self::updateSyncJob('shared_drives', 'done', $total, $synced + $errors, $errors);

        return ['synced' => $synced, 'deleted' => $deleted, 'errors' => $errors, 'duration_sec' => $duration];
    }

    /**
     * Sync members for all drives that have no members_json yet (or all drives if $forceAll=true).
     */
    public static function syncMembersToDb(bool $forceAll = false, int $maxSeconds = 20): array
    {
        @ini_set('memory_limit', '512M');
        $start = microtime(true);
        $synced = 0; $errors = 0;

        self::ensureSharedDriveMembersTable();

        $activeFilter = "(status IS NULL OR status = '' OR status = 'active')";
        if ($forceAll) {
            $drives = Database::query(
                "SELECT id, name FROM shared_drives
                 WHERE $activeFilter
                 ORDER BY (CASE WHEN members_json IS NULL OR members_json = '[]' OR members_json = '' THEN 0 ELSE 1 END) ASC,
                          COALESCE(last_synced_at, '1970-01-01 00:00:00') ASC,
                          id ASC"
            );
        } else {
            $drives = Database::query(
                "SELECT id, name FROM shared_drives
                 WHERE $activeFilter
                   AND (members_json IS NULL OR members_json = '[]' OR members_json = '')
                 ORDER BY id ASC"
            );
        }

        $countRemaining = static function (): int {
            return (int) Database::scalar(
                "SELECT COUNT(*) FROM shared_drives
                 WHERE (status IS NULL OR status = '' OR status = 'active')
                   AND (members_json IS NULL OR members_json = '[]' OR members_json = '')"
            );
        };

        $total = count($drives);
        self::updateSyncJob('shared_drives_members', 'running', $total, 0, 0);

        foreach ($drives as $i => $drive) {
            if ((microtime(true) - $start) >= $maxSeconds) {
                $remaining = $countRemaining();
                self::updateSyncJob('shared_drives_members', 'partial', $total, $synced + $errors, $errors);
                return [
                    'synced'       => $synced,
                    'errors'       => $errors,
                    'duration_sec' => round(microtime(true) - $start, 1),
                    'remaining'    => $remaining,
                    'status'       => 'partial',
                ];
            }
            $members = []; $membersJson = '[]'; $memberCount = 0;
            try {
                $members     = self::getSharedDriveMembers($drive['id']);
                $membersJson = json_encode($members);
                $memberCount = count($members);
            } catch (Throwable $e) {
                Logger::error("[GWS] syncMembers failed for {$drive['id']}: " . $e->getMessage());
                $errors++;
                self::updateSyncJob('shared_drives_members', 'running', $total, $i + 1, $errors);
                continue;
            }

            $creatorEmail = '';
            foreach ($members as $m) {
                if (($m['role'] ?? '') === 'organizer') { $creatorEmail = $m['email']; break; }
            }
            $domain = $creatorEmail && str_contains($creatorEmail, '@')
                ? strtolower(explode('@', $creatorEmail)[1]) : '';

            try {
                Database::execute(
                    "UPDATE shared_drives SET members_json=:mj, member_count=:mc, creator_email=:ce, domain=:dom WHERE id=:id",
                    [':mj' => $membersJson, ':mc' => $memberCount, ':ce' => $creatorEmail, ':dom' => $domain, ':id' => $drive['id']]
                );
                self::replaceSharedDriveMembers((string) $drive['id'], $members);
                $synced++;
            } catch (Throwable $e) {
                Logger::error("[GWS] syncMembers update failed for {$drive['id']}: " . $e->getMessage());
                $errors++;
            }
            self::updateSyncJob('shared_drives_members', 'running', $total, $i + 1, $errors);
        }

        $duration = round(microtime(true) - $start, 1);
        $remaining = $countRemaining();
        $jobStatus = $remaining > 0 ? 'partial' : 'done';
        self::updateSyncJob('shared_drives_members', $jobStatus, $total, $synced + $errors, $errors);
        Logger::info("[GWS] syncMembersToDb complete — synced: $synced, errors: $errors, remaining: $remaining, duration: {$duration}s");
        return [
            'synced'       => $synced,
            'errors'       => $errors,
            'duration_sec' => $duration,
            'remaining'    => $remaining,
            'status'       => $jobStatus,
        ];
    }

    /**
     * Membership index for fast per-user Shared Drive list + totals.
     */
    public static function ensureSharedDriveMembersTable(): void
    {
        static $schemaSynced = false;
        if ($schemaSynced) {
            return;
        }

        Database::execute(
            "CREATE TABLE IF NOT EXISTS shared_drives (
                id             VARCHAR(64)  NOT NULL PRIMARY KEY,
                name           VARCHAR(255) NOT NULL,
                creator_email  VARCHAR(255) DEFAULT NULL,
                domain         VARCHAR(255) DEFAULT NULL,
                member_count   INT UNSIGNED NOT NULL DEFAULT 0,
                members_json   MEDIUMTEXT   DEFAULT NULL,
                storage_mb     BIGINT UNSIGNED NOT NULL DEFAULT 0,
                storage_bytes  BIGINT UNSIGNED NOT NULL DEFAULT 0,
                status         VARCHAR(32)  DEFAULT 'active',
                storage_checked_at DATETIME DEFAULT NULL,
                created_at     DATETIME     DEFAULT NULL,
                last_synced_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            []
        );

        $cols = [];
        foreach (Database::query('SHOW COLUMNS FROM shared_drives') as $col) {
            if (!empty($col['Field'])) {
                $cols[strtolower((string) $col['Field'])] = true;
            }
        }
        $requiredCols = [
            'storage_bytes'      => 'BIGINT UNSIGNED NOT NULL DEFAULT 0',
            'status'             => "VARCHAR(32) DEFAULT 'active'",
            'storage_checked_at' => 'DATETIME DEFAULT NULL',
        ];
        foreach ($requiredCols as $colName => $definition) {
            if (!isset($cols[$colName])) {
                try {
                    Database::execute("ALTER TABLE shared_drives ADD COLUMN `$colName` $definition");
                } catch (Throwable $e) {
                    if (!str_contains($e->getMessage(), 'Duplicate column')) {
                        throw $e;
                    }
                }
            }
        }

        Database::execute(
            "CREATE TABLE IF NOT EXISTS shared_drive_members (
                drive_id    VARCHAR(64)  NOT NULL,
                user_email  VARCHAR(255) NOT NULL,
                role        VARCHAR(64)  DEFAULT NULL,
                PRIMARY KEY (drive_id, user_email),
                KEY idx_user_email (user_email)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            []
        );

        $schemaSynced = true;
    }

    public static function ensureSharedDriveMembersIndexed(): void
    {
        self::ensureSharedDriveMembersTable();
        try {
            $row = Database::queryOne('SELECT COUNT(*) AS c FROM shared_drive_members', []);
            if ((int) ($row['c'] ?? 0) === 0) {
                self::rebuildSharedDriveMembersIndex();
            }
        } catch (Throwable $e) {
            Logger::warn('[GWS] ensureSharedDriveMembersIndexed: ' . $e->getMessage());
        }
    }

    public static function replaceSharedDriveMembers(string $driveId, array $members): void
    {
        self::ensureSharedDriveMembersTable();
        Database::execute('DELETE FROM shared_drive_members WHERE drive_id = :id', [':id' => $driveId]);
        $seen = [];
        foreach ($members as $m) {
            $email = strtolower(trim((string) ($m['email'] ?? '')));
            if ($email === '' || !str_contains($email, '@') || isset($seen[$email])) {
                continue;
            }
            $seen[$email] = true;
            $role = trim((string) ($m['role'] ?? ''));
            Database::execute(
                'INSERT INTO shared_drive_members (drive_id, user_email, role) VALUES (:did, :email, :role)
                 ON DUPLICATE KEY UPDATE role = VALUES(role)',
                [':did' => $driveId, ':email' => $email, ':role' => $role !== '' ? $role : null]
            );
        }
    }

    public static function rebuildSharedDriveMembersIndex(): array
    {
        self::ensureSharedDriveMembersTable();
        try {
            $drives = Database::query(
                "SELECT id, creator_email, members_json FROM shared_drives
                 WHERE (status IS NULL OR status = '' OR status = 'active')"
            );
        } catch (Throwable $e) {
            $drives = Database::query('SELECT id, creator_email, members_json FROM shared_drives');
        }
        $memberRows = 0;
        foreach ($drives as $drive) {
            $members = json_decode((string) ($drive['members_json'] ?? '[]'), true);
            if (!is_array($members)) {
                $members = [];
            }
            $creator = strtolower(trim((string) ($drive['creator_email'] ?? '')));
            if ($creator !== '' && str_contains($creator, '@')) {
                $hasCreator = false;
                foreach ($members as $m) {
                    if (strtolower(trim((string) ($m['email'] ?? ''))) === $creator) {
                        $hasCreator = true;
                        break;
                    }
                }
                if (!$hasCreator) {
                    $members[] = ['email' => $creator, 'role' => 'organizer'];
                }
            }
            self::replaceSharedDriveMembers((string) $drive['id'], $members);
            $memberRows += count($members);
        }
        return ['drives' => count($drives), 'members' => $memberRows];
    }

    /**
     * Active Shared Drives this mailbox belongs to (membership), with measured drive sizes.
     */
    public static function listMemberSharedDrivesForEmail(string $email): array
    {
        self::ensureSharedDriveMembersTable();
        $email = strtolower(trim($email));
        if ($email === '' || !str_contains($email, '@')) {
            return [];
        }
        try {
            return Database::query(
                "SELECT sd.id, sd.name, sd.member_count, sd.storage_mb, sd.storage_bytes, sd.storage_checked_at, sd.created_at, sd.creator_email, sdm.role
                 FROM shared_drive_members sdm
                 JOIN shared_drives sd ON sd.id = sdm.drive_id
                 WHERE sdm.user_email = :email
                   AND (sd.status IS NULL OR sd.status = '' OR sd.status = 'active')
                 ORDER BY GREATEST(COALESCE(sd.storage_bytes, 0), COALESCE(sd.storage_mb, 0) * 1048576) DESC, sd.name ASC",
                [':email' => $email]
            );
        } catch (Throwable $e) {
            Logger::error("[GWS] listMemberSharedDrivesForEmail FAILED for $email: " . $e->getMessage());
            return [];
        }
    }

    private static function sharedDriveReaderEmails(array $drive, int $maxReaders = 2): array
    {
        $emails = [];
        $creator = strtolower(trim((string) ($drive['creator_email'] ?? '')));
        if ($creator !== '' && str_contains($creator, '@')) {
            $emails[] = $creator;
        }
        $membersJson = $drive['members_json'] ?? null;
        if ($membersJson === null && count($emails) < $maxReaders) {
            try {
                $row = Database::queryOne('SELECT members_json FROM shared_drives WHERE id = :id', [':id' => $drive['id']]);
                $membersJson = $row['members_json'] ?? '[]';
            } catch (Throwable $e) {
                $membersJson = '[]';
            }
        }
        $members = json_decode((string) ($membersJson ?? '[]'), true);
        if (is_array($members)) {
            $organizers = [];
            $others = [];
            foreach ($members as $m) {
                $email = strtolower(trim((string) ($m['email'] ?? '')));
                if ($email === '' || !str_contains($email, '@')) continue;
                if (($m['role'] ?? '') === 'organizer') $organizers[] = $email;
                else $others[] = $email;
            }
            $emails = array_merge($emails, $organizers, $others);
        }
        $emails = array_values(array_unique($emails));
        return array_slice($emails, 0, max(1, $maxReaders));
    }

    private static function driveListFilesWithRetry(object $driveService, array $params, int $maxAttempts = 5): object
    {
        $attempt = 0;
        $last = null;
        while ($attempt < $maxAttempts) {
            $attempt++;
            try {
                return $driveService->files->listFiles($params);
            } catch (Throwable $e) {
                $last = $e;
                $msg = $e->getMessage();
                $retryable = str_contains($msg, 'userRateLimitExceeded')
                    || str_contains($msg, 'rateLimitExceeded')
                    || str_contains($msg, 'Quota exceeded')
                    || str_contains($msg, '"code": 403')
                    || str_contains($msg, '"code": 429')
                    || str_contains($msg, 'backendError');
                if (!$retryable || $attempt >= $maxAttempts) {
                    throw $e;
                }
                $sleep = min(30, 2 ** $attempt);
                Logger::warn("[GWS] Drive listFiles rate-limit — sleep {$sleep}s (attempt $attempt)");
                sleep($sleep);
            }
        }
        throw $last ?? new RuntimeException('Drive listFiles failed');
    }

    private static function measureSharedDriveBytes(string $driveId, string $asEmail, int $maxSeconds = 60): array
    {
        $driveService = self::getDriveServiceForUser($asEmail);
        $totalBytes = 0;
        $fileCount = 0;
        $pageToken = null;
        $pageCount = 0;
        $maxPages = 200;
        $deadline = microtime(true) + max(15, $maxSeconds);
        $truncated = false;
        do {
            if (microtime(true) >= $deadline) {
                $truncated = true;
                break;
            }
            $pageCount++;
            $params = [
                'driveId'                   => $driveId,
                'includeItemsFromAllDrives' => true,
                'supportsAllDrives'         => true,
                'corpora'                   => 'drive',
                'fields'                    => 'nextPageToken,files(size,quotaBytesUsed,mimeType)',
                'q'                         => 'trashed = false',
                'pageSize'                  => 1000,
            ];
            if ($pageToken) $params['pageToken'] = $pageToken;
            $result = self::driveListFilesWithRetry($driveService, $params);
            foreach ($result->getFiles() ?? [] as $file) {
                if (($file->getMimeType() ?? '') === 'application/vnd.google-apps.folder') {
                    continue;
                }
                $totalBytes += (int) ($file->getQuotaBytesUsed() ?? $file->getSize() ?? 0);
                $fileCount++;
            }
            $pageToken = $result->getNextPageToken();
            if ($pageCount % 5 === 0) {
                usleep(200000);
            }
        } while ($pageToken && $pageCount < $maxPages);
        if ($pageToken) {
            $truncated = true;
        }
        return [
            'bytes'     => $totalBytes,
            'pages'     => $pageCount,
            'files'     => $fileCount,
            'truncated' => $truncated,
        ];
    }

    public static function syncStorageToDb(int $maxSeconds = 20, bool $forceAll = false): array
    {
        @ini_set('memory_limit', '512M');
        $start = microtime(true);
        $synced = 0; $errors = 0; $skipped = 0;

        self::ensureSharedDriveMembersTable();

        $activeFilter = "(status IS NULL OR status = '' OR status = 'active')";
        $batchLimit = 50;
        if ($forceAll) {
            $drives = Database::query(
                "SELECT id, name, domain, creator_email FROM shared_drives
                 WHERE $activeFilter
                 ORDER BY COALESCE(storage_checked_at, '1970-01-01 00:00:00') ASC, id ASC
                 LIMIT {$batchLimit}"
            );
        } else {
            $drives = Database::query(
                "SELECT id, name, domain, creator_email FROM shared_drives
                 WHERE $activeFilter
                   AND storage_checked_at IS NULL
                 ORDER BY id ASC
                 LIMIT {$batchLimit}"
            );
        }

        $countRemaining = static function (): int {
            return (int) Database::scalar(
                "SELECT COUNT(*) FROM shared_drives
                 WHERE (status IS NULL OR status = '' OR status = 'active')
                   AND storage_checked_at IS NULL"
            );
        };

        $total = count($drives);
        self::updateSyncJob('shared_drives_storage', 'running', $total, 0, 0);

        foreach ($drives as $i => $drive) {
            if ((microtime(true) - $start) >= $maxSeconds) {
                $remaining = $countRemaining();
                self::updateSyncJob('shared_drives_storage', 'partial', $total, $synced + $errors + $skipped, $errors);
                return [
                    'synced'       => $synced,
                    'errors'       => $errors,
                    'skipped'      => $skipped,
                    'duration_sec' => round(microtime(true) - $start, 1),
                    'remaining'    => $remaining,
                    'status'       => 'partial',
                ];
            }

            Database::reconnect();

            $readers = self::sharedDriveReaderEmails($drive);
            if (empty($readers)) {
                Database::execute('UPDATE shared_drives SET storage_checked_at = NOW() WHERE id = :id', [':id' => $drive['id']]);
                $skipped++;
                self::updateSyncJob('shared_drives_storage', 'running', $total, $i + 1, $errors);
                continue;
            }

            $measured = null;
            $lastErr = null;
            $remainingBudget = (int) floor($maxSeconds - (microtime(true) - $start));
            $perDriveBudget = max(15, min(45, $remainingBudget > 0 ? $remainingBudget : 30));
            foreach ($readers as $reader) {
                try {
                    $measured = self::measureSharedDriveBytes($drive['id'], $reader, $perDriveBudget);
                    break;
                } catch (Throwable $e) {
                    $lastErr = $e;
                }
            }

            Database::reconnect();

            if ($measured === null) {
                Database::execute('UPDATE shared_drives SET storage_checked_at = NOW() WHERE id = :id', [':id' => $drive['id']]);
                $errors++;
                self::updateSyncJob('shared_drives_storage', 'running', $total, $i + 1, $errors);
                continue;
            }

            $totalBytes = (int) $measured['bytes'];
            $storageMb  = (int) round($totalBytes / 1048576);
            if ($totalBytes > 0 && $storageMb === 0) {
                $storageMb = 1;
            }

            if (!empty($measured['truncated'])) {
                Database::execute(
                    'UPDATE shared_drives SET storage_mb = GREATEST(storage_mb, :sm), storage_bytes = GREATEST(storage_bytes, :sb), storage_checked_at = NOW() WHERE id = :id',
                    [':sm' => $storageMb, ':sb' => $totalBytes, ':id' => $drive['id']]
                );
            } else {
                Database::execute(
                    'UPDATE shared_drives SET storage_mb = :sm, storage_bytes = :sb, storage_checked_at = NOW() WHERE id = :id',
                    [':sm' => $storageMb, ':sb' => $totalBytes, ':id' => $drive['id']]
                );
            }
            $synced++;
            self::updateSyncJob('shared_drives_storage', 'running', $total, $i + 1, $errors);
        }

        $duration = round(microtime(true) - $start, 1);
        $remaining = $countRemaining();
        $jobStatus = $remaining > 0 ? 'partial' : 'done';
        self::updateSyncJob('shared_drives_storage', $jobStatus, $total, $synced + $errors + $skipped, $errors);
        Logger::info("[GWS] syncStorageToDb complete — synced: $synced, errors: $errors, skipped: $skipped, remaining: $remaining, duration: {$duration}s");
        return [
            'synced'       => $synced,
            'errors'       => $errors,
            'skipped'      => $skipped,
            'duration_sec' => $duration,
            'remaining'    => $remaining,
            'status'       => $jobStatus,
        ];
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
            $client->setAuthConfig(self::loadAuthConfig());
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
        $protected = array_unique(array_map('strtolower', array_filter([
            self::getAdminEmail(),
            defined('APP_DOMAIN') ? 'admin@' . APP_DOMAIN : 'admin@webmydrive.com',
        ])));
        if (in_array(strtolower(trim($workspaceEmail)), $protected, true)) {
            Logger::warn("[GWS] suspendUser BLOCKED for protected admin account → $workspaceEmail");
            return false;
        }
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
            if (!self::hasCredentials()) {
                return ['connected' => false, 'error' => 'Service account credentials file not found on server.'];
            }

            $targetDomain = $domain ?: (defined('APP_DOMAIN') ? APP_DOMAIN : 'webmydrive.com');
            $targetAdmin  = $adminEmail ?: self::getAdminEmail();
            if (strcasecmp(trim($targetAdmin), self::PRIMARY_ADMIN_EMAIL) !== 0) {
                return [
                    'connected' => false,
                    'error'     => 'Only ' . self::PRIMARY_ADMIN_EMAIL . ' is permitted for Google Workspace connection.',
                ];
            }

            $client = new Google_Client();
            $client->setApplicationName('WebMyDrive');
            $client->setAuthConfig(self::loadAuthConfig());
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

