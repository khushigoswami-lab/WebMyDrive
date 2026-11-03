<?php
/**
 * DistributorController — Mirrors src/controllers/DistributorController.ts
 *
 * Routes:
 *   POST /api/distributor/onboard       [auth]
 *   GET  /api/distributor/dashboard     [auth]
 *   GET  /api/distributor/history       [auth]
 *   POST /api/distributor/qa-sale       [auth]
 *   POST /api/distributor/request-payout[auth]
 *   GET  /api/distributor/payouts       [auth]
 *   GET  /api/distributor/wallet        [auth]
 *   GET  /api/distributor/customers     [auth]
 *   GET  /api/distributor/earnings      [auth]
 */

declare(strict_types=1);

class DistributorController
{
    private function requireDistributor(Request $req): int
    {
        $userId = $req->user['userId'] ?? null;
        $role = $req->user['role'] ?? '';

        if (!$userId || $role !== 'DISTRIBUTOR') {
            Response::error('Forbidden — distributor only', 403);
        }
        // Distributor IDs are stored as negative in JWT
        return abs((int) $userId);
    }

    public function onboard(Request $req): void
    {
        $userId = $req->user['userId'] ?? null;
        $email = (string) ($req->body['email'] ?? '');

        if (!$userId)
            Response::error('Unauthorized', 401);
        if (!$email)
            Response::error('Email is required', 400);

        $dist = DistributorService::onboard((int) $userId, $email);
        Response::json(['success' => true, 'distributor' => $dist]);
    }

    public function getDashboard(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);

        $dist = Database::queryOne('SELECT * FROM "Distributor" WHERE id = :id', [':id' => $distributorId]);
        if (!$dist)
            Response::error('Distributor not found', 404);

        $salesCount = Database::count('"DistributorSale"', 'distributorId = :id', [':id' => $distributorId]);
        $custCount = (int) (Database::scalar(
            'SELECT COUNT(DISTINCT u.id) FROM `User` u
             WHERE u.distributorId = :id1 OR u.id IN (SELECT purchasingUserId FROM `DistributorSale` WHERE distributorId = :id2)',
            [':id1' => $distributorId, ':id2' => $distributorId]
        ) ?? 0);
        $commission = (float) (Database::scalar(
            'SELECT COALESCE(SUM(commissionEarned), 0) FROM "DistributorSale" WHERE distributorId = :id',
            [':id' => $distributorId]
        ) ?? 0);

        $activeLink = ReferralLinkService::getActiveLink($distributorId, 'DISTRIBUTOR');
        $config = ConfigService::getDistributorConfig();

        $promoRow = Database::queryOne(
            'SELECT pc.code FROM `DistributorPromoCode` dpc
             JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
             WHERE dpc.distributorId = :id AND dpc.isActive = 1
             ORDER BY dpc.assignedAt DESC, dpc.id DESC LIMIT 1',
            [':id' => $distributorId]
        );

        $userToken = null;
        $linkedId = AuthController::ensureLinkedUserForDistributor($dist);
        if ($linkedId) {
            $userToken = JwtHelper::generateToken($linkedId, 'USER');
        }

        $tierProgress = DistributorService::buildTierProgress($dist, $config);
        $resolvedPromoCode = $promoRow['code'] ?? $activeLink['code'] ?? null;

        Response::json([
            'distributor' => [
                'id' => (int) $dist['id'],
                'name' => $dist['name'],
                'email' => $dist['displayEmail'] ?? $dist['email'],
                'tier' => $dist['tier'] ?? null,
                'status' => $dist['status'],
                'walletBalance' => (float) $dist['walletBalance'],
                'revenueThisYear' => (float) ($dist['revenueThisYear'] ?? 0),
                'newOrdersRevenueThisYear' => (float) ($dist['newOrdersRevenueThisYear'] ?? 0),
                'renewalRevenueThisYear' => (float) ($dist['renewalRevenueThisYear'] ?? 0),
                'commissionRate' => $tierProgress['current']['rate'] ?? 0.10,
                'commissionRatePct' => $tierProgress['current']['ratePct'] ?? 10,
                'commissionPct' => $tierProgress['current']['ratePct'] ?? 10,
                'totalCustomers' => $custCount,
                'totalSales' => $salesCount,
                'totalCommission' => $commission,
                'referralCode' => $resolvedPromoCode ?: $activeLink['code'],
                'originalReferralCode' => $activeLink['code'],
                'promoCode' => $resolvedPromoCode,
                'entityType'        => $dist['entityType']        ?? null,
                'panNumber'         => $dist['panNumber']         ?? null,
                'gstin'             => $dist['gstin']             ?? null,
                'bankAccountHolder' => $dist['bankAccountHolder'] ?? null,
                'bankName'          => $dist['bankName']          ?? null,
                'bankAccountNumber' => $dist['bankAccountNumber'] ?? null,
                'bankIfscCode'      => $dist['bankIfscCode']      ?? null,
                'bankAccountType'   => $dist['bankAccountType']   ?? null,
                'upiId'             => $dist['upiId']             ?? null,
            ],
            'tierProgress' => $tierProgress,
            'nextTier' => $tierProgress['nextTier'],
            'promoCode' => $resolvedPromoCode,
            'promoDiscounts' => $config['promoDiscounts'] ?? [],
            'payoutConfig' => $config['payoutConfig'] ?? ['tdsEnabled' => false, 'tdsRate' => 10, 'minPayoutAmount' => 5000],
            'userToken' => $userToken,
        ]);
    }

    public function getPromoCodeHistory(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);

        $rows = Database::query(
            'SELECT dpc.id, dpc.isActive, dpc.isFestive, dpc.assignedAt, dpc.revokedAt, dpc.note,
                    pc.code, pc.name, pc.discountPercent, pc.status AS promoStatus, pc.expiresAt
             FROM `DistributorPromoCode` dpc
             JOIN `PromoCode` pc ON pc.id = dpc.promoCodeId
             WHERE dpc.distributorId = :id
             ORDER BY dpc.assignedAt DESC',
            [':id' => $distributorId]
        );

        Response::json(['history' => $rows]);
    }

    public function getHistory(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $history = DistributorService::getSalesHistory($distributorId);
        Response::json(['history' => $history]);
    }

    public function simulateSale(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $userId = (int) ($req->body['userId'] ?? 0);
        $orderId = (int) ($req->body['orderId'] ?? 0);
        $amount = (float) ($req->body['amount'] ?? 0);

        if (!$userId || !$orderId || $amount <= 0) {
            Response::error('userId, orderId, and amount are required', 400);
        }

        DistributorService::processSale($distributorId, $userId, $orderId, $amount);
        Response::json(['success' => true, 'message' => 'Sale simulated']);
    }

    public function getSettings(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $dist = Database::queryOne(
            'SELECT d.linkedUserId FROM "Distributor" d WHERE d.id = :id',
            [':id' => $distributorId]
        );
        $app = $dist && $dist['linkedUserId'] ? Database::queryOne(
            'SELECT panFilePath, aadharFilePath, gstFilePath FROM "DistributorApplication"
             WHERE linkedUserId = :uid AND status = \'APPROVED\'
             ORDER BY id DESC LIMIT 1',
            [':uid' => $dist['linkedUserId']]
        ) : null;
        Response::json([
            'kyc' => [
                'hasPan'    => !empty($app['panFilePath'])    && file_exists($app['panFilePath']),
                'hasAadhar' => !empty($app['aadharFilePath']) && file_exists($app['aadharFilePath']),
                'hasGst'    => !empty($app['gstFilePath'])    && file_exists($app['gstFilePath']),
            ],
        ]);
    }

    public function updateSettings(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);

        $holder  = trim((string) ($req->body['bankAccountHolder'] ?? ''));
        $bank    = trim((string) ($req->body['bankName'] ?? ''));
        $account = trim((string) ($req->body['bankAccountNumber'] ?? ''));
        $ifsc    = strtoupper(trim((string) ($req->body['bankIfscCode'] ?? '')));
        $type    = in_array($req->body['bankAccountType'] ?? '', ['SAVINGS', 'CURRENT'], true)
                   ? $req->body['bankAccountType'] : 'SAVINGS';
        $upi     = trim((string) ($req->body['upiId'] ?? '')) ?: null;

        if (!$holder || !$bank || !$account) {
            Response::error('Account holder, bank name, and account number are required.', 400);
        }
        if (!preg_match('/^[A-Z]{4}0[A-Z0-9]{6}$/', $ifsc)) {
            Response::error('Invalid IFSC code format.', 400);
        }

        Database::execute(
            'UPDATE "Distributor" SET bankAccountHolder = :h, bankName = :b, bankAccountNumber = :a,
             bankIfscCode = :i, bankAccountType = :t, upiId = :u, updatedAt = :now WHERE id = :id',
            [':h' => $holder, ':b' => $bank, ':a' => $account, ':i' => $ifsc,
             ':t' => $type, ':u' => $upi, ':now' => date('Y-m-d H:i:s'), ':id' => $distributorId]
        );
        Response::json(['success' => true]);
    }

    public function requestPayout(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $amount = (float) ($req->body['amount'] ?? 0);

        // Accept invoice file if provided (multipart)
        $invoicePath = null;
        if (!empty($_FILES['invoiceFile']) && $_FILES['invoiceFile']['error'] === UPLOAD_ERR_OK) {
            $dir = '/home1/wmdadmin/secure_uploads/distributor-payouts/' . $distributorId;
            if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
                $dir = BASE_PATH . '/storage/distributor-payouts/' . $distributorId;
                if (!is_dir($dir)) @mkdir($dir, 0755, true);
            }
            $mime = mime_content_type($_FILES['invoiceFile']['tmp_name']) ?: '';
            if ($mime === 'application/pdf') {
                $dest = $dir . '/invoice_' . time() . '.pdf';
                if (@move_uploaded_file($_FILES['invoiceFile']['tmp_name'], $dest)) {
                    @chmod($dest, 0644);
                    $invoicePath = $dest;
                }
            }
        }

        $result = DistributorService::requestPayout($distributorId, $amount, $invoicePath);
        Response::json($result);
    }

    public function getPayouts(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $payouts = Database::query(
            'SELECT id, distributorId, amount, type, status, description, invoicePath IS NOT NULL AS hasInvoice,
                    utrNumber, adminNote, createdAt
             FROM "DistributorWalletTx"
             WHERE distributorId = :id AND type = \'PAYOUT\' ORDER BY createdAt DESC',
            [':id' => $distributorId]
        );
        Response::json(['payouts' => $payouts]);
    }

    public function getWallet(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $dist = Database::queryOne('SELECT walletBalance FROM "Distributor" WHERE id = :id', [':id' => $distributorId]);
        $txs = Database::query(
            'SELECT * FROM "DistributorWalletTx" WHERE distributorId = :id ORDER BY createdAt DESC LIMIT 50',
            [':id' => $distributorId]
        );
        Response::json([
            'walletBalance' => (float) ($dist['walletBalance'] ?? 0),
            'transactions' => $txs,
        ]);
    }

    public function getCustomers(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);
        $customers = Database::query(
            "SELECT DISTINCT
                u.id,
                u.name,
                u.email,
                u.phone,
                u.walletBalance,
                u.createdAt,
                COALESCE(w.status, 'ACTIVE') AS wsStatus,
                COALESCE(p.name, '—') AS planName,
                COALESCE((
                    SELECT SUM(ds.commissionEarned) 
                    FROM `DistributorSale` ds 
                    WHERE ds.purchasingUserId = u.id AND ds.distributorId = :id1
                ), 0) AS commission,
                COALESCE((
                    SELECT SUM(ds.amount)
                    FROM `DistributorSale` ds 
                    WHERE ds.purchasingUserId = u.id AND ds.distributorId = :id2
                ), 0) AS totalSpent
            FROM `User` u
            LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
            LEFT JOIN `Plan` p ON p.id = w.planId
            WHERE u.distributorId = :id3 
               OR u.id IN (SELECT purchasingUserId FROM `DistributorSale` WHERE distributorId = :id4)
            ORDER BY u.createdAt DESC",
            [
                ':id1' => $distributorId,
                ':id2' => $distributorId,
                ':id3' => $distributorId,
                ':id4' => $distributorId
            ]
        );
        Response::json(['customers' => $customers]);
    }

    public function getEarningsStats(Request $req): void
    {
        $distributorId = $this->requireDistributor($req);

        $totalCommission = (float) (Database::scalar(
            'SELECT COALESCE(SUM(commissionEarned), 0) FROM "DistributorSale" WHERE distributorId = :id',
            [':id' => $distributorId]
        ) ?? 0);

        $pending = (float) (Database::scalar(
            'SELECT COALESCE(SUM(ABS(amount)), 0) FROM "DistributorWalletTx" WHERE distributorId = :id AND type = \'PAYOUT\' AND status = \'PENDING\'',
            [':id' => $distributorId]
        ) ?? 0);

        $salesByYear = Database::query(
            'SELECT saleYear, COUNT(*) AS count, SUM(commissionEarned) AS commission
             FROM "DistributorSale" WHERE distributorId = :id GROUP BY saleYear ORDER BY saleYear',
            [':id' => $distributorId]
        );

        $dist = Database::queryOne('SELECT * FROM "Distributor" WHERE id = :id', [':id' => $distributorId]);
        $tierProgress = $dist ? DistributorService::buildTierProgress($dist) : null;

        Response::json([
            'totalCommission' => $totalCommission,
            'pendingPayout' => $pending,
            'salesByYear' => $salesByYear,
            'tier' => $dist['tier'] ?? null,
            'tierProgress' => $tierProgress,
        ]);
    }

    // ── Admin payout management ───────────────────────────────────────────────

    public function adminListPayouts(Request $req): void
    {
        $status = (string) ($req->query['status'] ?? '');
        $where = 'WHERE t.type = \'PAYOUT\'';
        $params = [];
        if ($status !== '') {
            $where .= ' AND t.status = :s';
            $params[':s'] = strtoupper($status);
        }
        $rows = Database::query(
            "SELECT t.id, t.distributorId, d.name AS distributorName, d.email AS distributorEmail,
                    t.amount, t.status, t.invoicePath IS NOT NULL AS hasInvoice,
                    t.utrNumber, t.adminNote, t.createdAt
             FROM \"DistributorWalletTx\" t
             JOIN \"Distributor\" d ON d.id = t.distributorId
             $where
             ORDER BY t.createdAt DESC",
            $params
        );
        Response::json(['payouts' => $rows]);
    }

    public function adminUpdatePayout(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $newStatus = strtoupper((string) ($req->body['status'] ?? ''));
        $utrNumber = trim((string) ($req->body['utrNumber'] ?? '')) ?: null;
        $adminNote = $req->body['adminNote'] ?? null;

        try {
            $result = DistributorService::updatePayoutStatus($id, $newStatus, $utrNumber, $adminNote, 'admin');
            Logger::info("[AdminPayout] id=$id status -> $newStatus by admin=" . ($req->user['userId'] ?? '?'));
            Response::json($result);
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 400);
        }
    }

    /**
     * Email link handler — GET shows confirm page, POST executes approve/reject.
     */
    public function emailPayoutAction(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $action = strtolower((string) ($req->params['action'] ?? ''));
        $token = (string) ($req->query['token'] ?? $req->body['token'] ?? '');

        if (!in_array($action, ['approve', 'reject'], true)) {
            PayoutActionService::renderResultPage('Invalid Link', 'This payout action link is not valid.', false);
        }

        if (!PayoutActionService::verifyToken($id, $action, $token)) {
            PayoutActionService::renderResultPage('Link Expired', 'This approve/reject link is invalid or has expired.', false);
        }

        $tx = DistributorService::getPayoutForAction($id);
        if (!$tx) {
            PayoutActionService::renderResultPage('Not Found', 'This payout request could not be found.', false);
        }

        if ($req->method === 'GET') {
            if (($tx['status'] ?? '') !== 'PENDING') {
                $status = (string) ($tx['status'] ?? 'processed');
                PayoutActionService::renderResultPage(
                    'Already Processed',
                    "This payout request was already marked as {$status}.",
                    ($tx['status'] ?? '') === 'COMPLETED'
                );
            }
            PayoutActionService::renderConfirmPage($tx, $action, $token);
        }

        if (($tx['status'] ?? '') !== 'PENDING') {
            $status = (string) ($tx['status'] ?? 'processed');
            PayoutActionService::renderResultPage(
                'Already Processed',
                "This payout request was already marked as {$status}.",
                ($tx['status'] ?? '') === 'COMPLETED'
            );
        }

        $newStatus = $action === 'approve' ? 'COMPLETED' : 'FAILED';
        $adminNote = $action === 'approve'
            ? 'Approved via email link'
            : 'Rejected via email link';

        try {
            DistributorService::updatePayoutStatus($id, $newStatus, null, $adminNote, 'email');
        } catch (RuntimeException $e) {
            PayoutActionService::renderResultPage('Action Failed', $e->getMessage(), false);
        }

        $amount = number_format(abs((float) ($tx['amount'] ?? 0)), 2);
        if ($action === 'approve') {
            PayoutActionService::renderResultPage(
                'Payout Approved',
                "Payout request #{$id} for Rs {$amount} has been approved successfully.",
                true
            );
        }

        PayoutActionService::renderResultPage(
            'Payout Rejected',
            "Payout request #{$id} for Rs {$amount} has been rejected. The amount was returned to the distributor wallet.",
            true
        );
    }

    public function adminDownloadInvoice(Request $req): void
    {
        $id = (int) ($req->params['id'] ?? 0);
        $tx = Database::queryOne('SELECT invoicePath FROM "DistributorWalletTx" WHERE id = :id', [':id' => $id]);
        if (!$tx) Response::error('Not found', 404);
        $path = $tx['invoicePath'];
        if (!$path || !file_exists($path)) Response::error('Invoice not found', 404);

        $mime = mime_content_type($path) ?: 'application/pdf';
        header('Content-Type: ' . $mime);
        header('Content-Disposition: inline; filename="invoice-' . $id . '.pdf"');
        header('Content-Length: ' . filesize($path));
        readfile($path);
        exit;
    }
}
