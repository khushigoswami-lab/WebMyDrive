<?php
/**
 * ConfigService — Mirrors src/services/ConfigService.ts
 *
 * Reads/writes typed config from the AdminConfig table (key/value JSON store).
 * Provides defaults for: GLOBAL_PLAN_SETTINGS, USER_REFERRAL_SETTINGS,
 *                         DISTRIBUTOR_SETTINGS, WALLET_SETTINGS
 */

declare(strict_types=1);

class ConfigService
{
    // ── Defaults (mirror TypeScript DEFAULT_* constants) ─────────────────────

    public static function defaultGlobalPlanConfig(): array
    {
        return [
            'priceINR' => 499,
            'storageGB' => 500,
            'validityMonths' => 1,
            'referralCreditRate' => 0.05,
            'distributorCreditRate' => 0.10,
            'customerDiscountRate' => 0.025,
        ];
    }

    public static function defaultUserReferralConfig(): array
    {
        return [
            'planDiscountSlabs' => [
                'Basic'           => ['referredDiscount' => 0.10,  'referrerCredit' => 0.05],
                'Professional'    => ['referredDiscount' => 0.20,  'referrerCredit' => 0.05],
                'Premium'         => ['referredDiscount' => 0.40,  'referrerCredit' => 0.075],
                'Enterprise'      => ['referredDiscount' => 0.40,  'referrerCredit' => 0.075],
                'Enterprise Plus' => ['referredDiscount' => 0.10,  'referrerCredit' => 0.10],
            ],
            // Level-2 (upline): when B refers C, A (who referred B) gets this % of C's order
            'level2CreditRate' => 0.01,
            'level2Enabled' => true,
            'paidAdsDiscountRate' => 0.20,
            'creditExpiryMonths' => 24,
            'nudgeThreshold' => 5,
            'allowNewReferrals' => true,
            'disableReferralsFromDate' => null,
            'existingReferralsOnDisable' => 'CONTINUE_DECAY',
        ];
    }

    public static function defaultDistributorConfig(): array
    {
        return [
            'tiers' => [
                ['name' => 'Starter',  'newOrdersThreshold' => 0,      'renewalThreshold' => 0,      'rate' => 0],
                ['name' => 'Silver',   'newOrdersThreshold' => 50000,   'renewalThreshold' => 30000,  'rate' => 0.10],
                ['name' => 'Gold',     'newOrdersThreshold' => 100000,  'renewalThreshold' => 75000,  'rate' => 0.15],
                ['name' => 'Platinum', 'newOrdersThreshold' => 200000,  'renewalThreshold' => 150000, 'rate' => 0.20],
            ],
            'allowNewSignups' => true,
            'disableProgramFromDate' => null,
            'existingOnDisable' => 'CONTINUE',
            'promoDiscounts' => [
                'Basic'           => 10,
                'Professional'    => 20,
                'Premium'         => 40,
                'Enterprise'      => 40,
                'Enterprise Plus' => 10,
            ],
            'referrerCredits' => [
                'Basic'           => 5,
                'Professional'    => 5,
                'Premium'         => 7.5,
                'Enterprise'      => 7.5,
                'Enterprise Plus' => 10,
            ],
            'payoutConfig' => [
                'tdsEnabled'      => false,
                'tdsRate'         => 10,
                'minPayoutAmount' => 500,
            ],
        ];
    }

    public static function defaultWalletConfig(): array
    {
        return [
            'distributorMinBalance' => 0,
            'payoutThreshold' => 500,
            'deactivationWalletForfeit' => true,
        ];
    }

    public static function defaultPortalUiConfig(): array
    {
        return [
            'accounts' => [
                'showInvoiceKpiStrip'    => true,
                'showNeedsAttachFilter'  => true,
                'showSourceFilter'       => true,
                'showStorageColumn'      => true,
                'showPlanRenewalColumn'  => true,
                'showSharedDrivesColumn' => true,
                'showInvoicesColumn'     => true,
                'showFollowupColumn'     => false,
                'showStatusColumn'       => true,
                'showFollowupToggleBtn'  => true,
                'accountClickAction'     => 'invoices', // 'invoices' | 'portal' | 'edit' | 'none'
                'pageSize'               => 20,
            ],
            'invoices' => [
                'showKpiCards'            => true,
                'defaultGroupByRenewal'   => false,
                'customerClickOpensModal' => true,
                'confirmBeforeDelete'     => true,
            ],
            'transactionsModal' => [
                'showKpiCards'          => true,
                'defaultGroupByRenewal' => true,
                'confirmBeforeDelete'   => true,
            ],
        ];
    }

    public static function defaultPlatformConfig(): array
    {
        return [
            'general' => [
                'siteName'     => 'WebMyDrive',
                'supportEmail' => 'support@webmydrive.com',
                'currency'     => 'INR',
                'locale'       => 'en-IN',
            ],
            'features' => [
                'REFERRAL_SYSTEM'     => true,
                'DISTRIBUTOR_PORTAL'  => true,
                'WALLET_PAYOUTS'      => false,
                'GOOGLE_PROVISIONING' => true,
                'MAINTENANCE_MODE'    => false,
            ],
            'gateways' => [
                'activeGateway' => 'primary',
                'primary'       => 'Zoho Payments',
                'primaryStatus' => 'online',
            ],
            'limits' => [
                'sleepInterval'          => 500,
                'burstLimit'             => 300,
                'syncConcurrency'        => 1,
                'availabilityCheckLimit' => 5,
            ],
        ];
    }

    /**
     * Returns ['referredDiscount' => float, 'referrerCredit' => float] for a plan name.
     * Falls back to global referredDiscountRate / referrerCreditRate if plan not in slabs.
     */
    public static function getPlanReferralSlab(string $planName): array
    {
        $config = self::getUserReferralConfig();
        $slabs  = $config['planDiscountSlabs'] ?? [];
        // Normalise full plan name to short key: "Cloud Storage - Premium" → "Premium"
        $shortName = trim((string) preg_replace('/^Cloud Storage\s*[-–]\s*/i', '', $planName));
        $key = isset($slabs[$planName]) ? $planName : (isset($slabs[$shortName]) ? $shortName : null);
        if ($key !== null) {
            return [
                'referredDiscount' => (float) $slabs[$key]['referredDiscount'],
                'referrerCredit'   => (float) $slabs[$key]['referrerCredit'],
            ];
        }
        return [
            'referredDiscount' => (float) ($config['referredDiscountRate'] ?? 0.10),
            'referrerCredit'   => (float) ($config['referrerCreditRate']   ?? 0.05),
        ];
    }

    // ── Read ──────────────────────────────────────────────────────────────────

    public static function getConfig(string $key, array $default): array
    {
        $row = Database::queryOne(
            'SELECT value FROM "AdminConfig" WHERE `key` = :key',
            [':key' => $key]
        );
        if (!$row) {
            // Persist default immediately so DB is always the source of truth
            self::setConfig($key, $default);
            return $default;
        }
        $parsed = json_decode($row['value'], true);
        return is_array($parsed) ? $parsed : $default;
    }

    public static function getGlobalPlanConfig(): array
    {
        return self::getConfig('GLOBAL_PLAN_SETTINGS', self::defaultGlobalPlanConfig());
    }

    public static function getUserReferralConfig(): array
    {
        return self::getConfig('USER_REFERRAL_SETTINGS', self::defaultUserReferralConfig());
    }

    public static function getDistributorConfig(): array
    {
        return self::getConfig('DISTRIBUTOR_SETTINGS', self::defaultDistributorConfig());
    }

    public static function getWalletConfig(): array
    {
        return self::getConfig('WALLET_SETTINGS', self::defaultWalletConfig());
    }

    public static function getPortalUiConfig(): array
    {
        $defaults = self::defaultPortalUiConfig();
        $stored   = self::getConfig('PORTAL_UI_SETTINGS', $defaults);
        foreach ($defaults as $section => $sectionDefaults) {
            if (is_array($sectionDefaults)) {
                $stored[$section] = array_merge(
                    $sectionDefaults,
                    is_array($stored[$section] ?? null) ? $stored[$section] : []
                );
            }
        }
        return $stored;
    }

    public static function getPlatformConfig(): array
    {
        $defaults = self::defaultPlatformConfig();
        $stored   = self::getConfig('PLATFORM_SETTINGS', $defaults);
        foreach ($defaults as $section => $sectionDefaults) {
            if (is_array($sectionDefaults)) {
                $stored[$section] = array_merge(
                    $sectionDefaults,
                    is_array($stored[$section] ?? null) ? $stored[$section] : []
                );
            }
        }
        return $stored;
    }

    public static function defaultRolePermissions(): array
    {
        return [
            'ADMIN' => [
                'dashboard'               => 'full',
                'users'                   => 'limited',
                'googleUsers'             => 'limited',
                'plans'                   => 'read',
                'orders'                  => 'read',
                'referralEngine'          => 'read',
                'vouchers'                => 'full',
                'distributors'            => 'limited',
                'distributorApplications' => 'full',
                'distributorPayouts'      => 'full',
                'importUsers'             => 'limited',
                'assignDistributor'       => 'full',
                'auditLogs'               => 'read',
                'settings'                => 'none',
                'changePlan'              => 'full',
                'renewals'                => 'full',
                'invoices'                => 'full',
            ],
        ];
    }

    public static function getRolePermissions(): array
    {
        $defaults = self::defaultRolePermissions();
        $stored   = self::getConfig('ROLE_PERMISSIONS', $defaults);
        if (isset($defaults['ADMIN']) && is_array($stored['ADMIN'] ?? null)) {
            $stored['ADMIN'] = array_merge($defaults['ADMIN'], $stored['ADMIN']);
        } elseif (!isset($stored['ADMIN']) && isset($defaults['ADMIN'])) {
            $stored['ADMIN'] = $defaults['ADMIN'];
        }
        return $stored;
    }

    public static function defaultUserRightsConfig(): array
    {
        return [
            // User Operations (from Admin Users dropdown)
            'canEditProfile'               => true,
            'canRenameId'                  => true,
            'canManageAliases'             => true,
            'canSetNewPassword'            => true,
            'canGenerateResetLink'         => true,
            'canManage2FABackupCodes'      => true,
            'canDriveBinRecovery'          => true,
            'canManageSendAs'              => true,
            'canManageSharedDrives'        => true,
            'canSuspendUser'               => true,
            'canForceLogout'               => true,
            'canDeleteUser'                => true,

            // Google Workspace Master & Granular Rights (Superadmin-controlled)
            'googleWorkspaceMasterEnabled' => true,
            'canCreateGoogleUser'          => true,
            'canDeleteGoogleUser'          => true,
            'canSuspendGoogleUser'         => true,
            'canMoveGoogleOrgUnit'         => true,
            'canSyncGoogleWorkspace'       => true,
            'canManageGoogleForwarding'    => true,
            'canConfigureGoogleConnection' => true,

            // Self-Service & Portal Privileges
            'canManage2FA'            => true,
            'canChangePassword'       => true,
            'canManageSessions'       => true,
            'canManageForwarding'     => true,
            'canRefreshStorage'       => true,
            'canAccessWorkspaceApps'  => true,
            'canAccessDriveShortcuts' => true,
            'canManageDomainUsers'    => true,
            'canAccessReferrals'      => true,
            'canEarnCommissions'      => true,

            // Billing & Invoices
            'canAttachInvoices'       => true,
        ];
    }

    public static function getUserRightsConfig(): array
    {
        return self::getConfig('USER_RIGHTS_SETTINGS', self::defaultUserRightsConfig());
    }

    /**
     * All Google Workspace operational rights controlled by the master GWS toggle.
     *
     * @return string[]
     */
    public static function googleWorkspaceRightKeys(): array
    {
        return [
            'canCreateGoogleUser',
            'canDeleteGoogleUser',
            'canSuspendGoogleUser',
            'canRenameId',
            'canManageAliases',
            'canSetNewPassword',
            'canGenerateResetLink',
            'canManage2FABackupCodes',
            'canForceLogout',
            'canDriveBinRecovery',
            'canManageSendAs',
            'canManageSharedDrives',
            'canMoveGoogleOrgUnit',
            'canSyncGoogleWorkspace',
            'canManageGoogleForwarding',
            'canConfigureGoogleConnection',
        ];
    }

    /**
     * All admin permission module keys.
     *
     * @return string[]
     */
    public static function allAdminModules(): array
    {
        return [
            'dashboard',
            'users',
            'googleUsers',
            'plans',
            'orders',
            'invoices',
            'referralEngine',
            'vouchers',
            'distributors',
            'distributorApplications',
            'distributorPayouts',
            'importUsers',
            'assignDistributor',
            'auditLogs',
            'settings',
            'changePlan',
            'renewals',
        ];
    }

    public static function viewOnlyPermissions(?array $allowedModules = null): array
    {
        $allModules = self::allAdminModules();
        if ($allowedModules === null) {
            $perms = [];
            foreach ($allModules as $module) {
                $perms[$module] = ($module === 'settings') ? 'none' : 'read';
            }
            return $perms;
        }

        $allowedSet = [];
        foreach ($allowedModules as $module) {
            if (is_string($module) || is_int($module)) {
                $key = trim((string) $module);
                if ($key !== '') {
                    $allowedSet[$key] = true;
                }
            }
        }

        $perms = [];
        foreach ($allModules as $module) {
            $perms[$module] = isset($allowedSet[$module]) ? 'read' : 'none';
        }
        return $perms;
    }

    public static function viewOnlyRights(bool $portalOnly = true, ?string $expiresAt = null): array
    {
        $rights = [];
        foreach (array_keys(self::defaultUserRightsConfig()) as $key) {
            $rights[$key] = false;
        }
        $rights['canAttachInvoices'] = false;
        $rights['viewOnly']          = true;
        $rights['portalOnly']        = $portalOnly;
        if ($expiresAt !== null && trim($expiresAt) !== '') {
            $rights['expiresAt'] = trim($expiresAt);
        }
        return $rights;
    }

    public static function getEffectiveUserRights(?int $userId = null, string $role = 'USER'): array
    {
        if (strtoupper($role) === 'SUPERADMIN') {
            $all = self::defaultUserRightsConfig();
            foreach ($all as $k => $v) {
                $all[$k] = true;
            }
            return $all;
        }

        $base = array_merge(self::defaultUserRightsConfig(), self::getUserRightsConfig());
        $resolved = $base;
        $customRights = null;

        if ($userId) {
            $u = Database::queryOne('SELECT rights FROM `User` WHERE id = :id', [':id' => $userId]);
            if ($u && !empty($u['rights'])) {
                $decoded = json_decode($u['rights'], true);
                if (is_array($decoded)) {
                    $customRights = $decoded;
                    $resolved = array_merge($base, $decoded);
                }
            }
        }

        // Preserve metadata keys (viewOnly, portalOnly, expiresAt) and enforce read-only capability lockdown
        if (!empty($resolved['viewOnly'])) {
            foreach (array_keys(self::defaultUserRightsConfig()) as $capKey) {
                $resolved[$capKey] = false;
            }
            $resolved['viewOnly'] = true;
            if (is_array($customRights) && array_key_exists('canAttachInvoices', $customRights)) {
                $resolved['canAttachInvoices'] = (bool) $customRights['canAttachInvoices'];
            }
            return $resolved;
        }

        // If Superadmin disabled Google Workspace globally or for this admin, lock all GWS rights
        if (empty($base['googleWorkspaceMasterEnabled']) || empty($resolved['googleWorkspaceMasterEnabled'])) {
            $resolved['googleWorkspaceMasterEnabled'] = false;
            foreach (self::googleWorkspaceRightKeys() as $gwsKey) {
                $resolved[$gwsKey] = false;
            }
        }

        return $resolved;
    }

    public static function isReadOnlyAdmin(int $userId, string $role): bool
    {
        if (strtoupper($role) !== 'ADMIN') {
            return false;
        }

        $effRights = self::getEffectiveUserRights($userId > 0 ? $userId : null, $role);
        if (!empty($effRights['viewOnly'])) {
            return true;
        }

        $effPerms = self::getEffectiveRolePermissions($userId > 0 ? $userId : null, $role);
        if (empty($effPerms)) {
            return false;
        }
        foreach ($effPerms as $perm) {
            $p = strtolower((string) $perm);
            if ($p !== 'none' && $p !== 'read') {
                return false;
            }
        }

        $operationalKeys = [
            'canEditProfile',
            'canRenameId',
            'canManageAliases',
            'canSetNewPassword',
            'canGenerateResetLink',
            'canManage2FABackupCodes',
            'canDriveBinRecovery',
            'canManageSendAs',
            'canManageSharedDrives',
            'canSuspendUser',
            'canForceLogout',
            'canDeleteUser',
            'googleWorkspaceMasterEnabled',
            'canCreateGoogleUser',
            'canDeleteGoogleUser',
            'canSuspendGoogleUser',
            'canMoveGoogleOrgUnit',
            'canSyncGoogleWorkspace',
            'canManageGoogleForwarding',
            'canConfigureGoogleConnection',
            'canManageDomainUsers',
        ];
        foreach ($operationalKeys as $key) {
            if (!empty($effRights[$key])) {
                return false;
            }
        }

        return true;
    }

    public static function getEffectiveRolePermissions(?int $userId = null, string $role = 'ADMIN'): array
    {
        $upperRole = strtoupper($role);
        if ($upperRole === 'SUPERADMIN') {
            $res = [];
            foreach (self::allAdminModules() as $m) {
                $res[$m] = 'full';
            }
            return $res;
        }

        $rolePerms = self::getRolePermissions();
        $adminPerms = $rolePerms['ADMIN'] ?? self::defaultRolePermissions()['ADMIN'];
        $effective = $adminPerms;
        $isViewOnly = false;

        if ($userId) {
            $u = Database::queryOne('SELECT rights, permissions FROM `User` WHERE id = :id', [':id' => $userId]);
            if ($u) {
                if (!empty($u['permissions'])) {
                    $decoded = json_decode((string) $u['permissions'], true);
                    if (is_array($decoded)) {
                        $effective = array_merge($adminPerms, $decoded);
                    }
                }
                if (!empty($u['rights'])) {
                    $decodedRights = json_decode((string) $u['rights'], true);
                    if (is_array($decodedRights) && !empty($decodedRights['viewOnly'])) {
                        $isViewOnly = true;
                    }
                }
            }
        }

        if ($upperRole === 'ADMIN' && $isViewOnly) {
            foreach ($effective as $mod => $level) {
                $lvl = strtolower((string) $level);
                if ($lvl === 'full' || $lvl === 'limited') {
                    $effective[$mod] = 'read';
                } elseif ($lvl === 'none') {
                    $effective[$mod] = 'none';
                }
            }
        }

        return $effective;
    }

    // ── Write ─────────────────────────────────────────────────────────────────

    public static function setConfig(string $key, array $value): void
    {
        $json = json_encode($value, JSON_PRESERVE_ZERO_FRACTION);
        $now = date('Y-m-d H:i:s');

        // MySQL UPSERT
        Database::execute(
            'INSERT INTO "AdminConfig" (`key`, value, updatedAt)
             VALUES (:key, :value, :now)
             ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = VALUES(updatedAt)',
            [':key' => $key, ':value' => $json, ':now' => $now]
        );
    }

    public static function defaultRenewalWhatsappTemplates(): array
    {
        $t1t2Body = "Hi {{firstName}},\n\n"
            . "A friendly reminder that your WebMyDrive subscription is due for renewal in *{{daysLeft}} days*:\n\n"
            . "• Email ID: {{email}}\n"
            . "• Plan: *{{plan}}*\n"
            . "• Current Storage (Including Shared Drives): {{storageUsed}} out of {{storageLimit}}\n"
            . "• Renewal: {{days}}\n"
            . "• Expiry Date: *{{renewalDate}}*\n\n"
            . "*Renew Online:* {{renewLink}}\n\n"
            . "Need Help? Call / Whatsapp us on {{supportDetails}}";

        $t3t4Body = "Hi {{firstName}},\n\n"
            . "Your WebMyDrive subscription is due for renewal in *{{daysLeft}} days*.\n\n"
            . "• Email ID: {{email}}\n"
            . "• Plan: *{{plan}}*\n"
            . "• Current Storage (Including Shared Drives): {{storageUsed}} out of {{storageLimit}}\n"
            . "• Renewal: {{days}}\n"
            . "• Expiry Date: *{{renewalDate}}*\n\n"
            . "⚠️ *Important:* A reactivation fee of *{{reactivationCharges}}* will apply after expiry.\n\n"
            . "*Renew Online:* {{renewLink}}\n\n"
            . "Need Help? Call / WhatsApp us on {{supportDetails}}";

        return [
            [
                'code' => 'T0',
                'label' => 'Account Overview',
                'daysBefore' => 0,
                'body' => "Hi {{firstName}},\n\n"
                    . "We're excited to introduce the *WebMyDrive Customer Portal* — a simpler way to manage your WebMyDrive subscription, all in one place!\n\n"
                    . "*Your Current Subscription:*\n"
                    . "• Email ID: {{email}}\n"
                    . "• Plan: *{{plan}}*\n"
                    . "• Storage Used (My Drive + Shared Drives): {{storageUsed}} out of {{storageLimit}}\n"
                    . "• Expiry Date: *{{renewalDate}}*\n\n"
                    . "*What you can do on the portal:*\n"
                    . "• Track real-time storage usage\n"
                    . "• Renew, upgrade or downgrade your plan\n"
                    . "• View & download GST invoices\n"
                    . "• Refer friends & earn wallet credits\n"
                    . "• Manage your account and subscription\n\n"
                    . "*Login Details:*\n"
                    . "• Username: {{email}}\n"
                    . "• Password: {{passwordInstructions}}\n\n"
                    . "*Login & Explore:* {{loginLink}}\n\n"
                    . "Need help? Call / WhatsApp us on {{supportDetails}}\n\n"
                    . "Thank you for being a part of WebMyDrive!",
            ],
            [
                'code' => 'T1',
                'label' => '30 Days Notice',
                'daysBefore' => 30,
                'body' => $t1t2Body,
            ],
            [
                'code' => 'T2',
                'label' => '15 Days Reminder',
                'daysBefore' => 15,
                'body' => $t1t2Body,
            ],
            [
                'code' => 'T3',
                'label' => '7 Days Reminder',
                'daysBefore' => 7,
                'body' => $t3t4Body,
            ],
            [
                'code' => 'T4',
                'label' => '3 Days Urgent',
                'daysBefore' => 3,
                'body' => $t3t4Body,
            ],
            [
                'code' => 'T5',
                'label' => 'T+1 Reactivation',
                'daysBefore' => -1,
                'body' => "Hi {{firstName}},\n\n"
                    . "Your WebMyDrive subscription has *expired* and requires *reactivation*.\n\n"
                    . "• Email ID: {{email}}\n"
                    . "• Plan: *{{plan}}*\n"
                    . "• Storage Used (My Drive + Shared Drives): {{storageUsed}} out of {{storageLimit}}\n"
                    . "• Expiry Date: {{renewalDate}}\n\n"
                    . "⚠️ *Important:* A reactivation fee of *{{reactivationCharges}}* has been added to your renewal amount.\n\n"
                    . "*Reactivate Online:* {{reactivateLink}}\n\n"
                    . "Need help? Call / WhatsApp us on {{supportDetails}}",
            ],
            [
                'code' => 'T6',
                'label' => 'Successfully Payment',
                'daysBefore' => 0,
                'body' => "Hi {{firstName}},\n\n"
                    . "Your WebMyDrive subscription payment is confirmed. Please find your updated subscription details below:\n\n"
                    . "• Email ID: {{email}}\n"
                    . "• Plan: {{plan}}\n"
                    . "• Storage Used (My Drive + Shared Drives): {{storageUsed}} out of {{storageLimit}}\n"
                    . "• Expiry Date: {{renewalDate}}\n"
                    . "• Amount Paid: ₹{{amountPaid}}\n"
                    . "• Payment Date: {{paymentDate}}\n\n"
                    . "📎 Your GST invoice is attached to this message.\n\n"
                    . "Manage Your Account: {{loginLink}}\n\n"
                    . "Need help? Call / WhatsApp us on {{supportDetails}}\n\n"
                    . "Thank you for choosing WebMyDrive!",
            ],
        ];
    }

    public static function getRenewalWhatsappTemplates(): array
    {
        $cfg = self::getConfig('RENEWAL_WHATSAPP_TEMPLATES', ['templates' => self::defaultRenewalWhatsappTemplates()]);
        $templates = $cfg['templates'] ?? null;
        if (!is_array($templates) || count($templates) === 0) {
            return self::defaultRenewalWhatsappTemplates();
        }
        $defaults = self::defaultRenewalWhatsappTemplates();
        $defaultByCode = [];
        foreach ($defaults as $d) {
            $defaultByCode[$d['code']] = $d;
        }

        $changed = false;
        foreach ($templates as &$t) {
            $rawCode = strtoupper((string) ($t['code'] ?? ''));
            if (strlen($rawCode) === 2 && $rawCode[0] === 'R' && ctype_digit($rawCode[1])) {
                $t['code'] = 'T' . $rawCode[1];
                $changed = true;
            }
        }
        unset($t);

        if ($changed) {
            self::setConfig('RENEWAL_WHATSAPP_TEMPLATES', ['templates' => $templates]);
        }

        // Ensure T0 (Account Overview) exists even when T1-T6 were previously saved
        $hasT0 = false;
        foreach ($templates as $t) {
            if (strtoupper((string) ($t['code'] ?? '')) === 'T0') {
                $hasT0 = true;
                break;
            }
        }
        if (!$hasT0 && isset($defaultByCode['T0'])) {
            array_unshift($templates, $defaultByCode['T0']);
            self::setConfig('RENEWAL_WHATSAPP_TEMPLATES', ['templates' => $templates]);
        }
        return $templates;
    }

    public static function saveRenewalWhatsappTemplates(array $templates): array
    {
        $defaults = self::defaultRenewalWhatsappTemplates();
        $defaultByCode = [];
        foreach ($defaults as $d) {
            $defaultByCode[$d['code']] = $d;
        }

        $clean = [];
        foreach (['T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6'] as $code) {
            $legacyCode = 'R' . substr($code, 1);
            $found = null;
            foreach ($templates as $item) {
                $itemCode = is_array($item) ? strtoupper((string) ($item['code'] ?? '')) : '';
                if ($itemCode === $code || $itemCode === $legacyCode) {
                    $found = $item;
                    break;
                }
            }
            $def = $defaultByCode[$code];
            $label = trim((string) ($found['label'] ?? $def['label']));
            $daysBefore = isset($found['daysBefore']) && is_numeric($found['daysBefore'])
                ? (int) $found['daysBefore']
                : (int) $def['daysBefore'];
            $body = trim((string) ($found['body'] ?? $def['body']));
            $clean[] = [
                'code'       => $code,
                'label'      => $label !== '' ? $label : $def['label'],
                'daysBefore' => $daysBefore,
                'body'       => $body !== '' ? $body : $def['body'],
            ];
        }

        self::setConfig('RENEWAL_WHATSAPP_TEMPLATES', ['templates' => $clean]);
        return $clean;
    }

    public static function isZohoDailyJournalEnabled(): bool
    {
        $cfg = self::getConfig('ZOHO_DAILY_JOURNAL_ENABLED', ['enabled' => true]);
        return (bool) ($cfg['enabled'] ?? true);
    }

    public static function setZohoDailyJournalEnabled(bool $enabled): bool
    {
        self::setConfig('ZOHO_DAILY_JOURNAL_ENABLED', ['enabled' => $enabled]);
        return $enabled;
    }
}
