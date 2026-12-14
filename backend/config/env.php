<?php
/**
 * Environment Configuration
 * All environment variables are read here from $_ENV / getenv().
 * Copy `.env.example` to `.env` and fill in real values.
 *
 * In production, set these as real server environment variables.
 */

// Load .env file if it exists (simple key=value parser — no external library needed)
$envFile = __DIR__ . '/../.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue; // skip comments
        if (!str_contains($line, '=')) continue;
        [$key, $val] = explode('=', $line, 2);
        $key = trim($key);
        $val = trim($val);
        // Remove surrounding quotes if present
        if (strlen($val) >= 2 && in_array($val[0], ['"', "'"], true) && $val[0] === $val[-1]) {
            $val = substr($val, 1, -1);
        }
        if (!array_key_exists($key, $_ENV)) {
            $_ENV[$key]  = $val;
            putenv("$key=$val");
        }
    }
}

/**
 * Helper to read an env variable with a default fallback.
 */
function env(string $key, mixed $default = null): mixed
{
    $val = $_ENV[$key] ?? getenv($key);
    return ($val !== false && $val !== null && $val !== '') ? $val : $default;
}

// ── Application ───────────────────────────────────────────────────────────────
define('APP_ENV',            env('NODE_ENV', 'development'));    // 'production' | 'development'
define('APP_PORT',           (int) env('PORT', 4000));
define('ALLOWED_ORIGINS',    env('ALLOWED_ORIGINS', ''));        // comma-separated list
define('APP_DOMAIN',         env('APP_DOMAIN', 'webmydrive.com')); // Default domain for the app

// ── Database (MySQL) ─────────────────────────────────────────────────────────
define('DB_HOST',     env('DB_HOST', 'localhost'));
define('DB_NAME',     env('DB_NAME', ''));
define('DB_USER',     env('DB_USER', ''));
define('DB_PASS',     env('DB_PASS', ''));
define('DB_CHARSET',  env('DB_CHARSET', 'utf8mb4'));

// ── JWT ───────────────────────────────────────────────────────────────────────
define('JWT_SECRET',         env('JWT_SECRET', 'default_secret'));
define('JWT_EXPIRY',         (int) env('JWT_EXPIRY', 86400 * 7)); // 7 days in seconds

// ── Google OAuth & Encrypted Credentials Key ──────────────────────────────────
define('GOOGLE_CLIENT_ID',       env('GOOGLE_CLIENT_ID', ''));
define('GOOGLE_CREDENTIALS_KEY', env('GOOGLE_CREDENTIALS_KEY', ''));

// ── Zoho Payments ─────────────────────────────────────────────────────────────
define('ZOHO_PAYMENTS_API_KEY',        env('ZOHO_PAYMENTS_API_KEY',        ''));
define('ZOHO_PAYMENTS_ACCOUNT_ID',     env('ZOHO_PAYMENTS_ACCOUNT_ID',     ''));
define('ZOHO_PAYMENTS_SIGNING_KEY',    env('ZOHO_PAYMENTS_SIGNING_KEY',    ''));
define('ZOHO_PAYMENTS_WEBHOOK_SECRET', env('ZOHO_PAYMENTS_WEBHOOK_SECRET', ''));
// OAuth for server-side Payment Sessions API
define('ZOHO_OAUTH_CLIENT_ID',     env('ZOHO_OAUTH_CLIENT_ID',     ''));
define('ZOHO_OAUTH_CLIENT_SECRET', env('ZOHO_OAUTH_CLIENT_SECRET', ''));
define('ZOHO_OAUTH_REFRESH_TOKEN', env('ZOHO_OAUTH_REFRESH_TOKEN', ''));

// ── Zoho Books ────────────────────────────────────────────────────────────────
define('ZOHO_BOOKS_ORG_ID',        env('ZOHO_BOOKS_ORG_ID',        ''));
define('ZOHO_BOOKS_CLIENT_ID',     env('ZOHO_BOOKS_CLIENT_ID',     ''));
define('ZOHO_BOOKS_CLIENT_SECRET', env('ZOHO_BOOKS_CLIENT_SECRET', ''));
define('ZOHO_BOOKS_REFRESH_TOKEN', env('ZOHO_BOOKS_REFRESH_TOKEN', ''));
define('ZOHO_BOOKS_INVOICE_PREFIX',        env('ZOHO_BOOKS_INVOICE_PREFIX', 'INV'));  // Zoho Books Default series INV-YY-YY-
// Default Zoho Books "Default" group = INV-%FYS_YY%-%FYE_YY%- (INV-26-27-…).
// Do NOT use the WebMyDrive (WMD-26-27-) group for live invoices.
define('ZOHO_BOOKS_AUTONUMBER_GROUP_ID', env('ZOHO_BOOKS_AUTONUMBER_GROUP_ID', '2098623000003171023'));
define('ZOHO_BOOKS_SYNC_ENABLED', filter_var(env('ZOHO_BOOKS_SYNC_ENABLED', false), FILTER_VALIDATE_BOOLEAN));
define('ZOHO_BOOKS_EMAIL_ENABLED', filter_var(env('ZOHO_BOOKS_EMAIL_ENABLED', false), FILTER_VALIDATE_BOOLEAN));

// ── Zoho Creator (Sales Entries) ─────────────────────────────────────────────
define('ZOHO_CREATOR_SYNC_ENABLED', filter_var(env('ZOHO_CREATOR_SYNC_ENABLED', false), FILTER_VALIDATE_BOOLEAN));
define('ZOHO_CREATOR_API_BASE',     env('ZOHO_CREATOR_API_BASE', 'https://www.zohoapis.in'));
define('ZOHO_CREATOR_ACCOUNT_OWNER', env('ZOHO_CREATOR_ACCOUNT_OWNER', 'technodocsolutions'));
define('ZOHO_CREATOR_APP_LINK',     env('ZOHO_CREATOR_APP_LINK', 'business-operations'));
define('ZOHO_CREATOR_FORM_LINK',    env('ZOHO_CREATOR_FORM_LINK', 'Sales_Entries'));
define('ZOHO_CREATOR_SALES_REPORT', env('ZOHO_CREATOR_SALES_REPORT', 'Sales_Entries_Report'));
define('ZOHO_CREATOR_ITEMS_REPORT', env('ZOHO_CREATOR_ITEMS_REPORT', 'Items_Master_Report'));
define('ZOHO_CREATOR_COMPANIES_FORM', env('ZOHO_CREATOR_COMPANIES_FORM', 'Companies'));
define('ZOHO_CREATOR_CUSTOMERS_FORM', env('ZOHO_CREATOR_CUSTOMERS_FORM', 'Customers'));
define('ZOHO_CREATOR_UNREGISTERED_GSTIN', env('ZOHO_CREATOR_UNREGISTERED_GSTIN', '27AAAAA0000A1Z5'));
define('ZOHO_CREATOR_INVOICE_NO_PREFIX', env('ZOHO_CREATOR_INVOICE_NO_PREFIX', 'INV-26-27-'));
define('ZOHO_CREATOR_CLIENT_ID',     env('ZOHO_CREATOR_CLIENT_ID', ZOHO_BOOKS_CLIENT_ID));
define('ZOHO_CREATOR_CLIENT_SECRET', env('ZOHO_CREATOR_CLIENT_SECRET', ZOHO_BOOKS_CLIENT_SECRET));
define('ZOHO_CREATOR_REFRESH_TOKEN', env('ZOHO_CREATOR_REFRESH_TOKEN', ''));

// ── Site URLs ─────────────────────────────────────────────────────────────────
$configuredSiteUrl = env('SITE_URL', '');
if (empty($configuredSiteUrl) || (!empty($_SERVER['HTTP_HOST']) && strpos($_SERVER['HTTP_HOST'], 'test.') !== false)) {
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https://' : 'http://';
    $siteUrl = !empty($_SERVER['HTTP_HOST']) ? ($scheme . $_SERVER['HTTP_HOST']) : ($configuredSiteUrl ?: 'https://webmydrive.com');
} else {
    $siteUrl = $configuredSiteUrl;
}
define('SITE_URL', $siteUrl);

// ── Internal / Cron ───────────────────────────────────────────────────────────
define('INTERNAL_CRON_TOKEN', env('INTERNAL_CRON_TOKEN', ''));

// ── SMTP (Email Dispatch) ─────────────────────────────────────────────────────
$workspaceAdminEmail = env('GOOGLE_ADMIN_EMAIL', 'support@' . APP_DOMAIN);
$workspaceSmtpPass   = env('WORKSPACE_SMTP_PASS', '');
$useWorkspaceSmtp    = $workspaceSmtpPass !== '';

define('SMTP_HOST',      env('SMTP_HOST', 'smtp.gmail.com'));
define('SMTP_PORT',      (int) env('SMTP_PORT', 587));
define('SMTP_USER',      env('SMTP_USER', $useWorkspaceSmtp ? $workspaceAdminEmail : ''));
define('SMTP_PASS',      env('SMTP_PASS', $useWorkspaceSmtp ? $workspaceSmtpPass : ''));

// ── AiSensy WhatsApp Business API ─────────────────────────────────────────────
define('AISENSY_API_KEY',              env('AISENSY_API_KEY', ''));
define('AISENSY_API_URL',              env('AISENSY_API_URL', 'https://backend.aisensy.com/campaign/t1/api/v2'));
define('AISENSY_CAMPAIGN_NAME',        env('AISENSY_CAMPAIGN_NAME', 'webmydrive_renewal_campaign'));
define('AISENSY_DRY_RUN',              filter_var(env('AISENSY_DRY_RUN', 'true'), FILTER_VALIDATE_BOOLEAN));
define('AISENSY_DEFAULT_COUNTRY_CODE', env('AISENSY_DEFAULT_COUNTRY_CODE', '91'));
define('SMTP_FROM',      env('SMTP_FROM', $useWorkspaceSmtp ? $workspaceAdminEmail : ('support@' . APP_DOMAIN)));
define('SMTP_FROM_NAME', env('SMTP_FROM_NAME', 'WebMyDrive Support'));

// ── Logging ───────────────────────────────────────────────────────────────────
define('LOG_DIR',            env('LOG_DIR', __DIR__ . '/../logs'));

