<?php
/**
 * QuotationController
 *  Admin:  list / approve / reject auto-generated quotations
 *  Portal: start an online payment for a PENDING invoice (Zoho Payments widget session)
 */

declare(strict_types=1);

class QuotationController
{
    // ── Admin ─────────────────────────────────────────────────────────────────

    private static function assertCanManage(Request $req): void
    {
        $role = strtoupper((string) ($req->user['role'] ?? ''));
        if ($role === 'SUPERADMIN') {
            return;
        }
        $adminId = (int) ($req->user['userId'] ?? 0);
        $perms = ConfigService::getEffectiveRolePermissions($adminId, $role);
        $inv = strtolower((string) ($perms['invoices'] ?? 'none'));
        if (!in_array($inv, ['full', 'limited'], true)) {
            Response::error('Forbidden: you do not have permission to manage quotations', 403);
        }
    }

    public function adminList(Request $req): void
    {
        self::assertCanManage($req);
        QuotationService::ensureSchema();

        $status = strtoupper(trim((string) ($req->query['status'] ?? '')));
        $where = '';
        $params = [];
        if ($status !== '' && $status !== 'ALL') {
            $where = 'WHERE q.status = :s';
            $params[':s'] = $status;
        }

        $kind = strtoupper(trim((string) ($req->query['kind'] ?? '')));
        if ($kind !== '') {
            $where .= ($where === '' ? 'WHERE' : ' AND') . ' q.kind = :k';
            $params[':k'] = $kind;
        }

        $rows = Database::query(
            "SELECT q.*, u.name AS userName, u.email AS userEmail, u.companyName,
                    u.phone, u.recoveryPhone, u.recoveryEmail,
                    u.storageUsed, u.storageLimit,
                    i.invoiceNumber, i.status AS invoiceStatus
               FROM `quotations` q
               JOIN `User` u ON u.id = q.userId
               LEFT JOIN `invoices` i ON i.id = q.invoiceId
               $where
              ORDER BY FIELD(q.status,'PENDING_APPROVAL','APPROVED','REJECTED'), q.createdAt DESC, q.id DESC
              LIMIT 1000",
            $params
        );
        $itemsByQuote = [];
        if (!empty($rows)) {
            $ids = implode(',', array_map(static fn($r) => (int) $r['id'], $rows));
            foreach (Database::query("SELECT * FROM `quotation_items` WHERE quotationId IN ($ids) ORDER BY periodYear ASC, id ASC") as $it) {
                $itemsByQuote[(int) $it['quotationId']][] = $it;
            }
        }
        foreach ($rows as &$r) {
            $r['items'] = $itemsByQuote[(int) $r['id']] ?? [];
            $r['years'] = array_values(array_filter(array_map(static fn($i) => $i['periodYear'] !== null ? (int) $i['periodYear'] : null, $r['items'])));
            $r['followupCount'] = (int) ($r['followupCount'] ?? 0);
            $r['lastFollowedUpAt'] = $r['lastFollowedUpAt'] ?? null;
            $r['storageUsed'] = isset($r['storageUsed']) ? (int) $r['storageUsed'] : null;
            $r['storageLimit'] = isset($r['storageLimit']) ? (int) $r['storageLimit'] : null;
            $r['expired'] = !empty($r['expiresAt']) && in_array($r['status'], ['APPROVED', 'ACCEPTED'], true) && strtotime((string) $r['expiresAt']) < time();
            $tok = (string) ($r['token'] ?? '');
            $st = (string) ($r['status'] ?? '');
            $r['quoteLink']   = ($tok !== '' && !in_array($st, ['REJECTED', 'PENDING_APPROVAL'], true)) ? QuotationService::quoteLink($tok) : null;
            $r['paymentLink'] = ($tok !== '' && !in_array($st, ['REJECTED', 'PENDING_APPROVAL'], true)) ? QuotationService::paymentLink($tok) : null;
            unset($r['token']);
        }
        unset($r);
        Response::json(['quotations' => $rows]);
    }

    /** GET /api/admin/zoho/contacts?q=... */
    public function adminSearchZohoContacts(Request $req): void
    {
        self::assertCanManage($req);
        $q = trim((string) ($req->query['q'] ?? ''));
        if (strlen($q) < 2) {
            Response::json(['contacts' => []]);
        }
        $contacts = ZohoBooksService::searchContacts($q);
        Response::json(['contacts' => $contacts]);
    }

    /** POST /api/admin/users/:id/zoho-contact { booksCustomerId: string|null } */
    public function adminLinkZohoContact(Request $req): void
    {
        self::assertCanManage($req);
        $userId = (int) ($req->params['id'] ?? 0);
        if (!$userId) {
            Response::error('Invalid user ID', 400);
        }
        $booksId = trim((string) ($req->body['booksCustomerId'] ?? ''));
        SalesEntryService::ensureUserZohoColumns();
        Database::execute(
            'UPDATE `User` SET zohoBooksCustomerId = :bid WHERE id = :id',
            [':bid' => $booksId !== '' ? $booksId : null, ':id' => $userId]
        );
        $contact = ($booksId !== '') ? ZohoBooksService::findContactDetails(['booksCustomerId' => $booksId]) : null;
        Response::json([
            'success' => true,
            'zohoBooksCustomerId' => $booksId !== '' ? $booksId : null,
            'contact' => $contact,
        ]);
    }

    /** POST /api/admin/invoices/gaps/quote/preview { userId, years: number[] } */
    public function adminPreviewGapQuote(Request $req): void
    {
        self::assertCanManage($req);
        $years = is_array($req->body['years'] ?? null) ? $req->body['years'] : [];
        if (empty($years) && !empty($req->body['year'])) {
            $years = [(int) $req->body['year']];
        }
        try {
            $preview = QuotationService::previewGapQuote((int) ($req->body['userId'] ?? 0), $years);
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 409);
        }
        Response::json(['success' => true, 'preview' => $preview]);
    }

    /** POST /api/admin/invoices/gaps/quote { userId, years?, items?, rate?, discountPercent?, gstPercent?, planName?, autoApprove?, expiresInHours?, expiresAt? } */
    public function adminCreateGapQuote(Request $req): void
    {
        self::assertCanManage($req);
        $years = is_array($req->body['years'] ?? null) ? $req->body['years'] : [];
        if (empty($years) && !empty($req->body['year'])) {
            $years = [(int) $req->body['year']];
        }
        $items = is_array($req->body['items'] ?? null) ? $req->body['items'] : null;
        $overrides = [];
        foreach (['planName', 'rate', 'discountPercent', 'gstPercent'] as $k) {
            if (array_key_exists($k, $req->body)) {
                $overrides[$k] = $req->body[$k];
            }
        }
        $expiry = [];
        foreach (['expiresInHours', 'expiresAt'] as $k) {
            if (array_key_exists($k, $req->body)) {
                $expiry[$k] = $req->body[$k];
            }
        }
        $autoApprove = !array_key_exists('autoApprove', $req->body) || !empty($req->body['autoApprove']);
        $adminId = (int) ($req->user['userId'] ?? 0);
        try {
            $q = QuotationService::createGapQuote(
                (int) ($req->body['userId'] ?? 0),
                $years,
                $overrides ?: null,
                $autoApprove,
                $adminId,
                $items,
                $expiry ?: null,
                (string) ($req->body['invoiceMode'] ?? 'combined')
            );
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 409);
        }
        unset($q['token']);
        Response::json(['success' => true, 'quotation' => $q], 201);
    }

    /** POST /api/admin/quotations/:id/approve — generates the payment link (no invoice yet, no email). */
    public function adminApprove(Request $req): void
    {
        self::assertCanManage($req);
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('id is required', 400);
        try {
            $res = QuotationService::approve($id, (int) ($req->user['userId'] ?? 0), $req->body ?: null);
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 409);
        }
        Response::json(['success' => true] + $res);
    }

    /** POST /api/admin/quotations/:id/reject */
    public function adminReject(Request $req): void
    {
        self::assertCanManage($req);
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('id is required', 400);
        try {
            QuotationService::reject($id, (int) ($req->user['userId'] ?? 0));
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 409);
        }
        Response::json(['success' => true]);
    }

    /** POST /api/admin/quotations/:id/resend — fresh links with optional expiry (default never expires). */
    public function adminResend(Request $req): void
    {
        self::assertCanManage($req);
        $id = (int) ($req->params['id'] ?? 0);
        try {
            $res = QuotationService::resend($id, $req->body ?: null);
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 409);
        }
        Response::json(['success' => true] + $res);
    }

    /** POST /api/admin/quotations/:id/expiry { expiresInHours?: number|null, expiresAt?: string|null } */
    public function adminUpdateExpiry(Request $req): void
    {
        self::assertCanManage($req);
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('id is required', 400);
        try {
            $res = QuotationService::updateExpiry($id, $req->body ?: null);
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 409);
        }
        Response::json(['success' => true] + $res);
    }

    /** POST /api/admin/quotations/:id/followup { channel: 'whatsapp'|'email', message?: string } */
    public function adminLogFollowup(Request $req): void
    {
        self::assertCanManage($req);
        $id = (int) ($req->params['id'] ?? 0);
        if (!$id) Response::error('id is required', 400);
        $channel = strtolower(trim((string) ($req->body['channel'] ?? '')));
        if (!in_array($channel, ['whatsapp', 'email'], true)) {
            Response::error('channel must be whatsapp or email', 400);
        }
        $message = trim((string) ($req->body['message'] ?? ''));
        $adminId = (int) ($req->user['userId'] ?? 0);
        $adminName = (string) ($req->user['name'] ?? $req->user['email'] ?? 'Admin');
        try {
            $res = QuotationService::logFollowup($id, $channel, $message, $adminId, $adminName);
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 404);
        }
        Response::json(['success' => true] + $res);
    }

    /** POST /api/admin/quotations/:id/record-payment — customer paid outside the portal; runs the normal post-payment pipeline. */
    public function adminRecordPayment(Request $req): void
    {
        self::assertCanManage($req);
        $id = (int) ($req->params['id'] ?? 0);
        try {
            $res = QuotationService::finalizePaid($id, 'RECORDED_BY_ADMIN_' . (int) ($req->user['userId'] ?? 0));
        } catch (RuntimeException $e) {
            Response::error($e->getMessage(), 500);
        }
        if ($res === null) {
            Response::error('Quotation is not approved or already paid', 409);
        }
        Response::json(['success' => true] + $res);
    }

    /** Approve many at once: body { ids: number[] } */
    public function adminApproveBulk(Request $req): void
    {
        self::assertCanManage($req);
        $ids = is_array($req->body['ids'] ?? null) ? array_map('intval', $req->body['ids']) : [];
        $ok = 0;
        $errors = [];
        foreach (array_slice($ids, 0, 200) as $id) {
            try {
                QuotationService::approve($id, (int) ($req->user['userId'] ?? 0), $req->body ?: null);
                $ok++;
            } catch (RuntimeException $e) {
                $errors[] = "#{$id}: " . $e->getMessage();
            }
        }
        Response::json(['success' => true, 'approved' => $ok, 'errors' => $errors]);
    }

    // ── Customer-facing (public, token based — same pattern as /reactivate) ───

    private static function loadByToken(string $token): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/', $token)) {
            Response::error('This link is invalid or has expired.', 404);
        }
        QuotationService::ensureSchema();
        $q = Database::queryOne(
            'SELECT q.*, u.name AS userName, u.email AS userEmail, u.companyName
               FROM `quotations` q JOIN `User` u ON u.id = q.userId WHERE q.token = :t',
            [':t' => $token]
        );
        if (!$q || $q['status'] === 'REJECTED' || $q['status'] === 'PENDING_APPROVAL') {
            Response::error('This link is invalid or has expired.', 404);
        }
        if ($q['status'] !== 'PAID' && !empty($q['expiresAt']) && strtotime((string) $q['expiresAt']) < time()) {
            Response::error('This payment link has expired. Please ask WebMyDrive for a new one.', 410);
        }
        return $q;
    }

    private static function publicView(array $q): array
    {
        $items = QuotationService::items((int) $q['id']);
        $anchorMd = QuotationService::resolveAnchorMonthDay((int) $q['userId']);
        $nextRenewalDate = $q['renewalDate'] ? substr((string) $q['renewalDate'], 0, 10) : null;
        $maxYear = null;
        foreach ($items as $it) {
            if ($it['periodYear'] !== null && $it['periodYear'] !== '') {
                $y = (int) $it['periodYear'];
                if ($maxYear === null || $y > $maxYear) {
                    $maxYear = $y;
                }
            }
        }
        if (!$nextRenewalDate && $maxYear !== null) {
            $nextRenewalDate = ($maxYear + 1) . '-' . $anchorMd;
        }

        // Resolve customer billing details (Zoho Books first, fallback to User / SalesEntry / PendingCheckout)
        $billingEmail = (string) ($q['userEmail'] ?? '');
        $localName = trim((string) (($q['companyName'] ?? '') ?: ($q['userName'] ?? '') ?: $billingEmail));
        $customerDetails = [
            'name'      => $localName,
            'address'   => '',
            'gstNumber' => '',
            'email'     => $billingEmail,
            'phone'     => '',
        ];
        try {
            $uRow = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => (int) $q['userId']]) ?: [];
            $billingEmail = QuotationService::canonicalBillingEmail($uRow) ?: $billingEmail;
            $lastCheckout = null;
            try {
                $lastCheckout = Database::queryOne(
                    "SELECT customerPhone, checkoutMeta FROM `PendingCheckout` WHERE createdUserId = :u ORDER BY id DESC LIMIT 1",
                    [':u' => (int) $q['userId']]
                );
            } catch (Throwable $e) {}
            $coMeta = !empty($lastCheckout['checkoutMeta']) ? (json_decode((string) $lastCheckout['checkoutMeta'], true) ?: []) : [];
            $booksCustomerId = trim((string) ($uRow['zohoBooksCustomerId'] ?? ''));
            if ($booksCustomerId === '') {
                try {
                    $se = Database::queryOne(
                        "SELECT details FROM `SalesEntry` se JOIN `Order` o ON o.id = se.orderId WHERE o.userId = :u ORDER BY se.id DESC LIMIT 1",
                        [':u' => (int) $q['userId']]
                    );
                    $seDet = !empty($se['details']) ? (json_decode((string) $se['details'], true) ?: []) : [];
                    $booksCustomerId = trim((string) ($seDet['booksCustomerId'] ?? ''));
                } catch (Throwable $e) {}
            }
            $localAddr = is_array($coMeta['billingAddress'] ?? null) ? $coMeta['billingAddress'] : [];
            $localAddrStr = implode(', ', array_values(array_filter([
                trim((string) ($localAddr['address'] ?? '')),
                trim((string) ($localAddr['city'] ?? '')),
                trim((string) ($localAddr['state'] ?? '')),
                trim((string) ($localAddr['zipCode'] ?? ($localAddr['zip'] ?? ''))),
                trim((string) ($localAddr['country'] ?? '')),
            ], static fn($v) => $v !== '')));
            $localPhone = trim((string) (($uRow['recoveryPhone'] ?? '') ?: ($uRow['phone'] ?? '') ?: ($lastCheckout['customerPhone'] ?? '')));
            $localGst   = trim((string) ($coMeta['gstNumber'] ?? ''));
            $localName  = trim((string) (($q['companyName'] ?? '') ?: ($q['userName'] ?? '') ?: ($coMeta['companyName'] ?? '') ?: $billingEmail));

            $zohoDetails = null;
            if (class_exists('ZohoBooksService')) {
                $zohoDetails = ZohoBooksService::findContactDetails([
                    'booksCustomerId' => $booksCustomerId,
                    'gstNumber'       => $localGst,
                    'customerEmail'   => $billingEmail,
                    'customerPhone'   => $localPhone,
                    'customerName'    => $localName,
                ]);
            }
            $customerDetails = [
                'name'        => ($zohoDetails['name'] ?? '') ?: $localName,
                'contactName' => trim((string) ($q['userName'] ?? '')),
                'address'     => ($zohoDetails['address'] ?? '') ?: $localAddrStr,
                'gstNumber'   => ($zohoDetails['gstNumber'] ?? '') ?: $localGst,
                'email'       => ($zohoDetails['email'] ?? '') ?: $billingEmail,
                'phone'       => ($zohoDetails['phone'] ?? '') ?: $localPhone,
            ];
        } catch (Throwable $e) {
            Logger::warn('[QuotationController::publicView] customerDetails lookup failed: ' . $e->getMessage());
        }

        $nextRenewalPricing = null;
        try {
            $storageBytes = (int) ($uRow['storageUsed'] ?? 0);
            $usedGB = $storageBytes / (1024 * 1024 * 1024);
            $storageLabel = $usedGB >= 1024
                ? number_format($usedGB / 1024, 2) . ' TB'
                : ($usedGB >= 1
                    ? number_format($usedGB, 2) . ' GB'
                    : ($storageBytes > 0 ? number_format($storageBytes / (1024 * 1024), 1) . ' MB' : '0 GB'));
            $plans = Database::query(
                'SELECT name, storageGB, priceYearlyINR, priceINR, price FROM `Plan` WHERE isActive = 1 AND storageGB > 0 ORDER BY storageGB ASC LIMIT 5'
            );
            $matched = null;
            foreach ($plans as $p) {
                $matched = $p;
                if ($usedGB <= (float) $p['storageGB']) {
                    break;
                }
            }
            if ($matched) {
                $gb = (int) $matched['storageGB'];
                $capLabel = $gb >= 1024 ? ($gb / 1024) . ' TB' : $gb . ' GB';
                $baseAmt = (float) (($matched['priceYearlyINR'] ?? 0) ?: ($matched['priceINR'] ?? 0) ?: ($matched['price'] ?? 0));
                $nextRenewalPricing = [
                    'storageUsed'   => $storageBytes,
                    'storageLabel'  => $storageLabel,
                    'planName'      => (string) $matched['name'],
                    'capacityLabel' => $capLabel,
                    'baseAmount'    => round($baseAmt, 2),
                    'totalAmount'   => round($baseAmt * 1.18, 2),
                ];
            }
        } catch (Throwable $e) {
            Logger::warn('[QuotationController::publicView] nextRenewalPricing failed: ' . $e->getMessage());
        }

        return [
            'quoteNumber' => $q['quoteNumber'],
            'status'      => $q['status'],
            'kind'        => $q['kind'],
            'periodYear'  => $q['periodYear'] !== null ? (int) $q['periodYear'] : null,
            'renewalDate' => $q['renewalDate'],
            'nextRenewalDate' => $nextRenewalDate,
            'customer'    => $customerDetails['name'],
            'email'       => $customerDetails['email'],
            'customerDetails' => $customerDetails,
            'nextRenewalPricing' => $nextRenewalPricing,
            'planName'    => $q['planName'],
            'quantity'    => $q['quantity'],
            'rate'        => $q['rate'],
            'discountPercent' => $q['discountPercent'],
            'discountAmount'  => $q['discountAmount'],
            'baseAmount'  => $q['baseAmount'],
            'gstPercent'  => $q['gstPercent'],
            'gstAmount'   => $q['gstAmount'],
            'totalAmount' => $q['totalAmount'],
            'invoiceNumber' => ($q['status'] === 'PAID' && !empty($q['invoiceId']))
                ? (Database::queryOne('SELECT invoiceNumber FROM `invoices` WHERE id = :id', [':id' => (int) $q['invoiceId']])['invoiceNumber'] ?? null)
                : null,
            'createdAt'   => $q['createdAt'],
            'expiresAt'   => $q['expiresAt'] ?? null,
            'items'       => array_map(static function ($i) use ($q, $anchorMd, $nextRenewalDate) {
                $itemNextRenewal = ($i['periodYear'] !== null && $i['periodYear'] !== '')
                    ? (((int) $i['periodYear'] + 1) . '-' . $anchorMd)
                    : $nextRenewalDate;
                return [
                    'planName' => $i['planName'] ?? $q['planName'],
                    'description' => $i['description'], 'periodYear' => $i['periodYear'],
                    'nextRenewalDate' => $itemNextRenewal,
                    'quantity' => $i['quantity'], 'rate' => $i['rate'],
                    'discountPercent' => $i['discountPercent'], 'discountAmount' => $i['discountAmount'], 'baseAmount' => $i['baseAmount'],
                    'gstPercent' => $i['gstPercent'], 'gstAmount' => $i['gstAmount'], 'totalAmount' => $i['totalAmount'],
                ];
            }, $items),
        ];
    }

    /** GET /api/public/quotations/:token */
    public function publicShow(Request $req): void
    {
        $q = self::loadByToken((string) ($req->params['token'] ?? ''));
        Response::json(self::publicView($q));
    }

    /** POST /api/public/quotations/:token/accept */
    public function publicAccept(Request $req): void
    {
        $q = self::loadByToken((string) ($req->params['token'] ?? ''));
        if ($q['status'] === 'PAID') {
            Response::json(['success' => true] + self::publicView($q));
        }
        $q = QuotationService::accept((string) $q['token']) ?? $q;
        $q = self::loadByToken((string) $q['token']);
        Response::json(['success' => true] + self::publicView($q));
    }

    /** POST /api/public/quotations/:token/pay-session — accepted quotes only. Returns Zoho widget parameters. */
    public function publicPaySession(Request $req): void
    {
        $q = self::loadByToken((string) ($req->params['token'] ?? ''));
        if ($q['status'] === 'PAID') {
            Response::error('This quotation is already paid.', 409);
        }
        if ($q['status'] === 'APPROVED') {
            $q = QuotationService::accept((string) $q['token']) ?? $q;
        }
        if ($q['status'] !== 'ACCEPTED') {
            Response::error('This quotation is not available for payment.', 409);
        }
        $amount = (float) $q['totalAmount'];
        if ($amount <= 0) {
            Response::error('Invalid amount', 400);
        }
        $quoteId = (int) $q['id'];
        $ref = 'WMD-QPAY-' . $quoteId . '-' . strtoupper(bin2hex(random_bytes(3)));
        $desc = 'WebMyDrive ' . $q['quoteNumber'];
        $bypass = strtolower((string) env('ZOHO_BYPASS', 'false')) === 'true';

        try {
            $session = $bypass
                ? ['payments_session_id' => 'mock_session']
                : ZohoPaymentService::createSession($amount, $ref, $desc);
        } catch (Throwable $e) {
            Logger::error('[Quotation] pay-session failed: ' . $e->getMessage());
            Response::error('Payment gateway error', 502);
        }
        if ($bypass) {
            QuotationService::finalizePaid($quoteId, 'MOCK_PAY_ID');
        } else {
            Database::execute(
                'UPDATE `quotations` SET paymentsSessionId = :sid, payRef = :ref WHERE id = :id',
                [':sid' => (string) ($session['payments_session_id'] ?? ''), ':ref' => $ref, ':id' => $quoteId]
            );
        }

        Response::json([
            'success'             => true,
            'account_id'          => $bypass ? 'mock_account' : ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'             => $bypass ? 'mock_api_key' : ZOHO_PAYMENTS_API_KEY,
            'payments_session_id' => $session['payments_session_id'] ?? '',
            'amount'              => $amount,
            'referenceNumber'     => $ref,
            'description'         => $desc,
            'name'                => $q['userName'] ?: $q['userEmail'],
            'email'               => $q['userEmail'],
        ]);
    }

    /** GET /api/public/quotations/:token/invoice-pdf — instant GST Invoice PDF download once PAID. */
    public function publicInvoicePdf(Request $req): void
    {
        $token = (string) ($req->params['token'] ?? '');
        $res = QuotationService::getPaidInvoicePdf($token);
        if (!$res) {
            Response::error('Invoice PDF not available yet.', 404);
        }
        $safe = preg_replace('/[^A-Za-z0-9_\-]/', '_', $res['invoiceNumber']);
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="Invoice_' . $safe . '.pdf"');
        header('Content-Length: ' . strlen($res['pdf']));
        header('Cache-Control: private, no-cache');
        echo $res['pdf'];
        exit;
    }

    /** GET /api/public/quotations/:token/pay-status — checks DB, and falls back to Zoho API if still unpaid. */
    public function publicPayStatus(Request $req): void
    {
        $q = self::loadByToken((string) ($req->params['token'] ?? ''));
        $status = (string) $q['status'];

        if ($status !== 'PAID' && !empty($q['paymentsSessionId'])) {
            try {
                $zohoStatus = ZohoPaymentService::getSessionStatus((string) $q['paymentsSessionId']);
                Logger::info("[Quotation] Zoho session {$q['paymentsSessionId']} status={$zohoStatus} quoteId={$q['id']}");
                if (in_array($zohoStatus, ['paid', 'succeeded', 'success', 'completed'], true)) {
                    QuotationService::finalizePaid((int) $q['id'], 'ZOHO-DIRECT-' . time());
                    $fresh = Database::queryOne('SELECT status FROM `quotations` WHERE id = :id', [':id' => (int) $q['id']]);
                    $status = (string) ($fresh['status'] ?? $status);
                }
            } catch (Throwable $e) {
                Logger::warn('[Quotation] Zoho fallback status check failed: ' . $e->getMessage());
            }
        }

        Response::json(['status' => $status, 'paid' => $status === 'PAID']);
    }

    /** GET /api/quotations/my — logged-in customer's open quotations (links into the public pages). */
    public function myQuotations(Request $req): void
    {
        $userId = (int) ($req->user['userId'] ?? 0);
        if (!$userId) Response::error('Unauthorized', 401);
        QuotationService::ensureSchema();
        $rows = Database::query(
            "SELECT id, quoteNumber, token, status, kind, periodYear, renewalDate, planName, totalAmount
               FROM `quotations` WHERE userId = :u AND status IN ('APPROVED','ACCEPTED') ORDER BY id DESC",
            [':u' => $userId]
        );
        foreach ($rows as &$r) {
            $tok = (string) $r['token'];
            $r['quoteLink'] = QuotationService::quoteLink($tok);
            $r['paymentLink'] = QuotationService::paymentLink($tok);
            unset($r['token']);
        }
        unset($r);
        Response::json(['quotations' => $rows]);
    }
}
