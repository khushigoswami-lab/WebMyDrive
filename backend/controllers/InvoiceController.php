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

    // ── User endpoints ────────────────────────────────────────────────────────

    public function myInvoices(Request $req): void
    {
        $userId = (int) ($req->user['userId'] ?? 0);
        if (!$userId) Response::error('Unauthorized', 401);

        $rows = Database::query(
            'SELECT id, orderId, invoiceNumber, invoiceDate, paymentDate, expiryDate, renewalDate,
                    planName, itemDetails, baseAmount, gstAmount, totalAmount, currency,
                    status, source, createdAt,
                    CASE WHEN (pdfPath IS NOT NULL AND pdfPath != \'\') OR (invoiceNumber IS NOT NULL AND invoiceNumber != \'\') THEN 1 ELSE 0 END AS hasPdf
             FROM `invoices`
             WHERE userId = :uid
             ORDER BY invoiceDate DESC',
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
            'SELECT pdfPath, invoiceNumber, userId FROM `invoices` WHERE id = :id',
            [':id' => $invoiceId]
        );

        if (!$row) Response::error('Invoice not found', 404);

        // Users can only download their own invoices; admins can download any
        $role = $req->user['role'] ?? '';
        $isAdmin = in_array($role, ['ADMIN', 'SUPERADMIN'], true);
        if (!$isAdmin && (int) $row['userId'] !== $userId) {
            Response::error('Forbidden', 403);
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
            Response::error('PDF file not available', 404);
        }

        $filename = 'Invoice_' . preg_replace('/[^A-Za-z0-9_\-]/', '_', $row['invoiceNumber']) . '.pdf';

        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, no-cache');
        readfile($path);
        exit;
    }

    // ── Admin endpoints ───────────────────────────────────────────────────────

    public function adminListAll(Request $req): void
    {
        $limit  = min(100, max(1, (int) ($req->query['limit'] ?? 50)));
        $page   = max(1, (int) ($req->query['page'] ?? 1));
        $offset = ($page - 1) * $limit;
        $search = trim((string) ($req->query['search'] ?? ''));
        $status = trim((string) ($req->query['status'] ?? ''));
        $source = trim((string) ($req->query['source'] ?? ''));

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

        $whereSql = implode(' AND ', $where);

        $totalInvoices = (int) Database::scalar(
            "SELECT COUNT(*) FROM `invoices` i LEFT JOIN `User` u ON u.id = i.userId WHERE $whereSql",
            $params
        );

        $rows = Database::query(
            "SELECT i.id, i.userId, i.orderId, i.invoiceNumber, i.invoiceDate, i.dueDate,
                    i.paymentDate, i.expiryDate, i.renewalDate, i.planName, i.itemDetails,
                    i.baseAmount, i.gstAmount, i.totalAmount, i.currency, i.status, i.source,
                    i.notes, i.createdAt,
                    u.name AS userName, u.email AS userEmail,
                    CASE WHEN (i.pdfPath IS NOT NULL AND i.pdfPath != '') OR (i.invoiceNumber IS NOT NULL AND i.invoiceNumber != '') THEN 1 ELSE 0 END AS hasPdf
             FROM `invoices` i
             LEFT JOIN `User` u ON u.id = i.userId
             WHERE $whereSql
             ORDER BY i.invoiceDate DESC, i.id DESC
             LIMIT :limit OFFSET :offset",
            array_merge($params, [':limit' => $limit, ':offset' => $offset])
        );

        // KPI summary stats
        $stats = Database::queryOne(
            "SELECT 
                COUNT(*) AS totalCount,
                COALESCE(SUM(totalAmount), 0) AS totalAmount,
                COALESCE(SUM(CASE WHEN status = 'PAID' THEN totalAmount ELSE 0 END), 0) AS paidAmount,
                COALESCE(SUM(CASE WHEN source = 'SYSTEM' THEN 1 ELSE 0 END), 0) AS zohoCount,
                COALESCE(SUM(CASE WHEN source = 'MANUAL' THEN 1 ELSE 0 END), 0) AS manualCount
             FROM `invoices`"
        ) ?: [
            'totalCount' => 0,
            'totalAmount' => 0,
            'paidAmount' => 0,
            'zohoCount' => 0,
            'manualCount' => 0,
        ];

        Response::json([
            'invoices' => $rows,
            'total'    => $totalInvoices,
            'page'     => $page,
            'limit'    => $limit,
            'stats'    => [
                'totalCount'  => (int) ($stats['totalCount'] ?? 0),
                'totalAmount' => (float) ($stats['totalAmount'] ?? 0),
                'paidAmount'  => (float) ($stats['paidAmount'] ?? 0),
                'zohoCount'   => (int) ($stats['zohoCount'] ?? 0),
                'manualCount' => (int) ($stats['manualCount'] ?? 0),
            ],
        ]);
    }

    public function adminListForUser(Request $req): void
    {
        $targetUserId = (int) ($req->params['userId'] ?? 0);
        if (!$targetUserId) Response::error('userId is required', 400);

        $user = Database::queryOne('SELECT id, name, email FROM `User` WHERE id = :id', [':id' => $targetUserId]);
        if (!$user) Response::error('User not found', 404);

        $parts = explode(' ', trim((string)($user['name'] ?? '')), 2);
        $user['firstName'] = $parts[0] ?? '';
        $user['lastName']  = $parts[1] ?? '';

        $rows = Database::query(
            'SELECT id, orderId, invoiceNumber, invoiceDate, dueDate, paymentDate, expiryDate, renewalDate,
                    planName, itemDetails, baseAmount, gstAmount, totalAmount, currency,
                    status, source, notes, createdAt,
                    CASE WHEN (pdfPath IS NOT NULL AND pdfPath != \'\') OR (invoiceNumber IS NOT NULL AND invoiceNumber != \'\') THEN 1 ELSE 0 END AS hasPdf
             FROM `invoices`
             WHERE userId = :uid
             ORDER BY invoiceDate DESC, id DESC',
            [':uid' => $targetUserId]
        );

        Response::json(['user' => $user, 'invoices' => $rows]);
    }

    public function adminCreate(Request $req): void
    {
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

        $pdfPath = $this->handlePdfUpload($userId);

        $id = Database::insert(
            'INSERT INTO `invoices`
             (userId, invoiceNumber, invoiceDate, dueDate, paymentDate, expiryDate, renewalDate,
              planName, itemDetails, baseAmount, gstAmount, totalAmount, currency,
              status, pdfPath, source, notes, createdBy)
             VALUES
             (:userId, :invoiceNumber, :invoiceDate, :dueDate, :paymentDate, :expiryDate, :renewalDate,
              :planName, :itemDetails, :baseAmount, :gstAmount, :totalAmount, :currency,
              :status, :pdfPath, \'MANUAL\', :notes, :createdBy)',
            [
                ':userId'        => $userId,
                ':invoiceNumber' => $invoiceNumber,
                ':invoiceDate'   => $invoiceDate,
                ':dueDate'       => $body['dueDate']     ?: null,
                ':paymentDate'   => $body['paymentDate'] ?: null,
                ':expiryDate'    => $body['expiryDate']  ?: null,
                ':renewalDate'   => $body['renewalDate'] ?: null,
                ':planName'      => $body['planName']    ?: null,
                ':itemDetails'   => $body['itemDetails'] ?: null,
                ':baseAmount'    => isset($body['baseAmount'])  && $body['baseAmount']  !== '' ? (float) $body['baseAmount']  : null,
                ':gstAmount'     => isset($body['gstAmount'])   && $body['gstAmount']   !== '' ? (float) $body['gstAmount']   : null,
                ':totalAmount'   => isset($body['totalAmount']) && $body['totalAmount'] !== '' ? (float) $body['totalAmount'] : null,
                ':currency'      => $body['currency'] ?: 'INR',
                ':status'        => $body['status']   ?: 'PAID',
                ':pdfPath'       => $pdfPath,
                ':notes'         => $body['notes']    ?: null,
                ':createdBy'     => $adminId,
            ]
        );

        $invoice = Database::queryOne('SELECT * FROM `invoices` WHERE id = :id', [':id' => $id]);
        Response::json(['success' => true, 'invoice' => $invoice], 201);
    }

    public function adminImportCsv(Request $req): void
    {
        $adminId = (int) ($req->user['userId'] ?? 0);
        $targetUserId = (int) ($_POST['userId'] ?? ($req->body['userId'] ?? 0));

        $csvContent = '';
        if (!empty($_FILES['csvFile']) && $_FILES['csvFile']['error'] === UPLOAD_ERR_OK) {
            $csvContent = file_get_contents($_FILES['csvFile']['tmp_name']);
        } elseif (!empty($_POST['csvData'])) {
            $csvContent = (string) $_POST['csvData'];
        } elseif (!empty($req->body['csvData'])) {
            $csvContent = (string) $req->body['csvData'];
        }

        if (empty(trim($csvContent))) {
            Response::error('No CSV file or data provided', 400);
        }

        $lines = preg_split("/\r\n|\n|\r/", trim($csvContent));
        if (count($lines) < 2) {
            Response::error('CSV file is empty or missing data rows', 400);
        }

        // Parse header
        $header = str_getcsv(array_shift($lines));
        $headerMap = [];
        foreach ($header as $idx => $col) {
            $key = strtolower(trim(preg_replace('/[^a-zA-Z0-9]/', '', (string)$col)));
            $headerMap[$key] = $idx;
        }

        $imported = 0;
        $skipped = 0;
        $errors = [];

        foreach ($lines as $lineIndex => $line) {
            $line = trim($line);
            if ($line === '') continue;

            $row = str_getcsv($line);
            $getVal = function(array $aliases) use ($row, $headerMap): string {
                foreach ($aliases as $alias) {
                    if (isset($headerMap[$alias]) && isset($row[$headerMap[$alias]])) {
                        return trim((string) $row[$headerMap[$alias]]);
                    }
                }
                return '';
            };

            $invNum   = $getVal(['invoicenumber', 'invoiceno', 'invoice', 'invnumber', 'invno', 'number']);
            $invDate  = $getVal(['invoicedate', 'date', 'createdat']);
            $planName = $getVal(['planname', 'plan', 'item', 'itemdetails', 'description']);
            $totalStr = $getVal(['totalamount', 'total', 'amount', 'price']);
            $baseStr  = $getVal(['baseamount', 'taxableamount', 'base', 'subtotal']);
            $gstStr   = $getVal(['gstamount', 'gst', 'tax', 'taxamount']);
            $status   = strtoupper($getVal(['status', 'paymentstatus', 'state'])) ?: 'PAID';
            $notes    = $getVal(['notes', 'note', 'remarks', 'comment']);
            $userEmail= $getVal(['email', 'useremail', 'customeremail']);
            $rowUid      = $getVal(['userid', 'uid', 'customerid']);
            $renewalStr  = $getVal(['renewaldate', 'renewalDate', 'renewal', 'nextrenewal', 'nextRenewal', 'next renewal date', 'renewal date']);

            // Determine user
            $uid = $targetUserId;
            if (!$uid && $rowUid) {
                $uid = (int) $rowUid;
            }
            if (!$uid && $userEmail) {
                $foundUser = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $userEmail]);
                if ($foundUser) $uid = (int) $foundUser['id'];
            }

            if (!$uid) {
                $skipped++;
                $errors[] = "Row " . ($lineIndex + 2) . ": User not found (please provide user or email)";
                continue;
            }

            if (!$invNum) {
                $invNum = 'INV-MANUAL-' . strtoupper(bin2hex(random_bytes(4)));
            }

            if (!$invDate) {
                $invDate = date('Y-m-d');
            } else {
                $parsedDate = strtotime($invDate);
                $invDate = $parsedDate ? date('Y-m-d', $parsedDate) : date('Y-m-d');
            }

            $total = (float) preg_replace('/[^\d.]/', '', $totalStr);
            $base  = $baseStr !== '' ? (float) preg_replace('/[^\d.]/', '', $baseStr) : 0;
            $gst   = $gstStr !== ''  ? (float) preg_replace('/[^\d.]/', '', $gstStr) : 0;

            if ($total <= 0 && $base > 0) {
                $total = round($base * 1.18, 2);
                $gst   = round($total - $base, 2);
            } elseif ($total > 0 && $base <= 0) {
                $base = round($total / 1.18, 2);
                $gst  = round($total - $base, 2);
            }

            // Check duplicate invoice number
            $exists = Database::queryOne('SELECT id FROM `invoices` WHERE invoiceNumber = :num', [':num' => $invNum]);
            if ($exists) {
                $skipped++;
                $errors[] = "Row " . ($lineIndex + 2) . ": Invoice $invNum already exists";
                continue;
            }

            try {
                Database::insert(
                    'INSERT INTO `invoices`
                     (userId, invoiceNumber, invoiceDate, paymentDate, renewalDate, planName, itemDetails,
                      baseAmount, gstAmount, totalAmount, currency, status, source, notes, createdBy)
                     VALUES
                     (:userId, :invoiceNumber, :invoiceDate, :paymentDate, :renewalDate, :planName, :itemDetails,
                      :baseAmount, :gstAmount, :totalAmount, \'INR\', :status, \'MANUAL\', :notes, :createdBy)',
                    [
                        ':userId'        => $uid,
                        ':invoiceNumber' => $invNum,
                        ':invoiceDate'   => $invDate,
                        ':paymentDate'   => ($status === 'PAID') ? $invDate : null,
                        ':renewalDate'   => $renewalStr ? date('Y-m-d', strtotime($renewalStr)) : null,
                        ':planName'      => $planName ?: 'Cloud Storage',
                        ':itemDetails'   => $planName ?: 'Manual Imported Transaction',
                        ':baseAmount'    => $base,
                        ':gstAmount'     => $gst,
                        ':totalAmount'   => $total,
                        ':status'        => $status,
                        ':notes'         => $notes ?: 'Imported via CSV',
                        ':createdBy'     => $adminId,
                    ]
                );
                $imported++;
            } catch (Exception $e) {
                $skipped++;
                $errors[] = "Row " . ($lineIndex + 2) . ": " . $e->getMessage();
            }
        }

        Response::json([
            'success'  => true,
            'imported' => $imported,
            'skipped'  => $skipped,
            'errors'   => $errors,
        ]);
    }

    public function adminUpdate(Request $req): void
    {
        $invoiceId = (int) ($req->params['id'] ?? 0);
        if (!$invoiceId) Response::error('id is required', 400);

        $existing = Database::queryOne('SELECT * FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        if (!$existing) Response::error('Invoice not found', 404);

        $body = $req->body;

        // Handle optional new PDF upload (multipart)
        $pdfPath = $existing['pdfPath'];
        if (!empty($_FILES['pdfFile']) && $_FILES['pdfFile']['error'] === UPLOAD_ERR_OK) {
            $newPath = $this->handlePdfUpload((int) $existing['userId']);
            if ($newPath) {
                // Remove old PDF
                if ($existing['pdfPath'] && file_exists($existing['pdfPath'])) {
                    @unlink($existing['pdfPath']);
                }
                $pdfPath = $newPath;
            }
        }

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
                baseAmount    = :baseAmount,
                gstAmount     = :gstAmount,
                totalAmount   = :totalAmount,
                currency      = :currency,
                status        = :status,
                pdfPath       = :pdfPath,
                notes         = :notes
             WHERE id = :id',
            [
                ':userId'        => isset($body['userId']) && $body['userId'] ? (int) $body['userId'] : (int) $existing['userId'],
                ':invoiceNumber' => $body['invoiceNumber'] ?? $existing['invoiceNumber'],
                ':invoiceDate'   => $body['invoiceDate']   ?? $existing['invoiceDate'],
                ':dueDate'       => ($body['dueDate']      ?? $existing['dueDate'])     ?: null,
                ':paymentDate'   => ($body['paymentDate']  ?? $existing['paymentDate']) ?: null,
                ':expiryDate'    => ($body['expiryDate']   ?? $existing['expiryDate'])  ?: null,
                ':renewalDate'   => ($body['renewalDate']  ?? $existing['renewalDate']) ?: null,
                ':planName'      => ($body['planName']     ?? $existing['planName'])    ?: null,
                ':itemDetails'   => ($body['itemDetails']  ?? $existing['itemDetails']) ?: null,
                ':baseAmount'    => isset($body['baseAmount'])  ? ((float) $body['baseAmount'])  : $existing['baseAmount'],
                ':gstAmount'     => isset($body['gstAmount'])   ? ((float) $body['gstAmount'])   : $existing['gstAmount'],
                ':totalAmount'   => isset($body['totalAmount']) ? ((float) $body['totalAmount']) : $existing['totalAmount'],
                ':currency'      => $body['currency'] ?? $existing['currency'],
                ':status'        => $body['status']   ?? $existing['status'],
                ':pdfPath'       => $pdfPath,
                ':notes'         => ($body['notes']   ?? $existing['notes']) ?: null,
                ':id'            => $invoiceId,
            ]
        );

        $invoice = Database::queryOne('SELECT * FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        Response::json(['success' => true, 'invoice' => $invoice]);
    }

    public function adminDelete(Request $req): void
    {
        $invoiceId = (int) ($req->params['id'] ?? 0);
        if (!$invoiceId) Response::error('id is required', 400);

        $existing = Database::queryOne('SELECT pdfPath FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        if (!$existing) Response::error('Invoice not found', 404);

        // Remove PDF file from disk
        if (!empty($existing['pdfPath']) && file_exists($existing['pdfPath'])) {
            @unlink($existing['pdfPath']);
        }

        Database::execute('DELETE FROM `invoices` WHERE id = :id', [':id' => $invoiceId]);
        Response::json(['success' => true]);
    }

    // ── Private helpers ───────────────────────────────────────────────────────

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
     * Saves the uploaded `pdfFile` to disk and returns its absolute path,
     * or null if no file was uploaded.
     */
    private function handlePdfUpload(int $userId): ?string
    {
        if (empty($_FILES['pdfFile']) || $_FILES['pdfFile']['error'] !== UPLOAD_ERR_OK) {
            return null;
        }

        $file = $_FILES['pdfFile'];

        if ($file['size'] > self::MAX_PDF_BYTES) {
            Response::error('PDF file exceeds 10 MB limit', 400);
        }

        $mime = mime_content_type($file['tmp_name']) ?: '';
        if ($mime !== 'application/pdf') {
            Response::error('Only PDF files are accepted', 400);
        }

        $dir = $this->getUploadDir($userId);
        $dest = $dir . '/' . bin2hex(random_bytes(8)) . '.pdf';
        if (!@move_uploaded_file($file['tmp_name'], $dest)) {
            Response::error('Failed to save uploaded file', 500);
        }
        @chmod($dest, 0644);

        return $dest;
    }
}
