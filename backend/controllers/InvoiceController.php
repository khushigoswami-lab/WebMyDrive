<?php
/**
 * InvoiceController — Historical & system invoice management.
 *
 * Routes:
 *   GET    /api/invoices/my                  [auth]       List invoices for logged-in user
 *   GET    /api/invoices/download/:id        [auth]       Stream PDF (own invoices only)
 *   GET    /api/admin/invoices/user/:userId  [adminOnly]  List invoices for any user
 *   POST   /api/admin/invoices               [adminOnly]  Create invoice + upload PDF
 *   PUT    /api/admin/invoices/:id           [adminOnly]  Edit invoice metadata
 *   DELETE /api/admin/invoices/:id           [adminOnly]  Delete invoice record + PDF
 */

declare(strict_types=1);

class InvoiceController
{
    private const UPLOAD_DIR = '/home1/wmdadmin/secure_uploads/invoices';
    private const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
    private static bool $discountColChecked = false;

    private static function ensureDiscountPercentColumn(): void
    {
        if (self::$discountColChecked) {
            return;
        }
        self::$discountColChecked = true;
        try {
            $col = Database::queryOne("SHOW COLUMNS FROM `invoices` LIKE 'discountPercent'");
            if (!$col) {
                Database::execute(
                    "ALTER TABLE `invoices` ADD COLUMN `discountPercent` DECIMAL(5,2) NULL DEFAULT 0 AFTER `totalAmount`"
                );
            }
            $backfilledV3 = Database::queryOne("SELECT `key` FROM `AdminConfig` WHERE `key` = 'invoices_discount_backfill_v3'");
            if (!$backfilledV3) {
            $backfilledV4 = Database::queryOne("SELECT `key` FROM `AdminConfig` WHERE `key` = 'invoices_discount_backfill_v4'");
            if (!$backfilledV4) {
                $tierKey = static function (string $name): string {
                    $n = strtolower(trim($name));
                    if ($n === '') {
                        return '';
                    }
                    if (str_contains($n, 'enterprise plus')) {
                        return 'enterprise_plus';
                    }
                    if (str_contains($n, 'enterprise')) {
                    if (str_contains($n, 'enterprise') || str_contains($n, '100 tb') || str_contains($n, '100tb')) {
                        return 'enterprise';
                    }
                    if (str_contains($n, 'premium')) {
                    if (str_contains($n, 'premium') || str_contains($n, '50 tb') || str_contains($n, '50tb')) {
                        return 'premium';
                    }
                    if (str_contains($n, 'professional') || preg_match('/\bpro\b/', $n)) {
                    if (str_contains($n, 'professional') || preg_match('/\bpro\b/', $n) || str_contains($n, '5 tb') || str_contains($n, '5tb')) {
                        return 'pro';
                    }
                    if (str_contains($n, 'basic')) {
                    if (str_contains($n, 'basic') || str_contains($n, '500 gb') || str_contains($n, '500gb')) {
                        return 'basic';
                    }
                    return $n;
                };

                $plans = Database::query("SELECT id, name, priceYearlyINR, priceINR, price FROM `Plan`");
                $plans = Database::query(
                    "SELECT id, name, priceYearlyINR, priceINR, price, isActive
                       FROM `Plan`
                      ORDER BY isActive DESC, priceYearlyINR DESC, id DESC"
                );
                $planPriceByName = [];
                $planPriceByTier = [];
                $planPriceById   = [];
                foreach ($plans as $pl) {
                    $pPrice = (float) (($pl['priceYearlyINR'] ?? 0) ?: ($pl['priceINR'] ?? 0) ?: ($pl['price'] ?? 0));
                    if ($pPrice > 0) {
                        $planPriceById[(int) $pl['id']] = $pPrice;
                        $planPriceByName[strtolower(trim((string) $pl['name']))] = $pPrice;
                        $lname = strtolower(trim((string) $pl['name']));
                        if (!isset($planPriceByName[$lname])) {
                            $planPriceByName[$lname] = $pPrice;
                        }
                        $tk = $tierKey((string) $pl['name']);
                        if ($tk !== '' && !isset($planPriceByTier[$tk])) {
                            $planPriceByTier[$tk] = $pPrice;
                        }
                    }
                }

                $rows = Database::query(
                    "SELECT i.id, i.userId, i.orderId, i.quotationId, i.planName, i.baseAmount, i.totalAmount,
                            i.rate, i.discountPercent, i.discountAmount,
                            o.planId AS orderPlanId, o.billingPeriod AS orderBillingPeriod, o.gatewayTxId AS orderRef
                            o.planId AS orderPlanId, o.billingPeriod AS orderBillingPeriod, o.gatewayTxId AS orderRef,
                            (SELECT w.planId FROM `Workspace` w WHERE w.userId = i.userId ORDER BY w.id DESC LIMIT 1) AS wsPlanId
                       FROM `invoices` i
                       LEFT JOIN `Order` o ON o.id = i.orderId"
                       LEFT JOIN `Order` o ON o.id = i.orderId
                      WHERE i.discountPercent IS NULL OR i.discountPercent = 0"
                );
                foreach ($rows as $r) {
                    $base = (float) ($r['baseAmount'] ?? 0);
                    if ($base <= 0 && (float) ($r['totalAmount'] ?? 0) > 0) {
                        $base = round((float) $r['totalAmount'] / 1.18, 2);
                    }
                    $planName = (string) ($r['planName'] ?? '');
                    $dp = 0.0;
                    $da = 0.0;
                    $rate = $base;

                    // 1. If linked to a quotation, use the actual quotation item/header discount
                    if (!empty($r['quotationId'])) {
                        $qi = Database::queryOne(
                            "SELECT rate, discountPercent, discountAmount FROM `quotation_items`
                              WHERE quotationId = :qid AND ABS(baseAmount - :b) < 1.0 LIMIT 1",
                            [':qid' => (int) $r['quotationId'], ':b' => $base]
                        );
                        if (!$qi) {
                            $qi = Database::queryOne(
                                "SELECT rate, discountPercent, discountAmount FROM `quotations` WHERE id = :qid",
                                [':qid' => (int) $r['quotationId']]
                            );
                        }
                        if ($qi) {
                            $rVal = (float) ($qi['rate'] ?? 0);
                            $dVal = (float) ($qi['discountPercent'] ?? 0);
                            $aVal = (float) ($qi['discountAmount'] ?? 0);
                            $disc = ZohoFlowHelper::resolveInvoiceDiscountFields($planName, $base, $dVal, $aVal, $rVal, 'yearly');
                            $dp = $disc['discountPercent'];
                            $da = $disc['discountAmount'];
                            $rate = $disc['rate'];
                        }
                    } else {
                        // 2. Check PendingCheckout.checkoutMeta if orderRef exists, plus Plan price (by ID, name, or tier)
                        // 2. Check PendingCheckout.checkoutMeta if orderRef exists, plus Plan price (by ID, name, tier, or Workspace)
                        $metaPct = 0.0;
                        $planRate = 0.0;
                        if (!empty($r['orderPlanId']) && isset($planPriceById[(int) $r['orderPlanId']])) {
                            $planRate = $planPriceById[(int) $r['orderPlanId']];
                        } elseif ($planName !== '' && isset($planPriceByName[strtolower(trim($planName))])) {
                            $planRate = $planPriceByName[strtolower(trim($planName))];
                        } elseif ($planName !== '' && isset($planPriceByTier[$tierKey($planName)])) {
                            $planRate = $planPriceByTier[$tierKey($planName)];
                        } elseif (!empty($r['wsPlanId']) && isset($planPriceById[(int) $r['wsPlanId']])) {
                            $planRate = $planPriceById[(int) $r['wsPlanId']];
                        }
                        if (!empty($r['orderRef'])) {
                            $pc = Database::queryOne(
                                "SELECT checkoutMeta FROM `PendingCheckout` WHERE referenceNumber = :ref LIMIT 1",
                                [':ref' => (string) $r['orderRef']]
                            );
                            if (!empty($pc['checkoutMeta'])) {
                                $m = json_decode((string) $pc['checkoutMeta'], true) ?: [];
                                $metaPct = (float) ($m['discountPercent'] ?? 0);
                            }
                        }
                        $existingRate = (float) ($r['rate'] ?? 0);
                        $effectiveRate = $existingRate > $base + 0.05 ? $existingRate : $planRate;
                        $disc = ZohoFlowHelper::resolveInvoiceDiscountFields(
                            $planName,
                            $base,
                            $metaPct > 0 ? $metaPct : null,
                            (float) ($r['discountAmount'] ?? 0),
                            $effectiveRate,
                            (string) ($r['orderBillingPeriod'] ?? 'yearly')
                        );
                        $dp = $disc['discountPercent'];
                        $da = $disc['discountAmount'];
                        $rate = $disc['rate'];
                    }

                    Database::execute(
                        "UPDATE `invoices`
                            SET discountPercent = :dp,
                                rate = :rate,
                                discountAmount = :da
                          WHERE id = :id",
                        [
                            ':dp'   => $dp,
                            ':rate' => $rate > 0 ? $rate : null,
                            ':da'   => $da > 0 ? $da : null,
                            ':id'   => (int) $r['id'],
                        ]
                    );
                    if ($dp > 0 || $da > 0) {
                        Database::execute(
                            "UPDATE `invoices`
                                SET discountPercent = :dp,
                                    rate = :rate,
                                    discountAmount = :da
                              WHERE id = :id",
                            [
                                ':dp'   => $dp,
                                ':rate' => $rate > 0 ? $rate : null,
                                ':da'   => $da > 0 ? $da : null,
                                ':id'   => (int) $r['id'],
                            ]
                        );
                    }
                }
                Database::execute(
                    "INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES ('invoices_discount_backfill_v3', '1', NOW())
                    "INSERT INTO `AdminConfig` (`key`, value, updatedAt) VALUES ('invoices_discount_backfill_v4', '1', NOW())
                     ON DUPLICATE KEY UPDATE value = '1', updatedAt = NOW()"
                );
            }
        } catch (Throwable $e) {
            Logger::warn('[Invoices] ensureDiscountPercentColumn skipped: ' . $e->getMessage());
        }
    }

    private static bool $detailColsChecked = false;

    /** Extra invoice detail columns stored exactly as supplied (CSV: Quantity, Rate, Discount Amount, ...). */
    private static function ensureDetailColumns(): void
    {
        if (self::$detailColsChecked) {
            return;
        }
        self::$detailColsChecked = true;
        $cols = [
            'quantity'            => 'DECIMAL(10,2) NULL',
            'rate'                => 'DECIMAL(12,2) NULL',
            'discountAmount'      => 'DECIMAL(12,2) NULL',
            'originalTotalAmount' => 'DECIMAL(12,2) NULL',
            'taxRate'             => 'DECIMAL(5,2) NULL',
        ];
        try {
            foreach ($cols as $name => $def) {
                if (!Database::queryOne("SHOW COLUMNS FROM `invoices` LIKE '{$name}'")) {
                    Database::execute("ALTER TABLE `invoices` ADD COLUMN `{$name}` {$def}");
                }
            }
        } catch (Throwable $e) {
            Logger::warn('[Invoices] ensureDetailColumns skipped: ' . $e->getMessage());
        }
    }

    /** Parse an amount exactly as written ("1,008.00" -> 1008.00); null when blank. */
    private static function exactAmount(string $raw): ?float
    {
        $raw = trim($raw);
        if ($raw === '' || !preg_match('/-?\d[\d,]*(?:\.\d+)?/', $raw, $m)) {
            return null;
        }
        return (float) str_replace(',', '', $m[0]);
    }

    private static function parseDiscountPercent($raw): float
    {
        if ($raw === null) return 0.0;
        $cleaned = preg_replace('/[^0-9.\-]/', '', trim((string) $raw));
        if ($cleaned === '' || !is_numeric($cleaned)) return 0.0;
        return max(0.0, min(100.0, round((float) $cleaned, 2)));
    }

    // ── User endpoints ────────────────────────────────────────────────────────

    public function myInvoices(Request $req): void
    {
        $userId = (int) ($req->user['userId'] ?? 0);
        if (!$userId) Response::error('Unauthorized', 401);
        self::ensureDiscountPercentColumn();

        $rows = Database::query(
            'SELECT i.id, i.orderId, i.invoiceNumber, i.invoiceDate, i.paymentDate, i.expiryDate, i.renewalDate,
                    i.planName, i.itemDetails, i.baseAmount, i.gstAmount, i.totalAmount, i.discountPercent, i.currency,
                    i.status, i.source, i.createdAt,
                    CASE WHEN (i.pdfPath IS NOT NULL AND i.pdfPath != \'\') OR (i.invoiceNumber IS NOT NULL AND i.invoiceNumber != \'\') THEN 1 ELSE 0 END AS hasPdf,
                    CASE WHEN i.pdfPath IS NOT NULL AND i.pdfPath != \'\' THEN 1 ELSE 0 END AS hasAttachment,
                    CASE WHEN (SELECT COUNT(*) FROM `invoices` d WHERE d.userId = i.userId AND d.invoiceNumber = i.invoiceNumber AND COALESCE(d.renewalDate, \'\') = COALESCE(i.renewalDate, \'\')) > 1 THEN 1 ELSE 0 END AS isDuplicate
             FROM `invoices` i
             WHERE i.userId = :uid
             ORDER BY COALESCE(i.renewalDate, i.invoiceDate) DESC, i.invoiceDate DESC, i.id DESC',
            [':uid' => $userId]
        );

        Response::json(['invoices' => $rows]);
    }

    public function downloadPdf(Request $req): void
    {
        $userId    = (int) ($req->user['userId'] ?? 0);
        $invoiceId = (int) ($req->params['id'] ?? 0);
        if (!$userId || !$invoiceId) Response::error('Unauthorized', 401);

        $row = Database::queryOne(
            'SELECT i.pdfPath, i.invoiceNumber, i.userId, i.status, i.invoiceDate, i.planName, i.baseAmount, i.gstAmount, i.totalAmount,
                    u.name AS customerName, u.email AS customerEmail, u.companyName
               FROM `invoices` i LEFT JOIN `User` u ON u.id = i.userId WHERE i.id = :id',
            [':id' => $invoiceId]
        );

        if (!$row) Response::error('Invoice not found', 404);

        // Users can only download their own invoices; admins can download any
        $role = $req->user['role'] ?? '';
        $isAdmin = in_array($role, ['ADMIN', 'SUPERADMIN'], true);
        if (!$isAdmin && (int) $row['userId'] !== $userId) {
            Response::error('Forbidden', 403);
        }

        // Unpaid (quotation-generated) invoice: serve a PDF with a clickable "Pay Now" link.
        if (strtoupper((string) $row['status']) === 'PENDING') {
            $pdf = InvoicePdfGenerator::generate([
                'invoiceNumber' => $row['invoiceNumber'],
                'invoiceDate'   => date('d M Y', strtotime((string) $row['invoiceDate'])),
                'customerName'  => $row['customerName'] ?? '',
                'customerEmail' => $row['customerEmail'] ?? '',
                'companyName'   => $row['companyName'] ?? '',
                'planName'      => $row['planName'] ?? 'Cloud Storage',
                'baseAmount'    => (float) $row['baseAmount'],
                'gstAmount'     => (float) $row['gstAmount'],
                'totalAmount'   => (float) $row['totalAmount'],
                'paymentLink'   => QuotationService::paymentLink($invoiceId),
            ]);
            header('Content-Type: application/pdf');
            header('Content-Disposition: attachment; filename="Invoice_' . preg_replace('/[^A-Za-z0-9_\-]/', '_', (string) $row['invoiceNumber']) . '.pdf"');
            header('Content-Length: ' . strlen($pdf));
            header('Cache-Control: private, no-cache');
            echo $pdf;
            exit;
        }

        $path = $row['pdfPath'] ?? '';

        // If local PDF not on disk, attempt to fetch from Zoho Books
        if ((empty($path) || !file_exists($path) || !is_readable($path)) && !empty($row['invoiceNumber'])) {
            $zohoPdf = ZohoBooksService::getPdfByInvoiceNumber($row['invoiceNumber']);
            if ($zohoPdf) {
                $dir = $this->getUploadDir((int) $row['userId']);
                $savedPath = $dir . '/' . bin2hex(random_bytes(8)) . '.pdf';
                if (@file_put_contents($savedPath, $zohoPdf) !== false) {
                    @chmod($savedPath, 0644);
                    Database::execute('UPDATE `invoices` SET pdfPath = :p WHERE id = :id', [
                        ':p'  => $savedPath,
                        ':id' => $invoiceId,
                    ]);
                    $path = $savedPath;
                } else {
                    $filename = 'Invoice_' . preg_replace('/[^A-Za-z0-9_\-]/', '_', $row['invoiceNumber']) . '.pdf';
                    header('Content-Type: application/pdf');
                    header('Content-Disposition: attachment; filename="' . $filename . '"');
                    header('Content-Length: ' . strlen($zohoPdf));
                    header('Cache-Control: private, no-cache');
                    echo $zohoPdf;
                    exit;
                }
            }
        }

        if (empty($path) || !file_exists($path) || !is_readable($path)) {
            Response::error('Attachment file not available', 404);
        }

        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $extToMime = [
            'pdf'  => 'application/pdf',
            'png'  => 'image/png',
            'jpg'  => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
        ];
        if (isset($extToMime[$ext])) {
            $contentType = $extToMime[$ext];
            $downloadExt = $ext === 'jpeg' ? 'jpg' : $ext;
        } else {
            $detectedMime = function_exists('mime_content_type') ? (mime_content_type($path) ?: '') : '';
            $mimeToExt = [
                'application/pdf' => 'pdf',
                'image/png'       => 'png',
                'image/jpeg'      => 'jpg',
                'image/webp'      => 'webp',
            ];
            $contentType = isset($mimeToExt[$detectedMime]) ? $detectedMime : 'application/pdf';
            $downloadExt = $mimeToExt[$detectedMime] ?? 'pdf';
        }

        $safeInvNum = preg_replace('/[^A-Za-z0-9_\-]/', '_', (string) ($row['invoiceNumber'] ?: $invoiceId));
        $filename = 'Invoice_' . $safeInvNum . '.' . $downloadExt;

        header('Content-Type: ' . $contentType);
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, no-cache');
        readfile($path);
        exit;
    }

    // ── Admin endpoints ───────────────────────────────────────────────────────

    public function adminListAll(Request $req): void
    {
        self::ensureDiscountPercentColumn();
        $isExport = (string) ($req->query['export'] ?? '') === '1';
        $limit  = $isExport
            ? 5000
            : min(100, max(1, (int) ($req->query['limit'] ?? 50)));
        $page   = $isExport ? 1 : max(1, (int) ($req->query['page'] ?? 1));
        $offset = ($page - 1) * $limit;
        $search      = trim((string) ($req->query['search'] ?? ''));
        $status      = trim((string) ($req->query['status'] ?? ''));
        $source      = trim((string) ($req->query['source'] ?? ''));
        $renewalYear = trim((string) ($req->query['renewalYear'] ?? ''));

        $where = ['1=1'];
        $params = [];

        if ($search !== '') {
            $where[] = '(i.invoiceNumber LIKE :s1 OR u.name LIKE :s2 OR u.email LIKE :s3 OR i.planName LIKE :s4 OR i.notes LIKE :s5 OR i.itemDetails LIKE :s6 OR i.totalAmount LIKE :s7 OR u.displayEmail LIKE :s8 OR u.phone LIKE :s9)';
            $params[':s1'] = "%$search%";
            $params[':s2'] = "%$search%";
            $params[':s3'] = "%$search%";
            $params[':s4'] = "%$search%";
            $params[':s5'] = "%$search%";
            $params[':s6'] = "%$search%";
            $params[':s7'] = "%$search%";
            $params[':s8'] = "%$search%";
            $params[':s9'] = "%$search%";
        }

        if ($status !== '' && $status !== 'ALL') {
            $where[] = 'i.status = :status';
            $params[':status'] = $status;
        }

        if ($source !== '' && $source !== 'ALL') {
            $where[] = 'i.source = :source';
            $params[':source'] = $source;
        }

        if ($renewalYear !== '' && strtoupper($renewalYear) !== 'ALL') {
            $upperRy = strtoupper($renewalYear);
            if ($upperRy === 'NONE') {
                $where[] = 'i.renewalDate IS NULL';
            } elseif ($upperRy === 'PRE_2021') {
                $where[] = "(i.invoiceDate < '2021-01-01' OR (i.renewalDate IS NOT NULL AND i.renewalDate < '2021-01-01'))";
            } elseif (preg_match('/^\d{4}$/', $renewalYear)) {
                $where[] = 'YEAR(i.renewalDate) = :ry';
                $params[':ry'] = (int) $renewalYear;
            }
        }

        $whereSql = implode(' AND ', $where);

        $totalInvoices = (int) Database::scalar(
            "SELECT COUNT(*) FROM `invoices` i LEFT JOIN `User` u ON u.id = i.userId WHERE $whereSql",
            $params
        );

        $rows = Database::query(
            "SELECT i.id, i.userId, i.orderId, i.invoiceNumber, i.invoiceDate, i.dueDate,
                    i.paymentDate, i.expiryDate, i.renewalDate, i.planName, i.itemDetails,
                    i.baseAmount, i.gstAmount, i.totalAmount, i.discountPercent, i.currency, i.status, i.source,
                    i.notes, i.createdAt,
                    u.name AS userName, u.email AS userEmail,
                    CASE WHEN (i.pdfPath IS NOT NULL AND i.pdfPath != '') OR (i.invoiceNumber IS NOT NULL AND i.invoiceNumber != '') THEN 1 ELSE 0 END AS hasPdf,
                    CASE WHEN i.pdfPath IS NOT NULL AND i.pdfPath != '' THEN 1 ELSE 0 END AS hasAttachment,
                    CASE WHEN (SELECT COUNT(*) FROM `invoices` d WHERE d.userId = i.userId AND d.invoiceNumber = i.invoiceNumber AND COALESCE(d.renewalDate, '') = COALESCE(i.renewalDate, '')) > 1 THEN 1 ELSE 0 END AS isDuplicate
             FROM `invoices` i
             LEFT JOIN `User` u ON u.id = i.userId
             WHERE $whereSql
             ORDER BY COALESCE(i.renewalDate, i.invoiceDate) DESC, i.invoiceDate DESC, i.id DESC
             LIMIT :limit OFFSET :offset",
            array_merge($params, [':limit' => $limit, ':offset' => $offset])
        );

        $renewalYearRows = Database::query(
            'SELECT DISTINCT YEAR(renewalDate) AS yr
             FROM `invoices`
             WHERE renewalDate IS NOT NULL
             ORDER BY yr DESC'
        );
        $renewalYears = array_values(array_filter(
            array_map(static fn(array $r): int => (int) ($r['yr'] ?? 0), $renewalYearRows),
            static fn(int $y): bool => $y > 0
        ));

        // KPI summary stats
        $stats = Database::queryOne(
            "SELECT 
                COUNT(*) AS totalCount,
                COALESCE(SUM(totalAmount), 0) AS totalAmount,
                COALESCE(SUM(CASE WHEN status = 'PAID' THEN totalAmount ELSE 0 END), 0) AS paidAmount,
                COALESCE(SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END), 0) AS paidCount,
                COALESCE(SUM(CASE WHEN COALESCE(status, '') != 'PAID' THEN 1 ELSE 0 END), 0) AS nonPaidCount,
                COALESCE(SUM(CASE WHEN COALESCE(status, '') != 'PAID' THEN totalAmount ELSE 0 END), 0) AS nonPaidAmount,
                COALESCE(SUM(CASE WHEN source = 'SYSTEM' THEN 1 ELSE 0 END), 0) AS zohoCount,
                COALESCE(SUM(CASE WHEN source = 'MANUAL' THEN 1 ELSE 0 END), 0) AS manualCount,
                COALESCE(SUM(CASE WHEN pdfPath IS NOT NULL AND pdfPath != '' THEN 1 ELSE 0 END), 0) AS attachedCount,
                COALESCE(SUM(CASE WHEN pdfPath IS NULL OR pdfPath = '' THEN 1 ELSE 0 END), 0) AS missingAttachmentCount,
                COALESCE(SUM(CASE WHEN invoiceDate < '2021-01-01' OR (renewalDate IS NOT NULL AND renewalDate < '2021-01-01') THEN 1 ELSE 0 END), 0) AS pre2021Count,
                COALESCE(SUM(CASE WHEN renewalDate IS NULL THEN 1 ELSE 0 END), 0) AS noRenewalCount,
                MIN(invoiceDate) AS earliestInvoiceDate
             FROM `invoices`"
        ) ?: [
            'totalCount' => 0,
            'totalAmount' => 0,
            'paidAmount' => 0,
            'paidCount' => 0,
            'nonPaidCount' => 0,
            'nonPaidAmount' => 0,
            'zohoCount' => 0,
            'manualCount' => 0,
            'attachedCount' => 0,
            'missingAttachmentCount' => 0,
            'pre2021Count' => 0,
            'noRenewalCount' => 0,
            'earliestInvoiceDate' => null,
        ];

        Response::json([
            'invoices'     => $rows,
            'total'        => $totalInvoices,
            'page'         => $page,
            'limit'        => $limit,
            'renewalYears' => $renewalYears,
            'stats'        => [
                'totalCount'             => (int) ($stats['totalCount'] ?? 0),
                'totalAmount'            => (float) ($stats['totalAmount'] ?? 0),
                'paidAmount'             => (float) ($stats['paidAmount'] ?? 0),
                'paidCount'              => (int) ($stats['paidCount'] ?? 0),
                'nonPaidCount'           => (int) ($stats['nonPaidCount'] ?? 0),
                'nonPaidAmount'          => (float) ($stats['nonPaidAmount'] ?? 0),
                'zohoCount'              => (int) ($stats['zohoCount'] ?? 0),
                'manualCount'            => (int) ($stats['manualCount'] ?? 0),
                'attachedCount'          => (int) ($stats['attachedCount'] ?? 0),
                'missingAttachmentCount' => (int) ($stats['missingAttachmentCount'] ?? 0),
                'pre2021Count'           => (int) ($stats['pre2021Count'] ?? 0),
                'noRenewalCount'         => (int) ($stats['noRenewalCount'] ?? 0),
                'earliestInvoiceDate'    => $stats['earliestInvoiceDate'] ?? null,
            ],
        ]);
    }

    /**
     * GET /api/admin/invoices/gaps
     * Returns year-by-year (2020..current year) invoice existence & gap matrix
     * for current active USER accounts that already have >= 1 invoice, plus
     * active USER accounts with 0 invoices for optional filtering.
     */
    public function adminInvoiceGaps(Request $req): void
    {
        QuotationService::ensureSchema();
        $currentYear = max(2026, (int) date('Y'));
        $fromYear = max(2010, min($currentYear, (int) ($req->query['fromYear'] ?? 2020)));
        $toYear = max($fromYear, min(2030, (int) ($req->query['toYear'] ?? $currentYear)));
        $years = range($fromYear, $toYear);

        $qFollowup = [];
        foreach (Database::query(
            "SELECT userId, COALESCE(SUM(followupCount), 0) AS followupCount, MAX(lastFollowedUpAt) AS lastFollowedUpAt
               FROM `quotations`
              WHERE status != 'REJECTED'
              GROUP BY userId"
        ) as $qf) {
            $qFollowup[(int) $qf['userId']] = [
                'followupCount'    => (int) ($qf['followupCount'] ?? 0),
                'lastFollowedUpAt' => $qf['lastFollowedUpAt'] ?? null,
            ];
        }

        $zeroInvoiceUsersRaw = Database::query(
            "SELECT
                u.id AS userId,
                u.name,
                u.companyName,
                u.email,
                u.displayEmail,
                u.phone,
                u.recoveryPhone,
                UPPER(u.role) AS role,
                COALESCE(
                    (SELECT MIN(eu.googleCreatedAt) FROM `ExistingUser` eu WHERE eu.linkedUserId = u.id OR LOWER(eu.username) = LOWER(u.email)),
                    u.createdAt
                ) AS createdAt,
                w_agg.wsStatus,
                w_agg.currentRenewalDate
             FROM `User` u
             LEFT JOIN (
                 SELECT userId, COUNT(*) AS cnt
                 FROM `invoices`
                 WHERE userId IS NOT NULL
                 GROUP BY userId
             ) inv ON inv.userId = u.id
             LEFT JOIN (
                 SELECT
                     userId,
                     MAX(status) AS wsStatus,
                     MAX(renewalDate) AS currentRenewalDate
                 FROM `Workspace`
                 GROUP BY userId
             ) w_agg ON w_agg.userId = u.id
             WHERE u.deletedAt IS NULL
               AND COALESCE(u.isDisabled, 0) = 0
               AND UPPER(u.role) NOT IN ('SUPERADMIN', 'ADMIN')
               AND COALESCE(inv.cnt, 0) = 0
             ORDER BY UPPER(u.role) DESC, COALESCE(NULLIF(TRIM(u.companyName), ''), NULLIF(TRIM(u.name), ''), u.email) ASC, u.id ASC"
        );
        $zeroInvoiceUsers = array_map(static fn(array $u): array => [
            'userId' => (int) ($u['userId'] ?? 0),
            'name' => $u['name'] ?? null,
            'companyName' => $u['companyName'] ?? null,
            'email' => (string) ($u['email'] ?? ''),
            'displayEmail' => $u['displayEmail'] ?? null,
            'phone' => $u['phone'] ?? null,
            'recoveryPhone' => $u['recoveryPhone'] ?? null,
            'followupCount' => (int) ($qFollowup[(int) ($u['userId'] ?? 0)]['followupCount'] ?? 0),
            'lastFollowedUpAt' => $qFollowup[(int) ($u['userId'] ?? 0)]['lastFollowedUpAt'] ?? null,
            'role' => $u['role'] ?? 'USER',
            'createdAt' => $u['createdAt'] ?? null,
            'wsStatus' => $u['wsStatus'] ?? null,
            'currentRenewalDate' => $u['currentRenewalDate'] ?? null,
            'totalInvoices' => 0,
            'minInvoiceDate' => null,
            'maxInvoiceDate' => null,
            'minRenewalDate' => null,
            'maxRenewalDate' => null,
            'minInvoiceYear' => null,
            'minRenewalYear' => null,
            'years' => (object) [],
        ], $zeroInvoiceUsersRaw);
        $skippedZeroInvoiceUsers = count($zeroInvoiceUsers);

        $activeUsers = Database::query(
            "SELECT
                u.id AS userId,
                u.name,
                u.companyName,
                u.email,
                u.displayEmail,
                u.phone,
                u.recoveryPhone,
                UPPER(u.role) AS role,
                COALESCE(
                    (SELECT MIN(eu.googleCreatedAt) FROM `ExistingUser` eu WHERE eu.linkedUserId = u.id OR LOWER(eu.username) = LOWER(u.email)),
                    u.createdAt
                ) AS createdAt,
                w_agg.wsStatus,
                w_agg.currentRenewalDate,
                inv_agg.totalInvoices,
                inv_agg.minInvoiceDate,
                inv_agg.maxInvoiceDate,
                inv_agg.minRenewalDate,
                inv_agg.maxRenewalDate
             FROM `User` u
             INNER JOIN (
                SELECT
                    userId,
                    COUNT(*) AS totalInvoices,
                    MIN(invoiceDate) AS minInvoiceDate,
                    MAX(invoiceDate) AS maxInvoiceDate,
                    MIN(renewalDate) AS minRenewalDate,
                    MAX(renewalDate) AS maxRenewalDate
                FROM `invoices`
                WHERE userId IS NOT NULL
                GROUP BY userId
                HAVING COUNT(*) > 0
             ) inv_agg ON inv_agg.userId = u.id
             LEFT JOIN (
                SELECT
                    userId,
                    MAX(status) AS wsStatus,
                    MAX(renewalDate) AS currentRenewalDate
                FROM `Workspace`
                GROUP BY userId
             ) w_agg ON w_agg.userId = u.id
             WHERE u.deletedAt IS NULL
               AND COALESCE(u.isDisabled, 0) = 0
               AND UPPER(u.role) NOT IN ('SUPERADMIN', 'ADMIN')
             ORDER BY COALESCE(NULLIF(TRIM(u.companyName), ''), NULLIF(TRIM(u.name), ''), u.email) ASC, u.id ASC"
        );

        $userIds = array_values(array_filter(array_map(
            static fn(array $r): int => (int) ($r['userId'] ?? 0),
            $activeUsers
        )));

        $byUser = [];
        foreach ($userIds as $uid) {
            $byUser[$uid] = [
                'date' => [],
                'renewal' => [],
                'covered' => [],
            ];
        }

        if (!empty($userIds)) {
            $placeholders = implode(',', array_map('intval', $userIds));
            $invoiceRows = Database::query(
                "SELECT id, userId, invoiceNumber, invoiceDate, renewalDate, expiryDate
                 FROM `invoices`
                 WHERE userId IN ($placeholders)
                   AND UPPER(COALESCE(status, '')) != 'PENDING'
                 ORDER BY invoiceDate ASC, id ASC"
            );

            $todayStr = date('Y-m-d');
            foreach ($invoiceRows as $inv) {
                $uid = (int) ($inv['userId'] ?? 0);
                if (!isset($byUser[$uid])) continue;
                $invNo = trim((string) ($inv['invoiceNumber'] ?? ('#' . $inv['id'])));

                $dStr = (string) ($inv['invoiceDate'] ?? '');
                $dYr = null;
                if (preg_match('/^(\d{4})/', $dStr, $m)) {
                    $yr = (int) $m[1];
                    $dYr = $yr;
                    if ($yr >= $fromYear && $yr <= $toYear) {
                        if (!isset($byUser[$uid]['date'][$yr])) {
                            $byUser[$uid]['date'][$yr] = ['count' => 0, 'invoiceNumbers' => []];
                        }
                        $byUser[$uid]['date'][$yr]['count']++;
                        $byUser[$uid]['date'][$yr]['invoiceNumbers'][] = $invNo;
                    }
                }

                $rStr = (string) ($inv['renewalDate'] ?: ($inv['expiryDate'] ?? ''));
                $rYr = null;
                if (preg_match('/^(\d{4})/', $rStr, $m)) {
                    $rYr = (int) $m[1];
                    $rDatePart = substr($rStr, 0, 10);

                    // Annual cycle year paid by this invoice: an invoice renewing in 2025 (e.g. 2025-08-24)
                    // paid for the 2024->2025 cycle; 2025->2026 is only paid if renewalDate is in 2026+.
                    $cycleYr = $rYr - 1;
                    if ($dYr !== null && $rYr - $dYr >= 2) {
                        // Multi-year payment (e.g. 2024 -> 2026): dYr is paid, intermediate years up to rYr-1 are Covered.
                        if ($dYr >= $fromYear && $dYr <= $toYear) {
                            if (!isset($byUser[$uid]['renewal'][$dYr])) {
                                $byUser[$uid]['renewal'][$dYr] = ['count' => 0, 'invoiceNumbers' => []];
                            }
                            $byUser[$uid]['renewal'][$dYr]['count']++;
                            $byUser[$uid]['renewal'][$dYr]['invoiceNumbers'][] = $invNo;
                        }
                        $spanStart = max($fromYear, $dYr + 1);
                        $spanEnd = min($toYear, $rYr - 1);
                        for ($cy = $spanStart; $cy <= $spanEnd; $cy++) {
                            if (!isset($byUser[$uid]['covered'][$cy])) {
                                $byUser[$uid]['covered'][$cy] = ['count' => 0, 'invoiceNumbers' => []];
                            }
                            $byUser[$uid]['covered'][$cy]['count']++;
                            $byUser[$uid]['covered'][$cy]['invoiceNumbers'][] = $invNo;
                        }
                    } else {
                        if ($cycleYr >= $fromYear && $cycleYr <= $toYear) {
                            if (!isset($byUser[$uid]['renewal'][$cycleYr])) {
                                $byUser[$uid]['renewal'][$cycleYr] = ['count' => 0, 'invoiceNumbers' => []];
                            }
                            $byUser[$uid]['renewal'][$cycleYr]['count']++;
                            $byUser[$uid]['renewal'][$cycleYr]['invoiceNumbers'][] = $invNo;
                        }
                    }

                    // If renewalDate is in the current year and still in the future (>= today),
                    // the current year is still active / not overdue yet.
                    if ($rYr === $currentYear && preg_match('/^\d{4}-\d{2}-\d{2}$/', $rDatePart) && $rDatePart >= $todayStr) {
                        if ($rYr >= $fromYear && $rYr <= $toYear) {
                            if (!isset($byUser[$uid]['covered'][$rYr])) {
                                $byUser[$uid]['covered'][$rYr] = ['count' => 0, 'invoiceNumbers' => []];
                            }
                            $byUser[$uid]['covered'][$rYr]['count']++;
                            $byUser[$uid]['covered'][$rYr]['invoiceNumbers'][] = $invNo;
                        }
                    }
                } elseif ($dYr !== null && $dYr >= $fromYear && $dYr <= $toYear) {
                    // Fallback when no renewalDate/expiryDate is recorded on the invoice.
                    if (!isset($byUser[$uid]['renewal'][$dYr])) {
                        $byUser[$uid]['renewal'][$dYr] = ['count' => 0, 'invoiceNumbers' => []];
                    }
                    $byUser[$uid]['renewal'][$dYr]['count']++;
                    $byUser[$uid]['renewal'][$dYr]['invoiceNumbers'][] = $invNo;
                }
            }
        }

        $resultUsers = [];
        foreach ($activeUsers as $u) {
            $uid = (int) $u['userId'];
            $minInvYear = (!empty($u['minInvoiceDate']) && preg_match('/^(\d{4})/', (string) $u['minInvoiceDate'], $m))
                ? (int) $m[1]
                : null;
            $renKeys = array_keys($byUser[$uid]['renewal']);
            $minRenYear = !empty($renKeys) ? min($renKeys) : $minInvYear;

            $yearMap = [];
            foreach ($years as $yr) {
                $dEntry = $byUser[$uid]['date'][$yr] ?? null;
                $rEntry = $byUser[$uid]['renewal'][$yr] ?? null;
                $cEntry = $byUser[$uid]['covered'][$yr] ?? null;
                if ($dEntry !== null || $rEntry !== null || $cEntry !== null) {
                    $yearMap[(string) $yr] = [
                        'dateCount' => $dEntry['count'] ?? 0,
                        'dateInvoices' => $dEntry['invoiceNumbers'] ?? [],
                        'renewalCount' => $rEntry['count'] ?? 0,
                        'renewalInvoices' => $rEntry['invoiceNumbers'] ?? [],
                        'coveredCount' => $cEntry['count'] ?? 0,
                        'coveredInvoices' => $cEntry['invoiceNumbers'] ?? [],
                    ];
                }
            }

            $resultUsers[] = [
                'userId' => $uid,
                'name' => $u['name'] ?? null,
                'companyName' => $u['companyName'] ?? null,
                'email' => (string) ($u['email'] ?? ''),
                'displayEmail' => $u['displayEmail'] ?? null,
                'phone' => $u['phone'] ?? null,
                'recoveryPhone' => $u['recoveryPhone'] ?? null,
                'followupCount' => (int) ($qFollowup[$uid]['followupCount'] ?? 0),
                'lastFollowedUpAt' => $qFollowup[$uid]['lastFollowedUpAt'] ?? null,
                'role' => $u['role'] ?? 'USER',
                'createdAt' => $u['createdAt'] ?? null,
                'wsStatus' => $u['wsStatus'] ?? null,
                'currentRenewalDate' => $u['currentRenewalDate'] ?? null,
                'totalInvoices' => (int) ($u['totalInvoices'] ?? 0),
                'minInvoiceDate' => $u['minInvoiceDate'] ?? null,
                'maxInvoiceDate' => $u['maxInvoiceDate'] ?? null,
                'minRenewalDate' => $u['minRenewalDate'] ?? null,
                'maxRenewalDate' => $u['maxRenewalDate'] ?? null,
                'minInvoiceYear' => $minInvYear,
                'minRenewalYear' => $minRenYear,
                'years' => (object) $yearMap,
            ];
        }

        Response::json([
            'fromYear' => $fromYear,
            'toYear' => $toYear,
            'years' => $years,
            'totalActiveWithInvoices' => count($resultUsers),
            'skippedZeroInvoiceUsers' => $skippedZeroInvoiceUsers,
            'users' => $resultUsers,
            'zeroInvoiceUsers' => $zeroInvoiceUsers,
        ]);
    }

    public function adminListForUser(Request $req): void
    {
        self::ensureDiscountPercentColumn();
        $targetUserId = (int) ($req->params['userId'] ?? 0);
        if (!$targetUserId) Response::error('userId is required', 400);

        $user = Database::queryOne(
            'SELECT u.id, u.name, u.companyName, u.email,
                    COALESCE(
                        (SELECT MIN(eu.googleCreatedAt)
                           FROM `ExistingUser` eu
                          WHERE eu.linkedUserId = u.id OR LOWER(eu.username) = LOWER(u.email)),
                        u.createdAt
                    ) AS accountCreatedAt
               FROM `User` u
              WHERE u.id = :id',
            [':id' => $targetUserId]
        );
        if (!$user) Response::error('User not found', 404);

        $parts = explode(' ', trim((string)($user['name'] ?? '')), 2);
        $user['firstName'] = $parts[0] ?? '';
        $user['lastName']  = $parts[1] ?? '';

        $rows = Database::query(
            'SELECT i.id, i.userId, i.orderId, i.invoiceNumber, i.invoiceDate, i.dueDate, i.paymentDate, i.expiryDate, i.renewalDate,
                    i.planName, i.itemDetails, i.baseAmount, i.gstAmount, i.totalAmount, i.discountPercent, i.currency,
                    i.status, i.source, i.notes, i.createdAt,
                    u.name AS userName, u.email AS userEmail,
                    CASE WHEN (i.pdfPath IS NOT NULL AND i.pdfPath != \'\') OR (i.invoiceNumber IS NOT NULL AND i.invoiceNumber != \'\') THEN 1 ELSE 0 END AS hasPdf,
                    CASE WHEN i.pdfPath IS NOT NULL AND i.pdfPath != \'\' THEN 1 ELSE 0 END AS hasAttachment,
                    CASE WHEN (SELECT COUNT(*) FROM `invoices` d WHERE d.userId = i.userId AND d.invoiceNumber = i.invoiceNumber AND COALESCE(d.renewalDate, \'\') = COALESCE(i.renewalDate, \'\')) > 1 THEN 1 ELSE 0 END AS isDuplicate
             FROM `invoices` i
             LEFT JOIN `User` u ON u.id = i.userId
             WHERE i.userId = :uid
             ORDER BY COALESCE(i.renewalDate, i.invoiceDate) DESC, i.invoiceDate DESC, i.id DESC',
            [':uid' => $targetUserId]
        );

        Response::json(['user' => $user, 'invoices' => $rows]);
    }

    public function adminCreate(Request $req): void
    {
        self::ensureDiscountPercentColumn();
        $adminId = (int) ($req->user['userId'] ?? 0);
        $body    = !empty($_POST) ? $_POST : (is_array($req->body) ? $req->body : []);

        $userId        = (int) ($body['userId'] ?? 0);
        $invoiceNumber = trim((string) ($body['invoiceNumber'] ?? ''));
        $invoiceDate   = trim((string) ($body['invoiceDate'] ?? ''));

        if (!$userId)        Response::error('userId is required', 400);
        if (!$invoiceNumber) Response::error('invoiceNumber is required', 400);
        if (!$invoiceDate)   Response::error('invoiceDate is required', 400);

        $user = Database::queryOne('SELECT id FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) Response::error('User not found', 404);

        // Taxable amount + GST% → compute GST amount and total server-side.
        $taxable = isset($body['baseAmount']) && $body['baseAmount'] !== '' ? (float) $body['baseAmount'] : null;
        $gstPct  = isset($body['gstPercent']) && $body['gstPercent'] !== '' ? (float) $body['gstPercent'] : null;
        if ($taxable !== null && $gstPct !== null) {
            if ($taxable <= 0) Response::error('Taxable amount must be greater than 0', 400);
            if ($gstPct < 0 || $gstPct > 100) Response::error('GST (%) must be between 0 and 100', 400);
            $body['baseAmount']  = round($taxable, 2);
            $body['gstAmount']   = round($taxable * $gstPct / 100, 2);
            $body['totalAmount'] = round($body['baseAmount'] + $body['gstAmount'], 2);
        }

        $rawRenewalDate = $_POST['renewalDate'] ?? ($body['renewalDate'] ?? null);
        $renewalDate = CsvHelper::parseDate(is_string($rawRenewalDate) ? $rawRenewalDate : null, null);

        // Validate attachment against invoice data before saving it.
        $pdfPath = $this->handlePdfUpload($userId, [
            'invoiceNumber' => $invoiceNumber,
            'totalAmount'   => $body['totalAmount'] ?? null,
            'userId'        => $userId,
        ], !empty($body['forceAttach']));

        $id = Database::insert(
            'INSERT INTO `invoices`
             (userId, invoiceNumber, invoiceDate, dueDate, paymentDate, expiryDate, renewalDate,
              planName, itemDetails, baseAmount, gstAmount, totalAmount, discountPercent, currency,
              status, pdfPath, source, notes, createdBy)
             VALUES
             (:userId, :invoiceNumber, :invoiceDate, :dueDate, :paymentDate, :expiryDate, :renewalDate,
              :planName, :itemDetails, :baseAmount, :gstAmount, :totalAmount, :discountPercent, :currency,
              :status, :pdfPath, \'MANUAL\', :notes, :createdBy)',
            [
                ':userId'          => $userId,
                ':invoiceNumber'   => $invoiceNumber,
                ':invoiceDate'     => $invoiceDate,
                ':dueDate'         => ($body['dueDate'] ?? '')     ?: null,
                ':paymentDate'     => ($body['paymentDate'] ?? '') ?: null,
                ':expiryDate'      => ($body['expiryDate'] ?? '')  ?: null,
                ':renewalDate'     => $renewalDate,
                ':planName'        => ($body['planName'] ?? '')    ?: null,
                ':itemDetails'     => ($body['itemDetails'] ?? '') ?: null,
                ':baseAmount'      => isset($body['baseAmount'])      && $body['baseAmount']      !== '' ? (float) $body['baseAmount']      : null,
                ':gstAmount'       => isset($body['gstAmount'])       && $body['gstAmount']       !== '' ? (float) $body['gstAmount']       : null,
                ':totalAmount'     => isset($body['totalAmount'])     && $body['totalAmount']     !== '' ? (float) $body['totalAmount']     : null,
                ':discountPercent' => self::parseDiscountPercent($body['discountPercent'] ?? 0),
                ':currency'        => ($body['currency'] ?? '') ?: 'INR',
                ':status'          => ($body['status'] ?? '')   ?: 'PAID',
                ':pdfPath'         => $pdfPath,
                ':notes'           => ($body['notes'] ?? '')    ?: null,
                ':createdBy'       => $adminId,
            ]
        );

        $invStatus = strtoupper(trim((string) (($body['status'] ?? '') ?: 'PAID')));
        $syncCandidate = in_array($invStatus, ['CANCELLED', 'VOID', 'REFUNDED', 'FAILED'], true) ? null : $renewalDate;
        CsvHelper::syncWorkspaceRenewalFromInvoices($userId, null, $syncCandidate);

        $invoice = Database::queryOne(
            "SELECT *,
                    CASE WHEN (pdfPath IS NOT NULL AND pdfPath != '') OR (invoiceNumber IS NOT NULL AND invoiceNumber != '') THEN 1 ELSE 0 END AS hasPdf,
                    CASE WHEN pdfPath IS NOT NULL AND pdfPath != '' THEN 1 ELSE 0 END AS hasAttachment
             FROM `invoices` WHERE id = :id",
            [':id' => $id]
        );
        Response::json(['success' => true, 'invoice' => $invoice], 201);
    }

    public function adminImportCsv(Request $req): void
    {
        self::ensureDiscountPercentColumn();
        self::ensureDetailColumns();
        $dryRun = !empty($_POST['dryRun']) || !empty($req->body['dryRun']);
        $updated = 0;
        $adminId = (int) ($req->user['userId'] ?? 0);
        $targetUserId = (int) ($_POST['userId'] ?? ($req->body['userId'] ?? 0));

        if ($targetUserId > 0) {
            $targetUser = Database::queryOne('SELECT id FROM `User` WHERE id = :id LIMIT 1', [':id' => $targetUserId]);
            if (!$targetUser) {
                Response::error('Target user not found', 404);
            }
        }

        $csv = CsvHelper::openStreamFromRequest($req);
        $stream    = $csv['stream'];
        $delimiter = $csv['delimiter'];
        $headerMap = $csv['headerMap'];
        $columnMap = $csv['columnMap'];
        $rowNumber = $csv['rowNumber'];

        $fallbackUserId = (int) ($_POST['fallbackUserId'] ?? ($req->body['fallbackUserId'] ?? 0));
        if ($fallbackUserId > 0 && !Database::queryOne('SELECT id FROM `User` WHERE id = :id LIMIT 1', [':id' => $fallbackUserId])) {
            $fallbackUserId = 0;
        }

        $userMode = strtolower(trim((string) ($_POST['userMode'] ?? ($req->body['userMode'] ?? ''))));

        $imported = 0;
        $duplicates = 0;
        $skipped = 0;
        $totalRows = 0;
        $errors = [];
        $hasDataRows = false;
        $today = date('Y-m-d');
        $userCacheById = [];
        $userCacheByEmail = [];
        $userCacheByName = [];
        $batchInvoiceCounts = [];
        $pdfRestoreExact = [];
        $pdfRestoreByNum = [];
        $pdfRestoreFile = BASE_PATH . '/config/csv_pdf_restore_map.json';
        if (file_exists($pdfRestoreFile)) {
            $pdfMap = @json_decode((string) @file_get_contents($pdfRestoreFile), true);
            if (is_array($pdfMap)) {
                $pdfRestoreExact = $pdfMap['byExact'] ?? [];
                $pdfRestoreByNum = $pdfMap['byNum'] ?? [];
            }
        }
        $affectedUserIds = [];
        $hasCompanyNameCol = !empty(Database::query("SHOW COLUMNS FROM `User` LIKE 'companyName'"));
        $hasDeletedAtCol   = !empty(Database::query("SHOW COLUMNS FROM `User` LIKE 'deletedAt'"));
        $activeUserCond     = $hasDeletedAtCol ? ' AND deletedAt IS NULL' : '';

        $emailAliases       = ['email', 'useremail', 'customeremail', 'displayemail', 'billingemail', 'clientemail', 'mail'];
        $userIdAliases      = ['userid', 'uid', 'customerid'];
        $csvHasEmailOrIdCol = CsvHelper::hasMappedColumn($headerMap, $columnMap, $emailAliases, 'email')
            || CsvHelper::hasMappedColumn($headerMap, $columnMap, $userIdAliases, 'userId');

        try {
            while (($row = fgetcsv($stream, 0, $delimiter)) !== false) {
                $rowNumber++;
                if (CsvHelper::isEmptyRow($row)) {
                    continue;
                }

                $hasDataRows = true;
                $totalRows++;

                $getVal = static fn(array $aliases, ?string $fieldKey = null): string =>
                    CsvHelper::getRowValue($row, $headerMap, $columnMap, $aliases, $fieldKey);

                $invNum      = $getVal(['invoicenumber', 'invoiceno', 'invoice', 'invnumber', 'invno', 'number', 'invoiceref', 'reference'], 'invoiceNumber');
                $invDateRaw  = $getVal(['invoicedate', 'date', 'createdat', 'billdate'], 'invoiceDate');
                $payDateRaw  = $getVal(['paymentdate', 'paiddate', 'paymenton'], 'paymentDate');
                $planName    = $getVal(['planname', 'plan', 'item', 'itemname', 'product', 'service', 'itemdetails', 'description'], 'planName');
                $itemDetails = $getVal(['itemdetails', 'description', 'details', 'particulars'], 'itemDetails');
                $totalStr    = $getVal(['totalincltax', 'totalamount', 'total', 'amount', 'price', 'grandtotal', 'invoiceamount'], 'totalAmount');
                $baseStr     = $getVal(['amountexcltax', 'baseamount', 'taxableamount', 'base', 'subtotal'], 'baseAmount');
                $gstStr      = $getVal(['taxamount', 'gstamount', 'gst', 'tax'], 'gstAmount');
                $qtyStr      = $getVal(['quantity', 'qty'], 'quantity');
                $rateStr     = $getVal(['rateexcltax', 'rate'], 'rate');
                $discAmtStr  = $getVal(['discountamount', 'discamount'], 'discountAmount');
                $origTotStr  = $getVal(['originaltotalamount', 'originaltotal'], 'originalTotalAmount');
                $taxRateStr  = $getVal(['taxrate', 'gstrate', 'gstpercent'], 'taxRate');
                $discountStr = $getVal(['discountpercent', 'discount', 'discountpct', 'disc', 'discountpercentage'], 'discountPercent');
                $rawStatus   = strtoupper($getVal(['status', 'paymentstatus', 'state'], 'status'));
                $notes       = $getVal(['notes', 'note', 'remarks', 'comment', 'memo'], 'notes');
                $userEmail   = $getVal($emailAliases, 'email');
                $custName    = $getVal(['customername', 'companyname', 'company', 'clientname', 'client', 'name', 'account', 'organization', 'username'], 'customerName');
                $rowUid      = $getVal($userIdAliases, 'userId');
                $renewalStr  = $getVal(['renewaldate', 'renewal', 'nextrenewal', 'nextrenewaldate', 'expirydate', 'duedate'], 'renewalDate');
                $currency    = strtoupper($getVal(['currency'], 'currency')) ?: 'INR';

                // Determine user with strict active-account priority:
                // - Only route directly to $targetUserId / $fallbackUserId when:
                //   (a) $userMode === 'force_target', OR
                //   (b) $userMode === 'target' AND the CSV has no email/userId columns at all, OR
                //   (c) the row itself has no explicit identifier ($rowUid === '' && $userEmail === '' && $custName === '').
                // - Otherwise resolve ONLY the explicit CSV identifier against active accounts
                //   (never silently falling back to $targetUserId / $fallbackUserId or matching soft-deleted rows).
                $uid = 0;
                $hasRowIdentifier = ($rowUid !== '' || $userEmail !== '' || $custName !== '');

                if ($userMode === 'force_target' || ($userMode === 'target' && !$csvHasEmailOrIdCol) || !$hasRowIdentifier) {
                    $uid = $targetUserId > 0 ? $targetUserId : $fallbackUserId;
                } else {
                    if ($rowUid !== '' && ctype_digit($rowUid) && (int) $rowUid > 0) {
                        $candidateId = (int) $rowUid;
                        if (!array_key_exists($candidateId, $userCacheById)) {
                            $foundById = Database::queryOne(
                                "SELECT id FROM `User` WHERE id = :id{$activeUserCond} LIMIT 1",
                                [':id' => $candidateId]
                            );
                            $userCacheById[$candidateId] = $foundById ? (int) $foundById['id'] : 0;
                        }
                        $uid = $userCacheById[$candidateId];
                    }

                    if (!$uid && $userEmail !== '') {
                        $uid = CsvHelper::resolveActiveUserId($userEmail, $userCacheByEmail, $hasDeletedAtCol);
                    }

                    // Only resolve by customer name when no explicit email or userId was provided on the row
                    if (!$uid && $userEmail === '' && $rowUid === '' && $custName !== '') {
                        $nameKey = strtolower($custName);
                        if (!array_key_exists($nameKey, $userCacheByName)) {
                            $foundByName = null;
                            if ($hasCompanyNameCol) {
                                $foundByName = Database::queryOne(
                                    "SELECT id FROM `User` WHERE LOWER(TRIM(companyName)) = LOWER(:c){$activeUserCond} LIMIT 1",
                                    [':c' => $custName]
                                );
                            }
                            if (!$foundByName) {
                                $foundByName = Database::queryOne(
                                    "SELECT id FROM `User` WHERE LOWER(TRIM(name)) = LOWER(:c){$activeUserCond} LIMIT 1",
                                    [':c' => $custName]
                                );
                            }
                            $userCacheByName[$nameKey] = $foundByName ? (int) $foundByName['id'] : 0;
                        }
                        $uid = $userCacheByName[$nameKey];
                    }
                }

                if (!$uid) {
                    $skipped++;
                    $hint = $userEmail !== ''
                        ? "email '{$userEmail}'"
                        : ($custName !== '' ? "customer '{$custName}'" : ($rowUid !== '' ? "userId '{$rowUid}'" : 'please provide userId, email, or customer name'));
                    $errors[] = "Row {$rowNumber}: User not found ({$hint})";
                    continue;
                }

                // Treat placeholder invoice numbers as blank so a unique ref is generated
                if ($invNum === '' || in_array(strtoupper($invNum), ['-', '--', 'N/A', 'NA', 'NONE', 'NIL', 'NULL', '.', '0'], true)) {
                    $invNum = 'INV-MANUAL-' . strtoupper(bin2hex(random_bytes(4)));
                }
                $invNum = substr($invNum, 0, 100);

                $invDate = CsvHelper::parseDate($invDateRaw, $today) ?? $today;
                $renewalDate = CsvHelper::parseDate($renewalStr, null);

                $status = in_array($rawStatus, ['', 'PAID', 'ACTIVE', 'COMPLETED', 'SUCCESS', 'SETTLED'], true)
                    ? 'PAID'
                    : substr($rawStatus, 0, 20);

                $paymentDate = ($status === 'PAID')
                    ? ($payDateRaw !== '' ? CsvHelper::parseDate($payDateRaw, $invDate) : $invDate)
                    : null;

                $total = CsvHelper::parseAmount($totalStr);
                $base  = CsvHelper::parseAmount($baseStr);
                $gst   = CsvHelper::parseAmount($gstStr);
                $discountPercent = self::parseDiscountPercent($discountStr);

                // Values are stored exactly as written in the sheet. Only legacy CSVs without
                // both Amount (Excl. Tax) and Tax Amount columns get derived figures.
                $hasExactBreakdown = ($baseStr !== '' && $gstStr !== '');
                if (!$hasExactBreakdown) {
                    if ($total <= 0 && $base > 0) {
                        $total = round($base * 1.18, 2);
                        $gst   = round($total - $base, 2);
                    } elseif ($total > 0 && $base <= 0) {
                        $base = round($total / 1.18, 2);
                        $gst  = round($total - $base, 2);
                    }
                } else {
                    $total = self::exactAmount($totalStr) ?? $total;
                    $base  = self::exactAmount($baseStr)  ?? $base;
                    $gst   = self::exactAmount($gstStr)   ?? $gst;
                }
                $qty      = self::exactAmount($qtyStr);
                $rate     = self::exactAmount($rateStr);
                $discAmt  = self::exactAmount($discAmtStr);
                $origTot  = self::exactAmount($origTotStr);
                $taxRate  = self::exactAmount($taxRateStr);

                // Match N-th occurrence in this CSV batch to N-th existing row in DB (preserves multi-line invoices, prevents duplicates on re-upload).
                $dupKey = $uid . '|' . strtolower($invNum) . '|' . ($renewalDate ?? '');
                $occIndex = (int) ($batchInvoiceCounts[$dupKey] ?? 0);
                $batchInvoiceCounts[$dupKey] = $occIndex + 1;
                $existingInv = Database::queryOne(
                    "SELECT id FROM `invoices` WHERE userId = :uid AND invoiceNumber = :num AND COALESCE(renewalDate, '') = :ren ORDER BY id ASC LIMIT 1 OFFSET " . $occIndex,
                    [':uid' => $uid, ':num' => $invNum, ':ren' => $renewalDate ?? '']
                );

                try {
                    $planSafe = function_exists('mb_substr')
                        ? mb_substr($planName ?: 'Cloud Storage', 0, 255, 'UTF-8')
                        : substr($planName ?: 'Cloud Storage', 0, 255);
                    if ($dryRun) {
                        if ($existingInv) { $updated++; } else { $imported++; }
                        $affectedUserIds[$uid] = false;
                    } elseif ($existingInv) {
                        Database::execute(
                            'UPDATE `invoices` SET
                                invoiceDate = :invoiceDate,
                                paymentDate = :paymentDate,
                                renewalDate = :renewalDate,
                                planName = :planName,
                                itemDetails = :itemDetails,
                                baseAmount = :baseAmount,
                                gstAmount = :gstAmount,
                                totalAmount = :totalAmount,
                                discountPercent = :discountPercent,
                                quantity = :quantity, rate = :rate, discountAmount = :discountAmount,
                                originalTotalAmount = :originalTotal, taxRate = :taxRate,
                                currency = :currency,
                                status = :status,
                                notes = :notes
                             WHERE id = :id',
                            [
                                ':invoiceDate'     => $invDate,
                                ':paymentDate'     => $paymentDate,
                                ':renewalDate'     => $renewalDate,
                                ':planName'        => $planSafe,
                                ':itemDetails'     => $itemDetails ?: ($planName ?: 'Manual Imported Transaction'),
                                ':baseAmount'      => $base,
                                ':gstAmount'       => $gst,
                                ':totalAmount'     => $total,
                                ':discountPercent' => $discountPercent,
                                ':quantity'        => $qty,
                                ':rate'            => $rate,
                                ':discountAmount'  => $discAmt,
                                ':originalTotal'   => $origTot,
                                ':taxRate'         => $taxRate,
                                ':currency'        => substr($currency, 0, 10),
                                ':status'          => $status,
                                ':notes'           => $notes,
                                ':id'              => (int) $existingInv['id'],
                            ]
                        );
                        $updated++;
                        $affectedUserIds[$uid] = true;
                    } else {
                        $restoredPdfPath = $pdfRestoreExact[$dupKey]
                            ?? $pdfRestoreByNum[$uid . '|' . strtolower($invNum)]
                            ?? null;
                        if ($restoredPdfPath && !@file_exists($restoredPdfPath)) {
                            $restoredPdfPath = null;
                        }
                        Database::insert(
                            'INSERT INTO `invoices`
                             (userId, invoiceNumber, invoiceDate, paymentDate, renewalDate, planName, itemDetails,
                              baseAmount, gstAmount, totalAmount, discountPercent, quantity, rate, discountAmount, originalTotalAmount, taxRate,
                              currency, status, pdfPath, source, notes, createdBy)
                             VALUES
                             (:userId, :invoiceNumber, :invoiceDate, :paymentDate, :renewalDate, :planName, :itemDetails,
                              :baseAmount, :gstAmount, :totalAmount, :discountPercent, :quantity, :rate, :discountAmount, :originalTotal, :taxRate,
                              :currency, :status, :pdfPath, \'MANUAL\', :notes, :createdBy)',
                            [
                                ':userId'          => $uid,
                                ':invoiceNumber'   => $invNum,
                                ':invoiceDate'     => $invDate,
                                ':paymentDate'     => $paymentDate,
                                ':renewalDate'     => $renewalDate,
                                ':planName'        => $planSafe,
                                ':itemDetails'     => $itemDetails ?: ($planName ?: 'Manual Imported Transaction'),
                                ':baseAmount'      => $base,
                                ':gstAmount'       => $gst,
                                ':totalAmount'     => $total,
                                ':discountPercent' => $discountPercent,
                                ':quantity'        => $qty,
                                ':rate'            => $rate,
                                ':discountAmount'  => $discAmt,
                                ':originalTotal'   => $origTot,
                                ':taxRate'         => $taxRate,
                                ':currency'        => substr($currency, 0, 10),
                                ':status'          => $status,
                                ':pdfPath'         => $restoredPdfPath,
                                ':notes'           => $notes,
                                ':createdBy'       => $adminId,
                            ]
                        );
                        $imported++;
                        $affectedUserIds[$uid] = true;
                    }
                } catch (Throwable $e) {
                    $skipped++;
                    $errors[] = "Row {$rowNumber}: " . $e->getMessage();
                }
            }
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }

        if (!$hasDataRows) {
            Response::error('CSV file is empty or missing data rows', 400);
        }

        foreach ($affectedUserIds as $affectedUid => $doSync) {
            if ($doSync === true) {
                CsvHelper::syncWorkspaceRenewalFromInvoices((int) $affectedUid);
            }
        }

        Response::json([
            'success'    => true,
            'dryRun'     => $dryRun,
            'totalRows'  => $totalRows,
            'imported'   => $imported,
            'updated'    => $updated,
            'duplicates' => $duplicates,
            'skipped'    => $skipped,
            'errors'     => $errors,
        ]);
    }

    public function adminUpdate(Request $req): void
    {
        self::ensureDiscountPercentColumn();
        $invoiceId = (int) ($req->params['id'] ?? 0);
        if (!$invoiceId) Response::error('id is required', 400);

        $existing = Database::queryOne('SELECT * FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        if (!$existing) Response::error('Invoice not found', 404);

        $body = !empty($_POST) ? $_POST : (is_array($req->body) ? $req->body : []);

        // Handle optional new attachment upload (multipart)
        $pdfPath = $existing['pdfPath'];
        $newPath = $this->handlePdfUpload((int) $existing['userId'], [
            'invoiceNumber' => $body['invoiceNumber'] ?? $existing['invoiceNumber'],
            'totalAmount'   => $body['totalAmount'] ?? $existing['totalAmount'],
            'userId'        => isset($body['userId']) && $body['userId'] ? (int) $body['userId'] : (int) $existing['userId'],
        ], !empty($body['forceAttach']));
        if ($newPath) {
            // Remove old attachment
            if ($existing['pdfPath'] && $existing['pdfPath'] !== $newPath && file_exists($existing['pdfPath'])) {
                @unlink($existing['pdfPath']);
            }
            $pdfPath = $newPath;
        }

        $newUserId = isset($body['userId']) && $body['userId'] ? (int) $body['userId'] : (int) $existing['userId'];
        $newRenewalDate = array_key_exists('renewalDate', $body)
            ? CsvHelper::parseDate(is_string($body['renewalDate']) ? $body['renewalDate'] : null, null)
            : ($existing['renewalDate'] ? substr((string) $existing['renewalDate'], 0, 10) : null);
        $newStatus = strtoupper(trim((string) ($body['status'] ?? ($existing['status'] ?? ''))));

        Database::execute(
            'UPDATE `invoices` SET
                userId        = :userId,
                invoiceNumber = :invoiceNumber,
                invoiceDate   = :invoiceDate,
                dueDate       = :dueDate,
                paymentDate   = :paymentDate,
                expiryDate    = :expiryDate,
                renewalDate   = :renewalDate,
                planName      = :planName,
                itemDetails   = :itemDetails,
                baseAmount      = :baseAmount,
                gstAmount       = :gstAmount,
                totalAmount     = :totalAmount,
                discountPercent = :discountPercent,
                currency        = :currency,
                status        = :status,
                pdfPath       = :pdfPath,
                notes         = :notes
             WHERE id = :id',
            [
                ':userId'        => $newUserId,
                ':invoiceNumber' => $body['invoiceNumber'] ?? $existing['invoiceNumber'],
                ':invoiceDate'   => $body['invoiceDate']   ?? $existing['invoiceDate'],
                ':dueDate'       => ($body['dueDate']      ?? $existing['dueDate'])     ?: null,
                ':paymentDate'   => ($body['paymentDate']  ?? $existing['paymentDate']) ?: null,
                ':expiryDate'    => ($body['expiryDate']   ?? $existing['expiryDate'])  ?: null,
                ':renewalDate'   => $newRenewalDate,
                ':planName'      => ($body['planName']     ?? $existing['planName'])    ?: null,
                ':itemDetails'   => ($body['itemDetails']  ?? $existing['itemDetails']) ?: null,
                ':baseAmount'      => isset($body['baseAmount'])      ? ((float) $body['baseAmount'])                  : $existing['baseAmount'],
                ':gstAmount'       => isset($body['gstAmount'])       ? ((float) $body['gstAmount'])                   : $existing['gstAmount'],
                ':totalAmount'     => isset($body['totalAmount'])     ? ((float) $body['totalAmount'])                 : $existing['totalAmount'],
                ':discountPercent' => array_key_exists('discountPercent', $body) ? self::parseDiscountPercent($body['discountPercent']) : ($existing['discountPercent'] ?? 0),
                ':currency'        => $body['currency'] ?? $existing['currency'],
                ':status'        => $body['status']   ?? $existing['status'],
                ':pdfPath'       => $pdfPath,
                ':notes'         => ($body['notes']   ?? $existing['notes']) ?: null,
                ':id'            => $invoiceId,
            ]
        );

        $syncCandidate = in_array($newStatus, ['CANCELLED', 'VOID', 'REFUNDED', 'FAILED'], true) ? null : $newRenewalDate;
        CsvHelper::syncWorkspaceRenewalFromInvoices($newUserId, $existing['renewalDate'] ?? null, $syncCandidate);
        if ($newUserId !== (int) $existing['userId']) {
            CsvHelper::syncWorkspaceRenewalFromInvoices((int) $existing['userId'], $existing['renewalDate'] ?? null);
        }

        $invoice = Database::queryOne(
            "SELECT *,
                    CASE WHEN (pdfPath IS NOT NULL AND pdfPath != '') OR (invoiceNumber IS NOT NULL AND invoiceNumber != '') THEN 1 ELSE 0 END AS hasPdf,
                    CASE WHEN pdfPath IS NOT NULL AND pdfPath != '' THEN 1 ELSE 0 END AS hasAttachment
             FROM `invoices` WHERE id = :id",
            [':id' => $invoiceId]
        );
        Response::json(['success' => true, 'invoice' => $invoice]);
    }

    public function adminAttachFile(Request $req): void
    {
        $caller     = $req->user;
        $callerRole = strtoupper((string) ($caller['role'] ?? ''));
        $adminId    = (int) ($caller['userId'] ?? 0);
        if ($callerRole !== 'SUPERADMIN') {
            $callerPerms  = ConfigService::getEffectiveRolePermissions($adminId, $callerRole);
            $callerRights = ConfigService::getEffectiveUserRights($adminId, $callerRole);
            $invPerm      = strtolower((string) ($callerPerms['invoices'] ?? 'none'));
            $canEditInvoices = in_array($invPerm, ['full', 'limited'], true);
            $canAttachRight  = !empty($callerRights['canAttachInvoices']);
            if (!$canEditInvoices && !$canAttachRight) {
                Response::error('Forbidden: You do not have permission to attach invoice files', 403);
            }
        }

        $invoiceId = (int) ($req->params['id'] ?? 0);
        if (!$invoiceId) {
            Response::error('id is required', 400);
        }

        $existing = Database::queryOne('SELECT id, userId, pdfPath, invoiceNumber, totalAmount FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        if (!$existing) {
            Response::error('Invoice not found', 404);
        }

        $newPath = $this->handlePdfUpload((int) $existing['userId'], [
            'invoiceNumber' => $existing['invoiceNumber'],
            'totalAmount'   => $existing['totalAmount'],
            'userId'        => (int) $existing['userId'],
        ], !empty($_POST['forceAttach']));
        if (!$newPath) {
            Response::error('No valid attachment file uploaded (PDF, PNG, JPG, WEBP up to 10 MB)', 400);
        }

        if (!empty($existing['pdfPath']) && $existing['pdfPath'] !== $newPath && file_exists($existing['pdfPath'])) {
            @unlink($existing['pdfPath']);
        }

        Database::execute(
            'UPDATE `invoices` SET pdfPath = :pdfPath WHERE id = :id',
            [
                ':pdfPath' => $newPath,
                ':id'      => $invoiceId,
            ]
        );

        $updatedRow = Database::queryOne(
            "SELECT i.id, i.userId, i.orderId, i.invoiceNumber, i.invoiceDate, i.dueDate,
                    i.paymentDate, i.expiryDate, i.renewalDate, i.planName, i.itemDetails,
                    i.baseAmount, i.gstAmount, i.totalAmount, i.currency, i.status, i.source,
                    i.pdfPath, i.notes, i.createdAt,
                    u.name AS userName, u.email AS userEmail,
                    CASE WHEN (i.pdfPath IS NOT NULL AND i.pdfPath != '') OR (i.invoiceNumber IS NOT NULL AND i.invoiceNumber != '') THEN 1 ELSE 0 END AS hasPdf,
                    CASE WHEN i.pdfPath IS NOT NULL AND i.pdfPath != '' THEN 1 ELSE 0 END AS hasAttachment,
                    CASE WHEN (SELECT COUNT(*) FROM `invoices` d WHERE d.userId = i.userId AND d.invoiceNumber = i.invoiceNumber AND COALESCE(d.renewalDate, '') = COALESCE(i.renewalDate, '')) > 1 THEN 1 ELSE 0 END AS isDuplicate
             FROM `invoices` i
             LEFT JOIN `User` u ON u.id = i.userId
             WHERE i.id = :id",
            [':id' => $invoiceId]
        );

        Response::json([
            'success' => true,
            'invoice' => $updatedRow,
        ]);
    }

    public function adminDelete(Request $req): void
    {
        $invoiceId = (int) ($req->params['id'] ?? 0);
        if (!$invoiceId) Response::error('id is required', 400);

        $existing = Database::queryOne('SELECT id, userId, pdfPath, renewalDate FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        if (!$existing) Response::error('Invoice not found', 404);

        // Remove PDF file from disk
        if (!empty($existing['pdfPath']) && file_exists($existing['pdfPath'])) {
            @unlink($existing['pdfPath']);
        }

        Database::execute('DELETE FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        CsvHelper::syncWorkspaceRenewalFromInvoices((int) $existing['userId'], $existing['renewalDate'] ?? null);
        Response::json(['success' => true]);
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    /**
     * Compare text of an uploaded PDF with invoice number, total amount and customer name.
     * Returns a list of mismatching field labels. Empty when it matches OR when the PDF has
     * no extractable text (scanned) — those cannot be verified.
     *
     * @param array{invoiceNumber?:mixed,totalAmount?:mixed,userId?:mixed} $expect
     * @return string[]
     */
    private static function detectAttachmentMismatch(string $tmpPath, array $expect): array
    {
        $text = self::extractPdfText($tmpPath);
        if ($text === null || trim($text) === '') {
            return [];
        }

        $norm = static fn(string $s): string => preg_replace('/[^a-z0-9]/', '', strtolower($s)) ?? '';
        $haystack = $norm($text);
        $mismatch = [];

        $invNo = $norm((string) ($expect['invoiceNumber'] ?? ''));
        if ($invNo !== '' && !str_contains($haystack, $invNo)) {
            $mismatch[] = 'invoice number';
        }

        $total = $expect['totalAmount'] ?? null;
        if ($total !== null && $total !== '' && (float) $total > 0) {
            $t = (float) $total;
            $plain = preg_replace('/[,\s]/', '', $text) ?? '';
            $candidates = [number_format($t, 2, '.', ''), rtrim(rtrim(number_format($t, 2, '.', ''), '0'), '.')];
            $found = false;
            foreach ($candidates as $c) {
                if ($c !== '' && preg_match('/(?<![0-9.])' . preg_quote($c, '/') . '(?![0-9])/', $plain)) {
                    $found = true;
                    break;
                }
            }
            if (!$found) {
                $mismatch[] = 'amount';
            }
        }

        $uid = (int) ($expect['userId'] ?? 0);
        if ($uid > 0) {
            $u = Database::queryOne('SELECT name, companyName FROM `User` WHERE id = :id', [':id' => $uid]);
            $names = array_filter([(string) ($u['name'] ?? ''), (string) ($u['companyName'] ?? '')], static fn($n) => trim($n) !== '');
            if (!empty($names)) {
                $ok = false;
                foreach ($names as $n) {
                    $tokens = array_filter(preg_split('/\s+/', strtolower(trim($n))) ?: [], static fn($tk) => strlen($tk) >= 3);
                    if (empty($tokens)) {
                        $ok = str_contains($haystack, $norm($n));
                    } else {
                        $ok = true;
                        foreach ($tokens as $tk) {
                            if (!str_contains($haystack, $norm($tk))) { $ok = false; break; }
                        }
                    }
                    if ($ok) break;
                }
                if (!$ok) {
                    $mismatch[] = 'customer name';
                }
            }
        }

        return $mismatch;
    }

    private static function extractPdfText(string $path): ?string
    {
        if (!function_exists('shell_exec') || in_array('shell_exec', array_map('trim', explode(',', (string) ini_get('disable_functions'))), true)) {
            return null;
        }
        $out = @shell_exec('pdftotext -layout -q ' . escapeshellarg($path) . ' - 2>/dev/null');
        return is_string($out) ? $out : null;
    }

    private function getUploadDir(int $userId): string
    {
        $base = env('INVOICE_UPLOAD_DIR', self::UPLOAD_DIR);
        if (!is_dir($base)) {
            @mkdir($base, 0755, true);
        }
        if (!is_dir($base) || !is_writable($base)) {
            $base = dirname(__DIR__) . '/storage/invoices';
            if (!is_dir($base)) {
                @mkdir($base, 0755, true);
            }
        }
        $dir = $base . '/' . $userId;
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        return $dir;
    }

    /**
     * Saves an uploaded attachment (`attachment`, `pdfFile`, or `file`) to disk
     * (PDF, PNG, JPG, WEBP up to 10 MB) and returns its absolute path, or null if no file was uploaded.
     */
    private function handlePdfUpload(int $userId, ?array $expect = null, bool $force = false): ?string
    {
        $file = null;
        foreach (['attachment', 'pdfFile', 'file'] as $field) {
            if (!empty($_FILES[$field]) && is_array($_FILES[$field])) {
                $err = (int) ($_FILES[$field]['error'] ?? UPLOAD_ERR_NO_FILE);
                if ($err === UPLOAD_ERR_OK) {
                    $file = $_FILES[$field];
                    break;
                }
                if ($err !== UPLOAD_ERR_NO_FILE) {
                    Response::error('File upload failed (error code ' . $err . ')', 400);
                }
            }
        }

        if ($file === null || empty($file['tmp_name'])) {
            return null;
        }

        if (($file['size'] ?? 0) > self::MAX_PDF_BYTES) {
            Response::error('Attachment exceeds 10 MB limit', 400);
        }

        $allowedMimeMap = [
            'application/pdf' => 'pdf',
            'image/png'       => 'png',
            'image/jpeg'      => 'jpg',
            'image/webp'      => 'webp',
        ];

        $mime = '';
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo !== false) {
                $mime = (string) (finfo_file($finfo, $file['tmp_name']) ?: '');
                finfo_close($finfo);
            }
        }
        if ($mime === '' && function_exists('mime_content_type')) {
            $mime = (string) (mime_content_type($file['tmp_name']) ?: '');
        }

        if (!isset($allowedMimeMap[$mime])) {
            Response::error('Only PDF, PNG, JPG, and WEBP files are accepted', 400);
        }

        if ($expect !== null && !$force && $mime === 'application/pdf') {
            $mismatch = self::detectAttachmentMismatch((string) $file['tmp_name'], $expect);
            if (!empty($mismatch)) {
                Response::json([
                    'error'      => 'Attachment does not match this invoice (' . implode(' / ', $mismatch) . ' differs)',
                    'code'       => 'ATTACHMENT_MISMATCH',
                    'mismatches' => $mismatch,
                ], 409);
            }
        }

        $ext = $allowedMimeMap[$mime];
        $dir = $this->getUploadDir($userId);
        $dest = $dir . '/' . bin2hex(random_bytes(8)) . '.' . $ext;

        $moved = @move_uploaded_file($file['tmp_name'], $dest);
        if (!$moved && PHP_SAPI === 'cli' && is_file($file['tmp_name'])) {
            $moved = @rename($file['tmp_name'], $dest) || @copy($file['tmp_name'], $dest);
        }
        if (!$moved) {
            Response::error('Failed to save uploaded file', 500);
        }
        @chmod($dest, 0644);

        return $dest;
    }
}
