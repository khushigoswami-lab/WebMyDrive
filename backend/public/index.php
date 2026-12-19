<?php
/**
 * public/index.php — Front Controller (Entry Point)
 *
 * ALL requests to the PHP backend must be routed here via Apache/Nginx rewrite rules.
 *
 * Architecture:
 *   public/          ← only publicly accessible directory (document root)
 *   public/index.php ← this file
 *   config/          ← env, database
 *   helpers/         ← Logger, JwtHelper, Request, Response, Router
 *   middleware/      ← AuthMiddleware
 *   services/        ← business logic
 *   controllers/     ← HTTP handlers
 *   logs/            ← runtime logs (writable)
 *
 * IMPORTANT: Set your web server document root to the `public/` folder.
 *            Apache: DirectoryIndex index.php; with .htaccess below.
 *            Nginx:  try_files $uri /index.php;
 */

declare(strict_types=1);

header("Content-Type: application/json");

// CORS is handled by Response::sendCorsHeaders() after bootstrap.
// Handle preflight early but with proper origin checking.
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    // Bootstrap must load first so CORS config is available
    define('BASE_PATH', dirname(__DIR__));
    require BASE_PATH . '/helpers/Logger.php';
    require BASE_PATH . '/config/env.php';
    require BASE_PATH . '/helpers/Response.php';
    Response::handleOptions();
}
// ── Bootstrap ─────────────────────────────────────────────────────────────────
define('BASE_PATH', dirname(__DIR__));

// Load helpers and config (order matters)
require BASE_PATH . '/helpers/Logger.php';
require BASE_PATH . '/config/env.php';      // defines constants + env()
require BASE_PATH . '/config/database.php'; // Database class
require BASE_PATH . '/helpers/JwtHelper.php';
require BASE_PATH . '/helpers/Request.php';
require BASE_PATH . '/helpers/Response.php';
require BASE_PATH . '/helpers/CsvHelper.php';
require BASE_PATH . '/helpers/Router.php';
require BASE_PATH . '/helpers/InvoicePdfGenerator.php';
require BASE_PATH . '/helpers/ZohoFlowHelper.php';

// Services
require BASE_PATH . '/services/AuditService.php';
require BASE_PATH . '/services/ConfigService.php';
require BASE_PATH . '/services/ReferralLinkService.php';
require BASE_PATH . '/services/ReferralService.php';
require BASE_PATH . '/services/DistributorService.php';
require BASE_PATH . '/services/ZohoPaymentService.php';
require BASE_PATH . '/services/ZohoBooksService.php';
require BASE_PATH . '/services/ZohoCreatorService.php';
require BASE_PATH . '/services/SalesEntryService.php';
require BASE_PATH . '/services/ZohoMandateService.php';
require BASE_PATH . '/services/SubscriptionService.php';
require BASE_PATH . '/services/RenewalPricingService.php';
require BASE_PATH . '/services/GoogleWorkspaceService.php';
require BASE_PATH . '/services/PayoutActionService.php';
require BASE_PATH . '/services/EmailService.php';
require BASE_PATH . '/services/DailySalesReportService.php';
require BASE_PATH . '/services/AiSensyService.php';
require BASE_PATH . '/services/PublicShortLinkService.php';
require BASE_PATH . '/services/WhatsappAutomationService.php';

// Middleware
require BASE_PATH . '/middleware/AuthMiddleware.php';
require BASE_PATH . '/middleware/SubscriptionMiddleware.php';
require BASE_PATH . '/middleware/RateLimiter.php';

// Controllers
require BASE_PATH . '/controllers/AuthController.php';
require BASE_PATH . '/controllers/AdminController.php';
require BASE_PATH . '/controllers/UserController.php';
require BASE_PATH . '/controllers/ReferralController.php';
require BASE_PATH . '/controllers/DistributorController.php';
require BASE_PATH . '/controllers/SubscriptionController.php';
require BASE_PATH . '/controllers/DistributorApplicationController.php';
require BASE_PATH . '/controllers/PaymentController.php';
require BASE_PATH . '/controllers/InternalController.php';
require BASE_PATH . '/controllers/InvoiceController.php';
require BASE_PATH . '/services/QuotationService.php';
require BASE_PATH . '/controllers/QuotationController.php';
require BASE_PATH . '/controllers/WhatsappController.php';

// ── Global error handler ──────────────────────────────────────────────────────
set_exception_handler(function (Throwable $e) {
    Logger::error('[Unhandled] ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['error' => 'Internal Server Error']);
    exit;
});

// ── Build Request ─────────────────────────────────────────────────────────────
$request = new Request();

// ── Build Router ──────────────────────────────────────────────────────────────
$router = new Router($request);

// Helper: auth middleware array (used inline below)
$auth = [[AuthMiddleware::class, 'authenticate']];
$adminOnly = [
    [AuthMiddleware::class, 'authenticate'],
    AuthMiddleware::authorize(['ADMIN', 'SUPERADMIN']),
];
$superAdminOnly = [
    [AuthMiddleware::class, 'authenticate'],
    AuthMiddleware::authorize(['SUPERADMIN']),
];
$managementAccess = AuthMiddleware::managementOnly();

// ── Health ────────────────────────────────────────────────────────────────────
$router->get('/api/health', function (Request $req) {
    Response::json(['status' => 'ok', 'timestamp' => date('c'), 'env' => APP_ENV]);
});

// ── Auth ──────────────────────────────────────────────────────────────────────
$router->post('/api/auth/register', [AuthController::class, 'register'], [RateLimiter::limit('REGISTER', 15, 300)]);
$router->post('/api/auth/login', [AuthController::class, 'login'], [RateLimiter::limit('LOGIN_ATTEMPT', 30, 300)]);
$router->post('/api/auth/google-login', [AuthController::class, 'googleLogin'], [RateLimiter::limit('GOOGLE_LOGIN', 30, 300)]);
$router->get('/api/auth/me', [AuthController::class, 'me'], $auth);
$router->get('/api/auth/verify-reset-token', [AuthController::class, 'verifyResetToken']);
$router->post('/api/auth/forgot-password', [AuthController::class, 'forgotPassword'], [RateLimiter::limit('FORGOT_PASSWORD', 20, 300)]);
$router->post('/api/auth/forgot-otp-request', [AuthController::class, 'forgotOtpRequest'], [RateLimiter::limit('FORGOT_OTP', 10, 300)]);
$router->post('/api/auth/forgot-otp-verify', [AuthController::class, 'forgotOtpVerify'], [RateLimiter::limit('FORGOT_OTP_VERIFY', 15, 300)]);
$router->post('/api/auth/change-password', [AuthController::class, 'changePassword'], $auth);
$router->post('/api/auth/complete-password-reset', [AuthController::class, 'completePasswordReset'], $auth);
$router->post('/api/auth/setup-workspace-password', [AuthController::class, 'setupWorkspacePassword'], $auth);
$router->post('/api/auth/setup-credentials', [AuthController::class, 'setupCredentials'], $auth);
$router->post('/api/auth/setup-webmydrive-id', [AuthController::class, 'setupWmdId'], $auth);
$router->post('/api/auth/activate-lookup', [AuthController::class, 'activateLookup'], [RateLimiter::limit('ACTIVATE_LOOKUP', 20, 300)]);

// ── Admin ─────────────────────────────────────────────────────────────────────
$router->get('/api/admin/config', [AdminController::class, 'getConfig'], $adminOnly);
$router->post('/api/admin/config', [AdminController::class, 'updateConfig'], $adminOnly);
$router->get('/api/admin/kpis', [AdminController::class, 'getKpis'], $adminOnly);
$router->get('/api/admin/revenue-timeline', [AdminController::class, 'getRevenueTimeline'], $adminOnly);
$router->get('/api/admin/users', [AdminController::class, 'getUsers'], $managementAccess);
$router->get('/api/admin/users/:id', [AdminController::class, 'getUser'], $managementAccess);
$router->post('/api/admin/users', [AdminController::class, 'createUser'], $adminOnly);
$router->post('/api/admin/users/:id/reset-password', [AdminController::class, 'resetUserPassword'], $adminOnly);
$router->delete('/api/admin/users/:id', [AdminController::class, 'deleteUser'], $adminOnly);
$router->post('/api/admin/users/:id/adjust-wallet', [AdminController::class, 'adjustWallet'], $adminOnly);
$router->post('/api/admin/users/:id/toggle-status', [AdminController::class, 'toggleUserStatus'], $adminOnly);
$router->post('/api/admin/users/:id/toggle-management-access', [AdminController::class, 'toggleManagementAccess'], $adminOnly);
$router->get('/api/admin/users/:id/rights',                    [AdminController::class, 'getUserRights'],          $adminOnly);
$router->post('/api/admin/users/:id/rights',                   [AdminController::class, 'updateUserRights'],       $superAdminOnly);
$router->put('/api/admin/users/:id',                    [AdminController::class, 'updateUser'],               $managementAccess);
$router->put('/api/admin/users/:id/renewal-date',       [AdminController::class, 'updateUserRenewalDate'],    $managementAccess);
$router->patch('/api/admin/users/:id/rename',           [AdminController::class, 'renameUser'],               $managementAccess);
$router->post('/api/admin/users/:id/change-password',   [AdminController::class, 'changeUserPassword'],       $managementAccess);
$router->post('/api/admin/users/:id/suspend',           [AdminController::class, 'suspendUser'],              $adminOnly);
$router->post('/api/admin/users/:id/unsuspend',         [AdminController::class, 'unsuspendUser'],            $managementAccess);
$router->post('/api/admin/users/:id/force-logout',       [AdminController::class, 'forceLogoutUser'],          $managementAccess);
$router->get('/api/admin/users/:id/aliases',            [AdminController::class, 'getUserAliases'],           $managementAccess);
$router->post('/api/admin/users/:id/aliases',           [AdminController::class, 'createUserAlias'],          $managementAccess);
$router->put('/api/admin/users/:id/aliases/:aliasId',   [AdminController::class, 'updateUserAlias'],          $managementAccess);
$router->delete('/api/admin/users/:id/aliases/:aliasId',[AdminController::class, 'deleteUserAlias'],          $managementAccess);
$router->get('/api/admin/users/:id/aliases/export',     [AdminController::class, 'exportUserAliases'],        $managementAccess);
$router->post('/api/admin/users/:id/reactivate',              [AdminController::class, 'reactivateUser'],           $adminOnly);
$router->post('/api/admin/users/:id/send-reactivation-link', [AdminController::class, 'sendReactivationLink'],   $adminOnly);
// Public reactivation endpoints (no auth)
$router->get('/api/public/reactivate',       [PaymentController::class, 'getReactivationInfo'],        []);
$router->post('/api/public/reactivate/pay',  [PaymentController::class, 'createReactivationSession'],  []);
$router->get('/api/admin/orders', [AdminController::class, 'getOrders'], $adminOnly);
$router->get('/api/admin/distributors', [AdminController::class, 'getDistributors'], $adminOnly);
$router->get('/api/admin/distributors/:id/detail', [AdminController::class, 'getDistributorDetail'], $adminOnly);
$router->get('/api/admin/distributors/:id/portal', [AdminController::class, 'getDistributorPortal'], $adminOnly);
$router->post('/api/admin/distributors', [AdminController::class, 'createDistributor'], $adminOnly);
$router->post('/api/admin/distributors/:id/reset-password', [AdminController::class, 'resetDistributorPassword'], $adminOnly);
$router->post('/api/admin/distributors/:id/adjust-wallet', [AdminController::class, 'adjustDistributorWallet'], $adminOnly);
$router->get('/api/admin/referrals', [AdminController::class, 'getAllReferrals'], $adminOnly);
$router->patch('/api/admin/referrals/:id/override-commission', [AdminController::class, 'overrideCommission'], $adminOnly);
$router->get('/api/admin/audit-logs', [AdminController::class, 'getAuditLogs'], $adminOnly);
$router->get('/api/admin/users/:id/audit-logs', [AdminController::class, 'getUserAuditLogs'], $adminOnly);
$router->get('/api/admin/referral-analytics', [AdminController::class, 'getReferralAnalytics'], $adminOnly);
$router->get('/api/admin/plans', [AdminController::class, 'getPlans'], $adminOnly);
$router->post('/api/admin/plans', [AdminController::class, 'upsertPlan'], $adminOnly);
$router->delete('/api/admin/plans/:id', [AdminController::class, 'deletePlan'], $adminOnly);
$router->patch('/api/admin/plans/:id/toggle', [AdminController::class, 'togglePlan'], $adminOnly);
$router->get('/api/admin/promo-codes', [AdminController::class, 'getPromoCodes'], $adminOnly);
$router->post('/api/admin/promo-codes', [AdminController::class, 'upsertPromoCode'], $adminOnly);
$router->delete('/api/admin/promo-codes/:id', [AdminController::class, 'deletePromoCode'], $adminOnly);
$router->get('/api/admin/distributor-codes', [AdminController::class, 'getDistributorCodesAll'], $adminOnly);
$router->get('/api/admin/user-codes', [AdminController::class, 'getUserCodesAll'], $adminOnly);
$router->get('/api/admin/distributors/:id/promo-codes', [AdminController::class, 'getDistributorPromoCodes'], $adminOnly);
$router->post('/api/admin/distributors/:id/promo-code', [AdminController::class, 'assignDistributorPromoCode'], $adminOnly);
$router->delete('/api/admin/distributors/:id/promo-code/:dpcId', [AdminController::class, 'revokeDistributorPromoCode'], $adminOnly);
$router->get('/api/admin/validate-ou-path', [AdminController::class, 'validateOuPath'], $adminOnly);
$router->post('/api/admin/users/:id/assign-distributor', [AdminController::class, 'assignUserToDistributor'], $adminOnly);
$router->post('/api/admin/users/:id/assign-referrer', [AdminController::class, 'assignReferrer'], $adminOnly);
$router->get('/api/admin/referral-assignments', [AdminController::class, 'getReferralAssignments'], $adminOnly);
$router->post('/api/admin/users/:id/provision-google', [AdminController::class, 'provisionGoogleAccount'], $adminOnly);
$router->post('/api/admin/users/:id/reassign-attribution', [AdminController::class, 'reassignAttribution'], $adminOnly);
$router->post('/api/admin/distributors/:id/reprocess-sale', [AdminController::class, 'reprocessDistributorSale'], $adminOnly);
$router->post('/api/admin/users/:id/promote-distributor', [AdminController::class, 'promoteUserToDistributor'], $adminOnly);
$router->post('/api/admin/existing-users/sync-google', [AdminController::class, 'syncFromGoogle'], $adminOnly);
$router->get('/api/admin/existing-users', [AdminController::class, 'getExistingUsers'], $adminOnly);
$router->post('/api/admin/existing-users/:id/import', [AdminController::class, 'importExistingUser'], $adminOnly);
$router->post('/api/admin/existing-users/bulk-import', [AdminController::class, 'bulkImportExistingUsers'], $adminOnly);
$router->post('/api/admin/existing-users/auto-import-all', [AdminController::class, 'autoImportAllExistingUsers'], $adminOnly);
$router->post('/api/admin/existing-users/import-csv', [AdminController::class, 'importCustomersCsv'], $adminOnly);
$router->post('/api/admin/existing-users/create-manual', [AdminController::class, 'createManualExistingUser'], $adminOnly);
$router->put('/api/admin/existing-users/:id', [AdminController::class, 'updateExistingUser'], $adminOnly);
$router->post('/api/admin/existing-users/backfill-renewals', [AdminController::class, 'backfillImportRenewalDates'], $adminOnly);
$router->get('/api/admin/vouchers',            [AdminController::class, 'getVouchers'],       $adminOnly);
$router->post('/api/admin/vouchers',           [AdminController::class, 'createVouchers'],    $adminOnly);
$router->delete('/api/admin/vouchers/:id',     [AdminController::class, 'deactivateVoucher'], $adminOnly);
$router->get('/api/admin/price-revision',      [AdminController::class, 'getPriceRevision'],  $adminOnly);
$router->post('/api/admin/price-revision',     [AdminController::class, 'setPriceRevision'],  $adminOnly);
$router->get('/api/admin/payment-audit',              [AdminController::class, 'getPaymentAudit'],  $adminOnly);
$router->post('/api/admin/orders/:id/create-sales-entry', [AdminController::class, 'createSalesEntry'], $adminOnly);
$router->post('/api/admin/orders/:id/send-bill',      [AdminController::class, 'resendInvoice'],   $adminOnly);
$router->post('/api/admin/orders/:id/preview-bill',   [AdminController::class, 'previewInvoice'],  $adminOnly);
$router->post('/api/admin/fix-wealthone-separation',  [AdminController::class, 'fixWealthoneSeparation'], $adminOnly);
$router->post('/api/admin/invoices/:id/send-draft',   [AdminController::class, 'sendInvoice'],     $adminOnly);
$router->post('/api/admin/invoices/:id/void-draft',   [AdminController::class, 'voidInvoice'],     $adminOnly);
$router->get('/api/admin/zoho/daily-journal/status',  [AdminController::class, 'getDailyZohoJournalStatus'], $adminOnly);
$router->put('/api/admin/zoho/daily-journal/status',  [AdminController::class, 'setDailyZohoJournalStatus'], $adminOnly);
$router->post('/api/admin/zoho/daily-journal',        [AdminController::class, 'postDailyZohoJournal'], $adminOnly);
$router->post('/api/admin/users/:id/backup-codes',    [AdminController::class, 'generateUserBackupCodes'], $adminOnly);
$router->get('/api/admin/users/:id/backup-codes',     [AdminController::class, 'getUserBackupCodes'],      $adminOnly);
$router->get('/api/admin/users/:id/drive-trash',      [AdminController::class, 'getUserDriveTrash'],       $adminOnly);
$router->post('/api/admin/users/:id/drive-trash/restore', [AdminController::class, 'restoreUserDriveTrashFile'], $adminOnly);
$router->get('/api/admin/users/:id/send-as',              [AdminController::class, 'getUserSendAs'],            $adminOnly);
$router->post('/api/admin/users/:id/send-as',             [AdminController::class, 'addUserSendAs'],            $adminOnly);
$router->delete('/api/admin/users/:id/send-as',           [AdminController::class, 'deleteUserSendAs'],         $adminOnly);
$router->get('/api/admin/users/:id/storage',              [AdminController::class, 'getUserStorage'],           $adminOnly);
$router->get('/api/admin/users/:id/portal',               [AdminController::class, 'getUserPortal'],            $adminOnly);
$router->post('/api/admin/users/:id/impersonate',         [AdminController::class, 'impersonateUser'],          $adminOnly);
$router->get('/api/admin/users/:id/shared-drives',        [AdminController::class, 'getUserSharedDrives'],      $adminOnly);
$router->post('/api/admin/users/:id/shared-drives',       [AdminController::class, 'createUserSharedDrive'],     $adminOnly);
$router->get('/api/admin/shared-drives',                  [AdminController::class, 'getAllSharedDrives'],        $adminOnly);
$router->post('/api/admin/shared-drives/sync',            [AdminController::class, 'syncSharedDrives'],          $adminOnly);
$router->get('/api/admin/renewals-followups',               [AdminController::class, 'getRenewalsFollowups'],    $adminOnly);
$router->get('/api/admin/renewal-templates',                [AdminController::class, 'getRenewalTemplates'],     $adminOnly);
$router->put('/api/admin/renewal-templates',                [AdminController::class, 'saveRenewalTemplates'],    $adminOnly);
$router->get('/api/admin/users/:id/followups',              [AdminController::class, 'getUserFollowups'],        $adminOnly);
$router->post('/api/admin/users/:id/followups',             [AdminController::class, 'saveUserFollowup'],        $adminOnly);
$router->post('/api/admin/users/:id/send-renewal-reminder', [AdminController::class, 'sendRenewalReminder'],    $adminOnly);
$router->post('/api/admin/users/:id/mark-renewed',          [AdminController::class, 'markUserRenewed'],         $adminOnly);
$router->post('/api/admin/users/sync-all-storage',          [AdminController::class, 'syncAllUsersStorage'],     $adminOnly);
$router->post('/api/admin/users/:id/sync-storage',          [AdminController::class, 'syncUserStorage'],         $adminOnly);
$router->get('/api/admin/google-connection',                [AdminController::class, 'getGoogleConnection'],     $adminOnly);
$router->post('/api/admin/google-connection',               [AdminController::class, 'saveGoogleConnection'],    $adminOnly);
$router->post('/api/admin/google-connection/test',          [AdminController::class, 'testGoogleConnection'],    $adminOnly);
$router->post('/api/admin/google-connection/unlock',        [AdminController::class, 'unlockGoogleCredentials'], [...$adminOnly, RateLimiter::limit('GWS_UNLOCK', 15, 300)]);
$router->post('/api/admin/google-connection/lock-password', [AdminController::class, 'setGoogleLockPassword'],   $superAdminOnly);

// ── Super-admin only ──────────────────────────────────────────────────────────
$superAdminOnly = [
    [AuthMiddleware::class, 'authenticate'],
    AuthMiddleware::authorize(['SUPERADMIN']),
];
$router->get('/api/admin/users-with-plans',       [AdminController::class, 'getUsersWithPlans'], $adminOnly);
$router->get('/api/admin/users/:id/change-plan-quote', [AdminController::class, 'getChangePlanQuote'], $adminOnly);
$router->post('/api/admin/users/:id/change-plan', [AdminController::class, 'changePlan'],        $adminOnly);
$router->get('/api/admin/users/:id/email/forwarding',              [AdminController::class, 'getUserEmailForwarding'],       $adminOnly);
$router->post('/api/admin/users/:id/email/forwarding',             [AdminController::class, 'addUserEmailForwarding'],         $adminOnly);
$router->put('/api/admin/users/:id/email/forwarding/auto',         [AdminController::class, 'updateUserAutoForwarding'],       $adminOnly);
$router->delete('/api/admin/users/:id/email/forwarding',           [AdminController::class, 'deleteUserEmailForwarding'],      $adminOnly);
$router->put('/api/admin/users/:id/email/default-recipients',      [AdminController::class, 'updateUserDefaultRecipients'],      $adminOnly);
$router->post('/api/admin/users/:id/email/default-recipients',    [AdminController::class, 'addUserDefaultRecipient'],        $adminOnly);
$router->delete('/api/admin/users/:id/email/default-recipients',   [AdminController::class, 'deleteUserDefaultRecipient'],       $adminOnly);

// ── User ──────────────────────────────────────────────────────────────────────
$router->get('/api/user/workspace', [UserController::class, 'getWorkspace'], $auth);
$router->get('/api/user/check-username', [UserController::class, 'checkUsername']);
$router->get('/api/user/plans', [UserController::class, 'getPlans']);
$router->post('/api/user/plans/:id/purchase', [UserController::class, 'purchasePlan'], $auth);
$router->get('/api/user/orders', [UserController::class, 'getOrders'], $auth);
$router->put('/api/user/profile', [UserController::class, 'updateProfile'], $auth);
$router->put('/api/user/profile/update', [UserController::class, 'updateProfileDetails'], $auth);
$router->put('/api/user/profile/name', [UserController::class, 'updateName'], $auth);
$router->put('/api/user/profile/contact', [UserController::class, 'updateContact'], $auth);
$router->put('/api/user/profile/recovery', [UserController::class, 'updateRecovery'], $auth);
$router->get('/api/user/storage', [UserController::class, 'getStorage'], $auth);
$router->get('/api/user/login-history', [UserController::class, 'getLoginHistory'], $auth);
$router->get('/api/user/sessions', [UserController::class, 'getSessions'], $auth);
$router->delete('/api/user/sessions/:id', [UserController::class, 'revokeSession'], $auth);
$router->get('/api/user/shared-drives', [UserController::class, 'getSharedDrives'], $auth);
$router->post('/api/user/shared-drives', [UserController::class, 'createSharedDrive'], $auth);
$router->post('/api/user/refresh-workspace-data', [UserController::class, 'refreshWorkspaceData'], $auth);
$router->get('/api/user/workspace-security', [UserController::class, 'getWorkspaceSecurity'], $auth);
$router->get('/api/user/current-plan',     [UserController::class, 'getCurrentPlan'],    $auth);
$router->get('/api/user/upgrade-preview',  [UserController::class, 'getUpgradePreview'], $auth);
$router->post('/api/user/initiate-upgrade',   [UserController::class, 'initiateUpgrade'],   $auth);
$router->post('/api/user/confirm-upgrade',    [UserController::class, 'confirmUpgrade'],    $auth);
$router->post('/api/user/schedule-downgrade',    [UserController::class, 'scheduleDowngrade'],    $auth);
$router->delete('/api/user/cancel-downgrade',    [UserController::class, 'cancelDowngrade'],      $auth);
$router->get('/api/user/autorenewal-status',     [UserController::class, 'getAutoRenewalStatus'], $auth);
$router->post('/api/user/enable-autorenewal',    [UserController::class, 'enableAutoRenewal'],    $auth);
$router->post('/api/user/confirm-mandate',       [UserController::class, 'confirmMandate'],       $auth);
$router->post('/api/user/disable-autorenewal',   [UserController::class, 'disableAutoRenewal'],   $auth);
$router->patch('/api/user/referral-code',        [UserController::class, 'updateReferralCode'],   $auth);
$router->get('/api/user/preview-voucher',       [UserController::class, 'previewVoucher'],       $auth);
$router->post('/api/user/redeem-voucher',        [UserController::class, 'redeemVoucher'],         $auth);
$router->get('/api/user/wallet-transactions',    [UserController::class, 'getWalletTransactions'], $auth);
$router->patch('/api/user/rename',               [UserController::class, 'renameAccount'],         $auth);
$router->delete('/api/user/account',             [UserController::class, 'deleteAccount'],         $auth);
$router->get('/api/user/aliases',                [UserController::class, 'getAliases'],            $auth);
$router->post('/api/user/aliases',               [UserController::class, 'createAlias'],           $auth);
$router->delete('/api/user/aliases/:id',         [UserController::class, 'deleteAlias'],           $auth);

// Automation extensions: Backup codes, Drive Trash, Gmail
$router->get('/api/user/backup-codes',           [UserController::class, 'getBackupCodes'],         $auth);
$router->post('/api/user/backup-codes/generate', [UserController::class, 'generateBackupCodes'],   $auth);
$router->get('/api/user/drive/trash',            [UserController::class, 'getDriveTrash'],          $auth);
$router->post('/api/user/drive/trash/restore',   [UserController::class, 'restoreDriveTrashFile'],  $auth);
$router->get('/api/user/email/signature',        [UserController::class, 'getGmailSignature'],      $auth);
$router->put('/api/user/email/signature',        [UserController::class, 'updateGmailSignature'],   $auth);
$router->get('/api/user/email/forwarding',       [UserController::class, 'getEmailForwarding'],     $auth);
$router->post('/api/user/email/forwarding',      [UserController::class, 'addEmailForwarding'],     $auth);
$router->put('/api/user/email/forwarding/auto',  [UserController::class, 'updateAutoForwarding'],   $auth);
$router->delete('/api/user/email/forwarding',    [UserController::class, 'deleteEmailForwarding'],  $auth);
$router->get('/api/user/email/send-as',          [UserController::class, 'listSendAs'],             $auth);
$router->post('/api/user/email/send-as',         [UserController::class, 'createSendAs'],           $auth);
$router->delete('/api/user/email/send-as',       [UserController::class, 'deleteSendAs'],           $auth);
$router->put('/api/user/email/send-as/default',  [UserController::class, 'setDefaultSendAs'],       $auth);
$router->get('/api/user/audit-logs',             [UserController::class, 'getAuditLogs'],           $auth);

// ── Referral ──────────────────────────────────────────────────────────────────
$router->get('/api/referral/dashboard', [ReferralController::class, 'getDashboard'], $auth);
$router->get('/api/referral/history', [ReferralController::class, 'getHistory'], $auth);
$router->get('/api/referral/my-orders', [ReferralController::class, 'getMyOrders'], $auth);
$router->get('/api/referral/validate-code', [ReferralController::class, 'validatePromoCode']);
$router->post('/api/referral/validate-code', [ReferralController::class, 'validatePromoCode']);
$router->get('/api/referral/resolve', [ReferralController::class, 'resolveReferral']);
$router->post('/api/referral/create-checkout', [ReferralController::class, 'createCheckoutSession'], $auth);
$router->post('/api/referral/verify-payment', [ReferralController::class, 'verifyPayment'], $auth);
$router->post('/api/referral/process-purchase', [ReferralController::class, 'processPurchase'], $auth);

// ── Subscription ──────────────────────────────────────────────────────────────
$router->get('/api/subscription/status', [SubscriptionController::class, 'getSubscriptionStatus'], $auth);
$router->get('/api/subscription/details', [SubscriptionController::class, 'getSubscriptionDetails'], $auth);
$router->post('/api/subscription/renew', [SubscriptionController::class, 'renewSubscription'], $auth);
$router->get('/api/subscription/all', [SubscriptionController::class, 'getAllSubscriptions'], $adminOnly);
$router->get('/api/subscription/stats', [SubscriptionController::class, 'getStats'], $adminOnly);
// ── Distributor Applications (public gate + admin review) ──────────────────
$router->get('/api/distributor/check-eligibility', [DistributorApplicationController::class, 'checkEligibility']);
$router->post('/api/distributor/apply', [DistributorApplicationController::class, 'apply']);
$router->get('/api/admin/distributor-applications', [DistributorApplicationController::class, 'adminList'], $adminOnly);
$router->get('/api/admin/distributor-applications/:id', [DistributorApplicationController::class, 'adminDetail'], $adminOnly);
$router->patch('/api/admin/distributor-applications/:id', [DistributorApplicationController::class, 'adminUpdate'], $adminOnly);
$router->get('/api/admin/distributor-applications/:id/files/:type', [DistributorApplicationController::class, 'adminDownload'], $adminOnly);

// ── Distributor ───────────────────────────────────────────────────────────────
$router->post('/api/distributor/onboard', [DistributorController::class, 'onboard'], $auth);
$router->get('/api/distributor/dashboard', [DistributorController::class, 'getDashboard'], $auth);
$router->get('/api/distributor/history', [DistributorController::class, 'getHistory'], $auth);
$router->post('/api/distributor/qa-sale', [DistributorController::class, 'simulateSale'], $superAdminOnly);
$router->post('/api/distributor/request-payout', [DistributorController::class, 'requestPayout'], $auth);
$router->get('/api/distributor/payouts', [DistributorController::class, 'getPayouts'], $auth);
$router->get('/api/distributor/wallet', [DistributorController::class, 'getWallet'], $auth);
$router->get('/api/distributor/customers', [DistributorController::class, 'getCustomers'], $auth);
$router->get('/api/distributor/earnings', [DistributorController::class, 'getEarningsStats'], $auth);
$router->get('/api/distributor/promo-codes', [DistributorController::class, 'getPromoCodeHistory'], $auth);
$router->get('/api/distributor/settings', [DistributorController::class, 'getSettings'], $auth);
$router->patch('/api/distributor/settings', [DistributorController::class, 'updateSettings'], $auth);

// ── Payout email actions (signed links — no login) ──────────────────────────
$router->get('/api/payout/email-action/:action/:id', [DistributorController::class, 'emailPayoutAction']);
$router->post('/api/payout/email-action/:action/:id', [DistributorController::class, 'emailPayoutAction']);

// ── Admin: Distributor payouts ────────────────────────────────────────────────
$router->get('/api/admin/distributor-payouts', [DistributorController::class, 'adminListPayouts'], $adminOnly);
$router->patch('/api/admin/distributor-payouts/:id', [DistributorController::class, 'adminUpdatePayout'], $adminOnly);
$router->get('/api/admin/distributor-payouts/:id/invoice', [DistributorController::class, 'adminDownloadInvoice'], $adminOnly);

// ── Internal (called by GitHub Actions cron — token-authenticated, no JWT) ────
$router->get('/api/cron/run-migration',            [InternalController::class, 'runMigration']);
$router->get('/api/cron/run-renewals',             [InternalController::class, 'runRenewals']);
$router->get('/api/cron/run-daily-journal',        [InternalController::class, 'runDailyJournal']);
$router->get('/api/cron/run-whatsapp-reminders',   [InternalController::class, 'runWhatsappReminders']);
$router->get('/api/cron/run-daily-sales-report',   [InternalController::class, 'runDailySalesReport']);
$router->get('/api/cron/send-whatsapp-manual',     [InternalController::class, 'sendWhatsappManual']);

// ── Admin: WhatsApp Automation (AiSensy) ──────────────────────────────────────
$router->get('/api/admin/whatsapp/dashboard',       [WhatsappController::class, 'dashboard'],      $adminOnly);
$router->get('/api/admin/whatsapp/settings',        [WhatsappController::class, 'getSettings'],    $adminOnly);
$router->post('/api/admin/whatsapp/settings',       [WhatsappController::class, 'saveSettings'],   $adminOnly);
$router->post('/api/admin/whatsapp/test-connection',[WhatsappController::class, 'testConnection'], $adminOnly);
$router->get('/api/admin/whatsapp/renewals',        [WhatsappController::class, 'renewals'],       $adminOnly);
$router->get('/api/admin/whatsapp/logs',            [WhatsappController::class, 'logs'],           $adminOnly);
$router->post('/api/admin/whatsapp/logs/:id/retry', [WhatsappController::class, 'retry'],          $adminOnly);
$router->post('/api/admin/whatsapp/preview',        [WhatsappController::class, 'preview'],        $adminOnly);
$router->post('/api/admin/whatsapp/send-manual',    [WhatsappController::class, 'sendManual'],     $adminOnly);
$router->post('/api/admin/whatsapp/run-now',        [WhatsappController::class, 'runNow'],         $adminOnly);
$router->post('/api/webhook/aisensy',               [WhatsappController::class, 'webhook']);

// ── Invoices ──────────────────────────────────────────────────────────────────
$router->get('/api/invoices/my',                        [InvoiceController::class, 'myInvoices'],       $auth);
$router->get('/api/public/quotations/:token',              [QuotationController::class, 'publicShow'],     [RateLimiter::limit('QUOTE_PUBLIC', 120, 300)]);
$router->post('/api/public/quotations/:token/billing-details', [QuotationController::class, 'publicSaveBillingDetails'], [RateLimiter::limit('QUOTE_PUBLIC', 60, 300)]);
$router->post('/api/public/quotations/:token/accept',      [QuotationController::class, 'publicAccept'],   [RateLimiter::limit('QUOTE_PUBLIC', 120, 300)]);
$router->post('/api/public/quotations/:token/pay-session', [QuotationController::class, 'publicPaySession'], [RateLimiter::limit('QUOTE_PAY', 30, 300)]);
$router->get('/api/public/quotations/:token/pay-status',   [QuotationController::class, 'publicPayStatus'], [RateLimiter::limit('QUOTE_PUBLIC', 240, 300)]);
$router->get('/api/public/quotations/:token/invoice-pdf',  [QuotationController::class, 'publicInvoicePdf'], [RateLimiter::limit('QUOTE_PUBLIC', 120, 300)]);
$router->get('/api/public/renew',                           [PaymentController::class, 'publicRenewInfo'],  [RateLimiter::limit('QUOTE_PUBLIC', 120, 300)]);
$router->post('/api/public/renew/session',                  [PaymentController::class, 'publicRenewSession'], [RateLimiter::limit('QUOTE_PAY', 30, 300)]);
$router->post('/api/admin/short-link',                      [PaymentController::class, 'adminCreateShortLink'], $adminOnly);
$router->get('/api/quotations/my',                        [QuotationController::class, 'myQuotations'],   $auth);
$router->get('/api/admin/quotations',                     [QuotationController::class, 'adminList'],      $adminOnly);
$router->get('/api/admin/zoho/contacts',                  [QuotationController::class, 'adminSearchZohoContacts'], $adminOnly);
$router->post('/api/admin/users/:id/zoho-contact',        [QuotationController::class, 'adminLinkZohoContact'],    $adminOnly);
$router->post('/api/admin/invoices/gaps/quote/preview',   [QuotationController::class, 'adminPreviewGapQuote'], $adminOnly);
$router->post('/api/admin/invoices/gaps/quote',           [QuotationController::class, 'adminCreateGapQuote'], $adminOnly);
$router->post('/api/admin/quotations/:id/resend',          [QuotationController::class, 'adminResend'],    $adminOnly);
$router->post('/api/admin/quotations/:id/expiry',          [QuotationController::class, 'adminUpdateExpiry'], $adminOnly);
$router->post('/api/admin/quotations/:id/followup',        [QuotationController::class, 'adminLogFollowup'], $adminOnly);
$router->post('/api/admin/quotations/:id/record-payment', [QuotationController::class, 'adminRecordPayment'], $adminOnly);
$router->post('/api/admin/quotations/approve-bulk',       [QuotationController::class, 'adminApproveBulk'], $adminOnly);
$router->post('/api/admin/quotations/:id/approve',        [QuotationController::class, 'adminApprove'],   $adminOnly);
$router->post('/api/admin/quotations/:id/reject',         [QuotationController::class, 'adminReject'],    $adminOnly);
$router->get('/api/invoices/download/:id',              [InvoiceController::class, 'downloadPdf'],      $auth);
$router->get('/api/admin/invoices',                     [InvoiceController::class, 'adminListAll'],      $adminOnly);
$router->get('/api/admin/invoices/gaps',                [InvoiceController::class, 'adminInvoiceGaps'],  $adminOnly);
$router->get('/api/admin/invoices/user/:userId',        [InvoiceController::class, 'adminListForUser'], $adminOnly);
$router->post('/api/admin/invoices',                    [InvoiceController::class, 'adminCreate'],      $adminOnly);
$router->post('/api/admin/invoices/import-csv',           [InvoiceController::class, 'adminImportCsv'],    $adminOnly);
$router->post('/api/admin/invoices/:id/attachment',     [InvoiceController::class, 'adminAttachFile'],  $adminOnly);
$router->post('/api/admin/invoices/:id',                [InvoiceController::class, 'adminUpdate'],      $adminOnly);
$router->put('/api/admin/invoices/:id',                 [InvoiceController::class, 'adminUpdate'],      $adminOnly);
$router->delete('/api/admin/invoices/:id',              [InvoiceController::class, 'adminDelete'],      $adminOnly);

// ── Zoho Payments ─────────────────────────────────────────────────────────────
$router->post('/api/payment/create-session', [PaymentController::class, 'createSession']);
$router->get('/api/payment/status',          [PaymentController::class, 'getStatus']);
$router->post('/api/webhook/zoho-payment',   [PaymentController::class, 'zohoWebhook']);

// ── Dispatch ──────────────────────────────────────────────────────────────────
try {
    $router->dispatch();
} catch (Throwable $e) {
    Logger::error('[Fatal] Unhandled exception: ' . $e->getMessage() . "\n" . $e->getTraceAsString());
    $msg = APP_ENV === 'production' ? 'Internal Server Error' : ($e->getMessage() ?: 'Internal Server Error');
    Response::error($msg, 500);
}