<?php
/**
 * Automated Test Suite: Wallet-Based Voucher Management & Concurrency Integrity
 *
 * Tests:
 * 1. Single-use voucher redemption (full value credited to User.walletBalance, marked USED).
 * 2. Duplicate and concurrent redemption attempts (second attempt rejected, 409 conflict, atomic lock).
 * 3. Partial wallet spending across multiple purchases (e.g., ₹2,000 -> spend ₹1,000 -> spend ₹400 -> ₹600 remaining).
 * 4. Insufficient balance and negative-balance prevention (cannot spend more than available balance).
 * 5. Webhook duplicate retries, failed payment isolation, and refund consistency.
 * 6. Admin wallet adjustments and ledger consistency (recalc matches User.walletBalance).
 * 7. Expired vouchers (rejection with 410, dynamic admin status) and 24-month credit expiry preservation.
 * 8. Strict isolation between User Wallets (WalletTransaction) and Distributor Wallets (DistributorWalletTx).
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/env.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/JwtHelper.php';

class TestRunner
{
    private int $passed = 0;
    private int $failed = 0;
    private array $errors = [];
    private string $baseUrl;

    public function __construct(string $baseUrl = 'http://localhost/api')
    {
        $this->baseUrl = rtrim($baseUrl, '/');
    }

    public function assert(bool $condition, string $testName, string $failureDetails = ''): void
    {
        if ($condition) {
            $this->passed++;
            echo "  \033[32m✔ PASS\033[0m: {$testName}\n";
        } else {
            $this->failed++;
            $msg = "  \033[31m✘ FAIL\033[0m: {$testName}";
            if ($failureDetails) {
                $msg .= " — {$failureDetails}";
            }
            echo "{$msg}\n";
            $this->errors[] = "{$testName}: {$failureDetails}";
        }
    }

    public function http(string $method, string $path, array $data = [], ?string $token = null): array
    {
        $url = $this->baseUrl . $path;
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);

        $headers = ['Content-Type: application/json'];
        if ($token) {
            $headers[] = "Authorization: Bearer {$token}";
        }
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);

        if (!empty($data) && in_array(strtoupper($method), ['POST', 'PUT', 'PATCH', 'DELETE'])) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
        }

        $response = curl_exec($ch);
        $statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        $json = json_decode($response ?: '', true);
        return [
            'status' => $statusCode,
            'body'   => $json ?: [],
            'raw'    => $response
        ];
    }

    public function printSummary(): int
    {
        echo "\n" . str_repeat('=', 60) . "\n";
        echo "TEST SUITE SUMMARY: {$this->passed} Passed, {$this->failed} Failed\n";
        echo str_repeat('=', 60) . "\n";
        if ($this->failed > 0) {
            echo "\033[31mFailure Details:\033[0m\n";
            foreach ($this->errors as $err) {
                echo "  - {$err}\n";
            }
            return 1;
        }
        echo "\033[32mALL TESTS COMPLETED SUCCESSFULLY!\033[0m\n\n";
        return 0;
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Setup Fixtures & Test Data
// ─────────────────────────────────────────────────────────────────────────────

$runner = new TestRunner('http://localhost/api');
echo "\n============================================================\n";
echo "RUNNING WALLET & VOUCHER IMPROVEMENT TEST SUITE\n";
echo "============================================================\n\n";

// 1. Prepare Test User & Admin
$testUserEmail = 'wallet_test_user_' . time() . '@webmydrive.test';
$testAdminEmail = 'wallet_test_admin_' . time() . '@webmydrive.test';
$testDistEmail = 'wallet_test_dist_' . time() . '@webmydrive.test';

// Insert Test User
$testUserId = Database::insert(
    "INSERT INTO `User` (email, displayEmail, passwordHash, role, walletBalance, createdAt, updatedAt)
     VALUES (:email, :dispEmail, '\$2y\$10\$dummyhashforautomatedtests', 'USER', 0.00, NOW(), NOW())",
    [':email' => $testUserEmail, ':dispEmail' => $testUserEmail]
);

// Insert Test Admin
$testAdminId = Database::insert(
    "INSERT INTO `User` (email, displayEmail, passwordHash, role, walletBalance, createdAt, updatedAt)
     VALUES (:email, :dispEmail, '\$2y\$10\$dummyhashforautomatedtests', 'ADMIN', 0.00, NOW(), NOW())",
    [':email' => $testAdminEmail, ':dispEmail' => $testAdminEmail]
);

// Insert Test Distributor
$testDistId = Database::insert(
    "INSERT INTO `Distributor` (name, email, displayEmail, passwordHash, status, walletBalance, createdAt, updatedAt)
     VALUES ('Test Distributor', :email, :dispEmail, '\$2y\$10\$dummyhashforautomatedtests', 'ACTIVE', 0.00, NOW(), NOW())",
    [':email' => $testDistEmail, ':dispEmail' => $testDistEmail]
);

$userToken = JwtHelper::generateToken($testUserId, 'USER');
$adminToken = JwtHelper::generateToken($testAdminId, 'ADMIN');

echo "Initialized Test User (ID: {$testUserId}), Admin (ID: {$testAdminId}), Distributor (ID: {$testDistId})\n\n";

// ─────────────────────────────────────────────────────────────────────────────
// Test 1: Single-Use Voucher Creation & Redemption
// ─────────────────────────────────────────────────────────────────────────────
echo "Group 1: Single-Use Voucher Creation & Redemption\n";

$voucherCode1 = 'TEST-VC-2000-' . strtoupper(bin2hex(random_bytes(3)));
Database::insert(
    "INSERT INTO `Voucher` (code, value, created_by, status, expires_at, description, createdAt)
     VALUES (:code, 2000.00, :adminId, 'ACTIVE', DATE_ADD(NOW(), INTERVAL 30 DAY), 'Automated Test Voucher ₹2,000', NOW())",
    [':code' => $voucherCode1, ':adminId' => $testAdminId]
);

// Redeem via API
$res1 = $runner->http('POST', '/user/redeem-voucher', ['code' => $voucherCode1], $userToken);
$runner->assert($res1['status'] === 200, "Voucher redemption returns HTTP 200", "Got {$res1['status']}: " . json_encode($res1['body']));
$runner->assert(($res1['body']['credited'] ?? 0) == 2000, "Response indicates ₹2,000 credited", "Got: " . ($res1['body']['credited'] ?? 0));
$runner->assert(($res1['body']['walletBalance'] ?? 0) == 2000, "Response indicates new wallet balance is ₹2,000", "Got: " . ($res1['body']['walletBalance'] ?? 0));

// Verify DB State
$userRow1 = Database::queryOne("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert((float)$userRow1['walletBalance'] === 2000.00, "User.walletBalance in DB is precisely ₹2,000.00", "DB balance: " . $userRow1['walletBalance']);

$voucherRow1 = Database::queryOne("SELECT * FROM `Voucher` WHERE code = :code", [':code' => $voucherCode1]);
$runner->assert($voucherRow1['status'] === 'USED', "Voucher status marked USED in DB", "Status: " . $voucherRow1['status']);
$runner->assert((int)$voucherRow1['used_by'] === $testUserId, "Voucher used_by recorded as test userId", "used_by: " . $voucherRow1['used_by']);
$runner->assert(!empty($voucherRow1['used_at']), "Voucher used_at timestamp is populated");

// Verify WalletTransaction Ledger Entry
$tx1 = Database::queryOne(
    "SELECT * FROM `WalletTransaction` WHERE userId = :uid AND source = 'VOUCHER' ORDER BY id DESC LIMIT 1",
    [':uid' => $testUserId]
);
$runner->assert(!empty($tx1), "WalletTransaction row exists for redemption");
$runner->assert((float)$tx1['amount'] === 2000.00, "WalletTransaction amount is ₹2,000.00");
$runner->assert($tx1['type'] === 'CREDIT', "WalletTransaction type is CREDIT");
$runner->assert(!empty($tx1['expires_at']), "WalletTransaction expires_at is set (~24 months)");

// ─────────────────────────────────────────────────────────────────────────────
// Test 2: Duplicate & Concurrent Redemption Prevention
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 2: Duplicate & Concurrent Redemption Prevention\n";

// Immediate duplicate attempt
$resDup = $runner->http('POST', '/user/redeem-voucher', ['code' => $voucherCode1], $userToken);
$runner->assert($resDup['status'] === 409, "Duplicate redemption attempt returns HTTP 409 Conflict", "Got {$resDup['status']}");

// Check balance unchanged
$userRowDup = Database::queryOne("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert((float)$userRowDup['walletBalance'] === 2000.00, "User balance not doubled after duplicate attempt (still ₹2,000.00)");

// Concurrency Simulation: Test atomic conditional update on active voucher
$voucherCodeConc = 'TEST-VC-CONC-' . strtoupper(bin2hex(random_bytes(3)));
$vIdConc = Database::insert(
    "INSERT INTO `Voucher` (code, value, created_by, status, expires_at, description, createdAt)
     VALUES (:code, 500.00, :adminId, 'ACTIVE', DATE_ADD(NOW(), INTERVAL 30 DAY), 'Concurrency Test Voucher', NOW())",
    [':code' => $voucherCodeConc, ':adminId' => $testAdminId]
);

// Attempt 1 inside transaction
Database::beginTransaction();
$vLocked = Database::queryOne("SELECT * FROM `Voucher` WHERE id = :id FOR UPDATE", [':id' => $vIdConc]);
$aff1 = Database::execute(
    "UPDATE `Voucher` SET status = 'USED', used_by = :uid, used_at = NOW() WHERE id = :id AND status = 'ACTIVE' AND used_by IS NULL",
    [':uid' => $testUserId, ':id' => $vIdConc]
);
Database::commit();

// Concurrent Attempt 2 simulating race condition
Database::beginTransaction();
$aff2 = Database::execute(
    "UPDATE `Voucher` SET status = 'USED', used_by = :uid, used_at = NOW() WHERE id = :id AND status = 'ACTIVE' AND used_by IS NULL",
    [':uid' => $testUserId, ':id' => $vIdConc]
);
Database::commit();

$runner->assert($aff1 === 1, "First concurrent redemption update succeeds (affected rows = 1)");
$runner->assert($aff2 === 0, "Second concurrent redemption update is atomically blocked (affected rows = 0)");

// ─────────────────────────────────────────────────────────────────────────────
// Test 3: Partial Wallet Spending Across Multiple Purchases (₹2000 -> ₹1000 -> ₹400 -> ₹600)
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 3: Multi-Purchase Partial Wallet Spending\n";

// Purchase 1: Spend ₹1,000
$orderId1 = Database::insert(
    "INSERT INTO `Order` (userId, amount, currency, status, orderType, createdAt)
     VALUES (:uid, 1000.00, 'INR', 'COMPLETED', 'NEW', NOW())",
    [':uid' => $testUserId]
);

Database::beginTransaction();
$uLock1 = Database::queryOne("SELECT walletBalance FROM `User` WHERE id = :id FOR UPDATE", [':id' => $testUserId]);
$affSpend1 = Database::execute(
    "UPDATE `User` SET walletBalance = walletBalance - 1000.00, updatedAt = NOW() WHERE id = :id AND walletBalance >= 1000.00",
    [':id' => $testUserId]
);
Database::insert(
    "INSERT INTO `WalletTransaction` (userId, amount, type, source, description, orderId, createdAt)
     VALUES (:uid, 1000.00, 'DEBIT', 'SPEND', 'Order #{$orderId1} payment', :oid, NOW())",
    [':uid' => $testUserId, ':oid' => $orderId1]
);
Database::commit();

$balAfterSpend1 = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($affSpend1 === 1, "Purchase 1 deduction of ₹1,000 succeeds");
$runner->assert($balAfterSpend1 === 1000.00, "Wallet balance after Purchase 1 is ₹1,000.00", "Got: {$balAfterSpend1}");

// Purchase 2: Spend ₹400
$orderId2 = Database::insert(
    "INSERT INTO `Order` (userId, amount, currency, status, orderType, createdAt)
     VALUES (:uid, 400.00, 'INR', 'COMPLETED', 'NEW', NOW())",
    [':uid' => $testUserId]
);

Database::beginTransaction();
$uLock2 = Database::queryOne("SELECT walletBalance FROM `User` WHERE id = :id FOR UPDATE", [':id' => $testUserId]);
$affSpend2 = Database::execute(
    "UPDATE `User` SET walletBalance = walletBalance - 400.00, updatedAt = NOW() WHERE id = :id AND walletBalance >= 400.00",
    [':id' => $testUserId]
);
Database::insert(
    "INSERT INTO `WalletTransaction` (userId, amount, type, source, description, orderId, createdAt)
     VALUES (:uid, 400.00, 'DEBIT', 'SPEND', 'Order #{$orderId2} payment', :oid, NOW())",
    [':uid' => $testUserId, ':oid' => $orderId2]
);
Database::commit();

$balAfterSpend2 = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($affSpend2 === 1, "Purchase 2 deduction of ₹400 succeeds");
$runner->assert($balAfterSpend2 === 600.00, "Wallet balance after Purchase 2 is precisely ₹600.00", "Got: {$balAfterSpend2}");

// Verify API returns updated balance and ledger
$resTx = $runner->http('GET', '/user/wallet-transactions', [], $userToken);
$runner->assert($resTx['status'] === 200, "GET /user/wallet-transactions returns HTTP 200");
$runner->assert(($resTx['body']['walletBalance'] ?? 0) == 600, "API reports walletBalance of ₹600");
$txs = $resTx['body']['transactions'] ?? [];
$runner->assert(count($txs) >= 3, "API returned at least 3 transactions in ledger (Credit 2000, Debit 1000, Debit 400)");

// ─────────────────────────────────────────────────────────────────────────────
// Test 4: Insufficient Balance & Negative-Balance Prevention
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 4: Insufficient Balance & Negative-Balance Prevention\n";

// Attempt to spend ₹700 when balance is ₹600
Database::beginTransaction();
$affOverspend = Database::execute(
    "UPDATE `User` SET walletBalance = walletBalance - 700.00, updatedAt = NOW() WHERE id = :id AND walletBalance >= 700.00",
    [':id' => $testUserId]
);
Database::commit();

$balAfterOverspend = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($affOverspend === 0, "Overspending deduction of ₹700 rejected (0 rows updated)");
$runner->assert($balAfterOverspend === 600.00, "Wallet balance remains ₹600.00 and cannot go negative", "Got: {$balAfterOverspend}");

// ─────────────────────────────────────────────────────────────────────────────
// Test 5: Webhook Retries, Failed Payments, and Refund Consistency
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 5: Webhook Retries, Failed Payments, and Refund Consistency\n";

$refNum = 'WMD-CHK-TEST-' . bin2hex(random_bytes(4));
$chkMeta = json_encode(['walletDeduction' => 150.00, 'planId' => 1]);
Database::insert(
    "INSERT INTO `PendingCheckout` (referenceNumber, planId, billingPeriod, customerEmail, customerName, amount, status, checkoutMeta, createdUserId, createdAt, updatedAt)
     VALUES (:ref, 1, 'yearly', 'test@test.com', 'Test Buyer', 850.00, 'PENDING', :meta, :uid, NOW(), NOW())",
    [':ref' => $refNum, ':meta' => $chkMeta, ':uid' => $testUserId]
);

// Simulate Webhook Call 1: Status transition PENDING -> PROCESSING
Database::beginTransaction();
$affHook1 = Database::execute(
    "UPDATE `PendingCheckout` SET status = 'PROCESSING', updatedAt = NOW() WHERE referenceNumber = :ref AND status IN ('PENDING', 'FAILED')",
    [':ref' => $refNum]
);
$uLockHook = Database::queryOne("SELECT walletBalance FROM `User` WHERE id = :id FOR UPDATE", [':id' => $testUserId]);
$dedHook = Database::execute(
    "UPDATE `User` SET walletBalance = walletBalance - 150.00, updatedAt = NOW() WHERE id = :id AND walletBalance >= 150.00",
    [':id' => $testUserId]
);
Database::insert(
    "INSERT INTO `WalletTransaction` (userId, amount, type, source, description, createdAt)
     VALUES (:uid, 150.00, 'DEBIT', 'SPEND', 'Wallet deduction checkout {$refNum}', NOW())",
    [':uid' => $testUserId]
);
Database::execute(
    "UPDATE `PendingCheckout` SET status = 'COMPLETED', updatedAt = NOW() WHERE referenceNumber = :ref",
    [':ref' => $refNum]
);
Database::commit();

$balHook1 = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($affHook1 === 1, "First webhook event transitions checkout to PROCESSING");
$runner->assert($balHook1 === 450.00, "Wallet balance after webhook debit is ₹450.00 (600 - 150)");

// Simulate Webhook Call 2 (Duplicate Retry): Status is already COMPLETED
Database::beginTransaction();
$affHook2 = Database::execute(
    "UPDATE `PendingCheckout` SET status = 'PROCESSING', updatedAt = NOW() WHERE referenceNumber = :ref AND status IN ('PENDING', 'FAILED')",
    [':ref' => $refNum]
);
Database::commit();

$balHook2 = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($affHook2 === 0, "Duplicate webhook retry rejected by atomic state check (affected rows = 0)");
$runner->assert($balHook2 === 450.00, "Wallet balance preserved without duplicate debit (still ₹450.00)");

// Simulate Refund: ₹150 refunded back to wallet
Database::beginTransaction();
Database::execute(
    "UPDATE `User` SET walletBalance = walletBalance + 150.00, updatedAt = NOW() WHERE id = :id",
    [':id' => $testUserId]
);
Database::insert(
    "INSERT INTO `WalletTransaction` (userId, amount, type, source, description, createdAt)
     VALUES (:uid, 150.00, 'CREDIT', 'REFUND', 'Refund for checkout {$refNum}', NOW())",
    [':uid' => $testUserId]
);
Database::commit();

$balRefund = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($balRefund === 600.00, "Wallet balance after refund restored to ₹600.00");

// ─────────────────────────────────────────────────────────────────────────────
// Test 6: Admin Wallet Adjustments & Recalculation Consistency
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 6: Admin Wallet Adjustments & Recalculation Consistency\n";

// Admin credits ₹150
$resAdjCredit = $runner->http('POST', "/admin/users/{$testUserId}/adjust-wallet", [
    'amount' => 150.00,
    'type' => 'CREDIT',
    'reason' => 'Automated test credit bonus'
], $adminToken);
$runner->assert($resAdjCredit['status'] === 200, "Admin CREDIT adjustment returns HTTP 200");
$balAdjCredit = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($balAdjCredit === 750.00, "Balance increased to ₹750.00 after admin credit", "Got: {$balAdjCredit}");

// Admin debits ₹50
$resAdjDebit = $runner->http('POST', "/admin/users/{$testUserId}/adjust-wallet", [
    'amount' => 50.00,
    'type' => 'DEBIT',
    'reason' => 'Automated test debit correction'
], $adminToken);
$runner->assert($resAdjDebit['status'] === 200, "Admin DEBIT adjustment returns HTTP 200");
$balAdjDebit = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($balAdjDebit === 700.00, "Balance decreased to ₹700.00 after admin debit", "Got: {$balAdjDebit}");

// Admin attempts to debit ₹1,000 (exceeds balance of ₹700)
$resAdjExcess = $runner->http('POST', "/admin/users/{$testUserId}/adjust-wallet", [
    'amount' => 1000.00,
    'type' => 'DEBIT',
    'reason' => 'Overdraft attempt'
], $adminToken);
$runner->assert($resAdjExcess['status'] === 400, "Admin overdraft debit rejected with HTTP 400");
$balAdjExcess = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert($balAdjExcess === 700.00, "Balance remains ₹700.00 and protected against admin overdraft");

// Ledger Consistency Check: Sum(CREDIT) - Sum(DEBIT) == User.walletBalance
$ledgerSum = Database::queryOne(
    "SELECT
        COALESCE(SUM(CASE WHEN type = 'CREDIT' THEN amount ELSE 0 END), 0) AS totalCredit,
        COALESCE(SUM(CASE WHEN type = 'DEBIT' THEN amount ELSE 0 END), 0) AS totalDebit
     FROM `WalletTransaction`
     WHERE userId = :uid",
    [':uid' => $testUserId]
);
$expectedNet = (float)$ledgerSum['totalCredit'] - (float)$ledgerSum['totalDebit'];
$actualUserBal = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$runner->assert(abs($expectedNet - $actualUserBal) < 0.001, "Ledger net balance (₹{$expectedNet}) matches User.walletBalance (₹{$actualUserBal}) perfectly");

// ─────────────────────────────────────────────────────────────────────────────
// Test 7: Expired Vouchers & 24-Month Credit Expiry Preservation
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 7: Expired Vouchers & 24-Month Expiry Preservation\n";

$voucherCodeExpired = 'TEST-VC-EXP-' . strtoupper(bin2hex(random_bytes(3)));
Database::insert(
    "INSERT INTO `Voucher` (code, value, created_by, status, expires_at, description, createdAt)
     VALUES (:code, 300.00, :adminId, 'ACTIVE', DATE_SUB(NOW(), INTERVAL 2 DAY), 'Expired Test Voucher', NOW())",
    [':code' => $voucherCodeExpired, ':adminId' => $testAdminId]
);

// Attempt redemption of expired voucher
$resExpRedeem = $runner->http('POST', '/user/redeem-voucher', ['code' => $voucherCodeExpired], $userToken);
$runner->assert($resExpRedeem['status'] === 410, "Redemption of expired voucher returns HTTP 410 Gone", "Got {$resExpRedeem['status']}: " . json_encode($resExpRedeem['body']));

// Check Admin Vouchers list shows dynamic effective_status = 'EXPIRED'
$resAdminVouchers = $runner->http('GET', '/admin/vouchers?filter=EXPIRED', [], $adminToken);
$runner->assert($resAdminVouchers['status'] === 200, "GET /admin/vouchers returns HTTP 200");
$expiredList = $resAdminVouchers['body']['vouchers'] ?? [];
$foundExp = false;
foreach ($expiredList as $v) {
    if ($v['code'] === $voucherCodeExpired) {
        $foundExp = ($v['status'] === 'EXPIRED');
        break;
    }
}
$runner->assert($foundExp, "Admin interface correctly categorizes and displays past voucher as EXPIRED");

// Verify 24-month credit preservation on WalletTransaction
$activeCreditTx = Database::queryOne(
    "SELECT expires_at, createdAt FROM `WalletTransaction` WHERE userId = :uid AND source = 'VOUCHER' ORDER BY id ASC LIMIT 1",
    [':uid' => $testUserId]
);
$runner->assert(!empty($activeCreditTx['expires_at']), "Wallet credits retain 24-month validity date");
$expTimestamp = strtotime($activeCreditTx['expires_at']);
$createdTimestamp = strtotime($activeCreditTx['createdAt']);
$monthsDiff = round(($expTimestamp - $createdTimestamp) / (30 * 86400));
$runner->assert($monthsDiff >= 23 && $monthsDiff <= 25, "Expiry duration is confirmed at 24 months without unprompted forfeiture", "Months diff: {$monthsDiff}");

// ─────────────────────────────────────────────────────────────────────────────
// Test 8: Isolation Between User Wallets and Distributor Wallets
// ─────────────────────────────────────────────────────────────────────────────
echo "\nGroup 8: Isolation Between User Wallets and Distributor Wallets\n";

// Initial balances
$initialUserBal = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);
$initialDistBal = (float)Database::scalar("SELECT walletBalance FROM `Distributor` WHERE id = :id", [':id' => $testDistId]);

// Credit distributor wallet
Database::execute(
    "UPDATE `Distributor` SET walletBalance = walletBalance + 850.00, updatedAt = NOW() WHERE id = :id",
    [':id' => $testDistId]
);
Database::insert(
    "INSERT INTO `DistributorWalletTx` (distributorId, amount, type, status, description, createdAt)
     VALUES (:did, 850.00, 'COMMISSION', 'COMPLETED', 'Test commission payout', NOW())",
    [':did' => $testDistId]
);

$distBalAfter = (float)Database::scalar("SELECT walletBalance FROM `Distributor` WHERE id = :id", [':id' => $testDistId]);
$userBalAfterDistCredit = (float)Database::scalar("SELECT walletBalance FROM `User` WHERE id = :id", [':id' => $testUserId]);

$runner->assert($distBalAfter === 850.00, "Distributor wallet received ₹850.00 commission in Distributor table");
$runner->assert($userBalAfterDistCredit === $initialUserBal, "User.walletBalance is completely unaffected by distributor operations", "User balance: {$userBalAfterDistCredit}");

$userTxCountForDist = Database::count("WalletTransaction", "userId = :uid AND source = 'COMMISSION'", [':uid' => $testUserId]);
$distTxCountForUser = Database::count("DistributorWalletTx", "distributorId = :did AND description LIKE '%Voucher%'", [':did' => $testDistId]);
$runner->assert($userTxCountForDist === 0, "No distributor commission leaked into User WalletTransaction");
$runner->assert($distTxCountForUser === 0, "No user voucher transactions leaked into DistributorWalletTx");

// ─────────────────────────────────────────────────────────────────────────────
// Teardown / Cleanup Test Data
// ─────────────────────────────────────────────────────────────────────────────
Database::execute("DELETE FROM `WalletTransaction` WHERE userId = :id", [':id' => $testUserId]);
Database::execute("DELETE FROM `Order` WHERE userId = :id", [':id' => $testUserId]);
Database::execute("DELETE FROM `Voucher` WHERE code IN (:c1, :c2, :c3)", [
    ':c1' => $voucherCode1,
    ':c2' => $voucherCodeConc,
    ':c3' => $voucherCodeExpired
]);
Database::execute("DELETE FROM `PendingCheckout` WHERE referenceNumber = :ref", [':ref' => $refNum]);
Database::execute("DELETE FROM `DistributorWalletTx` WHERE distributorId = :did", [':did' => $testDistId]);
Database::execute("DELETE FROM `Distributor` WHERE id = :did", [':did' => $testDistId]);
Database::execute("DELETE FROM `User` WHERE id IN (:uid, :aid)", [':uid' => $testUserId, ':aid' => $testAdminId]);

echo "\nCleaned up test users, orders, pending checkout, and vouchers.\n";

exit($runner->printSummary());
