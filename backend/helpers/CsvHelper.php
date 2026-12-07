<?php
/**
 * CsvHelper — Shared CSV parsing, date/amount normalization, column mapping,
 * and active-user lookup helpers for admin CSV import endpoints.
 */

declare(strict_types=1);

class CsvHelper
{
    /**
     * Read CSV data from multipart upload (`$_FILES['csvFile']`) or request body (`csvData`),
     * strip UTF-8/UTF-16 BOM, normalize encoding & line endings, auto-detect delimiter,
     * parse the first non-empty header row, and decode optional `columnMap` JSON.
     *
     * @return array{
     *   stream: resource,
     *   delimiter: string,
     *   header: string[],
     *   headerMap: array<string, int>,
     *   columnMap: array<string, ?int>,
     *   rowNumber: int
     * }
     */
    public static function openStreamFromRequest(Request $req): array
    {
        $csvContent = '';
        if (!empty($_FILES['csvFile']) && ($_FILES['csvFile']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            $csvContent = (string) file_get_contents($_FILES['csvFile']['tmp_name']);
        } elseif (!empty($_POST['csvData'])) {
            $csvContent = (string) $_POST['csvData'];
        } elseif (!empty($req->body['csvData'])) {
            $csvContent = (string) $req->body['csvData'];
        }

        // Strip UTF-8 / UTF-16 BOM if present and normalize encoding (Excel Windows-1252 / ISO-8859-1 -> UTF-8)
        if (str_starts_with($csvContent, "\xEF\xBB\xBF")) {
            $csvContent = substr($csvContent, 3);
        } elseif (str_starts_with($csvContent, "\xFF\xFE") || str_starts_with($csvContent, "\xFE\xFF")) {
            if (function_exists('mb_convert_encoding')) {
                $csvContent = (string) mb_convert_encoding($csvContent, 'UTF-8', 'UTF-16');
            }
            if (str_starts_with($csvContent, "\xEF\xBB\xBF")) {
                $csvContent = substr($csvContent, 3);
            }
        }
        if (function_exists('mb_check_encoding') && !mb_check_encoding($csvContent, 'UTF-8')) {
            $csvContent = (string) mb_convert_encoding($csvContent, 'UTF-8', 'Windows-1252,ISO-8859-1,UTF-8');
        }

        if (trim($csvContent) === '') {
            Response::error('No CSV file or data provided', 400);
        }

        // Normalize CRLF / standalone CR line endings so fgetcsv handles Excel & Mac CSVs cleanly
        $csvContent = str_replace(["\r\n", "\r"], "\n", $csvContent);

        // Auto-detect CSV delimiter (comma, semicolon, or tab) from the first header-like line
        $delimiter = ',';
        foreach (explode("\n", $csvContent) as $probeLine) {
            if (trim($probeLine) !== '' && preg_match('/[a-zA-Z0-9]/', $probeLine)) {
                $commaCount = substr_count($probeLine, ',');
                $semiCount  = substr_count($probeLine, ';');
                $tabCount   = substr_count($probeLine, "\t");
                if ($semiCount > $commaCount && $semiCount >= $tabCount) {
                    $delimiter = ';';
                } elseif ($tabCount > $commaCount && $tabCount > $semiCount) {
                    $delimiter = "\t";
                }
                break;
            }
        }

        $stream = fopen('php://temp', 'r+');
        if ($stream === false) {
            Response::error('Failed to process CSV data', 500);
        }
        fwrite($stream, $csvContent);
        rewind($stream);

        // Parse header (skipping any leading blank / all-empty rows)
        $header = null;
        $rowNumber = 0;
        while (($parsed = fgetcsv($stream, 0, $delimiter)) !== false) {
            $rowNumber++;
            if (self::isEmptyRow($parsed)) {
                continue;
            }
            $header = $parsed;
            break;
        }

        if ($header === null) {
            fclose($stream);
            Response::error('CSV file is empty or missing data rows', 400);
        }

        $headerMap = [];
        foreach ($header as $idx => $col) {
            $key = self::normalizeHeaderKey((string) $col);
            if ($key !== '' && !isset($headerMap[$key])) {
                $headerMap[$key] = $idx;
            }
        }
        if (empty($headerMap)) {
            fclose($stream);
            Response::error('CSV header row is missing valid column names', 400);
        }

        $rawColumnMap = $_POST['columnMap'] ?? ($req->body['columnMap'] ?? null);
        if (is_string($rawColumnMap) && trim($rawColumnMap) !== '') {
            $decodedColumnMap = json_decode($rawColumnMap, true);
            if (is_array($decodedColumnMap)) {
                $rawColumnMap = $decodedColumnMap;
            }
        }
        $columnMap = [];
        if (is_array($rawColumnMap)) {
            foreach ($rawColumnMap as $fieldKey => $colIndex) {
                if (!is_string($fieldKey) || $fieldKey === '') {
                    continue;
                }
                if ($colIndex === null) {
                    $columnMap[$fieldKey] = null;
                } elseif (is_int($colIndex)) {
                    $columnMap[$fieldKey] = $colIndex;
                } elseif (is_string($colIndex) && preg_match('/^-?\d+$/', trim($colIndex))) {
                    $columnMap[$fieldKey] = (int) trim($colIndex);
                }
            }
        }

        return [
            'stream'    => $stream,
            'delimiter' => $delimiter,
            'header'    => $header,
            'headerMap' => $headerMap,
            'columnMap' => $columnMap,
            'rowNumber' => $rowNumber,
        ];
    }

    /**
     * Return true when an fgetcsv row contains only empty/whitespace cells.
     *
     * @param array<int, string|null> $row
     */
    public static function isEmptyRow(array $row): bool
    {
        if ($row === [null]) {
            return true;
        }
        foreach ($row as $cell) {
            if (trim((string) $cell) !== '') {
                return false;
            }
        }
        return true;
    }

    /**
     * Normalize a CSV header or alias into lowercase alphanumeric characters.
     */
    public static function normalizeHeaderKey(string $header): string
    {
        return strtolower(trim((string) preg_replace('/[^a-zA-Z0-9]/', '', $header)));
    }

    /**
     * Parse a CSV date string into YYYY-MM-DD, preferring Indian DD/MM/YYYY
     * and explicit DateTimeImmutable formats before falling back to strtotime().
     */
    public static function parseDate(?string $raw, ?string $fallback = null): ?string
    {
        $value = trim((string) $raw);
        if (
            $value === ''
            || $value === '-'
            || strcasecmp($value, 'null') === 0
            || strcasecmp($value, 'n/a') === 0
        ) {
            return $fallback;
        }

        $normalized = (string) preg_replace('/\s+/', ' ', $value);

        // Handle slash-separated dates explicitly so Indian DD/MM/YYYY & D/M/YYYY (and 2-digit year d/m/y)
        // never flip to US MM/DD/YYYY unless the second segment is > 12.
        if (preg_match('/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s+.*)?$/', $normalized, $m)) {
            $seg1 = (int) $m[1];
            $seg2 = (int) $m[2];
            $yearToken = $m[3];
            $isTwoDigit = strlen($yearToken) === 2;
            $datePart = "{$seg1}/{$seg2}/{$yearToken}";

            if ($isTwoDigit) {
                $format = ($seg2 > 12 && $seg1 >= 1 && $seg1 <= 12) ? '!n/j/y' : '!j/n/y';
            } else {
                $format = ($seg2 > 12 && $seg1 >= 1 && $seg1 <= 12) ? '!n/j/Y' : '!j/n/Y';
            }
            $dt = DateTimeImmutable::createFromFormat($format, $datePart);
            $errs = DateTimeImmutable::getLastErrors();
            if (
                $dt !== false
                && ($errs === false || ($errs['warning_count'] === 0 && $errs['error_count'] === 0))
            ) {
                $year = (int) $dt->format('Y');
                if ($year >= 1900 && $year <= 2100) {
                    return $dt->format('Y-m-d');
                }
            }

            return $fallback;
        }

        $formats = [
            '!Y-m-d',
            '!Y-n-j',
            '!Y/m/d',
            '!Y/n/j',
            '!d-m-Y',
            '!j-n-Y',
            '!d.m.Y',
            '!j.n.Y',
            '!d-M-Y',
            '!j-M-Y',
            '!d M Y',
            '!j M Y',
            '!d-F-Y',
            '!j-F-Y',
            '!d F Y',
            '!j F Y',
            '!d-M-y',
            '!j-M-y',
            '!d M y',
            '!j M y',
            '!d-m-y',
            '!j-n-y',
            '!d.m.y',
            '!j.n.y',
            '!Y-m-d H:i:s',
            '!Y-m-d H:i',
        ];

        foreach ($formats as $fmt) {
            $dt = DateTimeImmutable::createFromFormat($fmt, $normalized);
            $errs = DateTimeImmutable::getLastErrors();
            if (
                $dt !== false
                && ($errs === false || ($errs['warning_count'] === 0 && $errs['error_count'] === 0))
            ) {
                $year = (int) $dt->format('Y');
                if ($year >= 1900 && $year <= 2100) {
                    return $dt->format('Y-m-d');
                }
            }
        }

        $ts = strtotime($normalized);
        if ($ts !== false) {
            $year = (int) date('Y', $ts);
            if ($year >= 1900 && $year <= 2100) {
                return date('Y-m-d', $ts);
            }
        }

        return $fallback;
    }

    /**
     * Parse a currency/amount string (e.g. "INR 1,200.50", "Rs. 500") into a float.
     */
    public static function parseAmount(string $raw): float
    {
        if ($raw === '') {
            return 0.0;
        }
        if (preg_match('/\d+(?:,\d+)*(?:\.\d+)?/', $raw, $m)) {
            return (float) str_replace(',', '', $m[0]);
        }
        return 0.0;
    }

    /**
     * Resolve a cell value from a CSV row honoring explicit `columnMap` overrides first,
     * then falling back to normalized header alias matching.
     *
     * @param array<int, string|null> $row
     * @param array<string, int>      $headerMap
     * @param array<string, ?int>     $columnMap
     * @param string[]                $aliases
     */
    public static function getRowValue(
        array $row,
        array $headerMap,
        array $columnMap,
        array $aliases,
        ?string $fieldKey = null
    ): string {
        if ($fieldKey !== null && array_key_exists($fieldKey, $columnMap)) {
            $idx = $columnMap[$fieldKey];
            if ($idx === null || $idx < 0) {
                return '';
            }
            if (is_int($idx) && $idx >= 0) {
                return trim((string) ($row[$idx] ?? ''));
            }
        }
        foreach ($aliases as $alias) {
            $key = self::normalizeHeaderKey($alias);
            if ($key !== '' && isset($headerMap[$key]) && isset($row[$headerMap[$key]])) {
                return trim((string) $row[$headerMap[$key]]);
            }
        }
        return '';
    }

    /**
     * Check whether a field has a mapped CSV column via `columnMap` or header aliases.
     *
     * @param array<string, int>  $headerMap
     * @param array<string, ?int> $columnMap
     * @param string[]            $aliases
     */
    public static function hasMappedColumn(
        array $headerMap,
        array $columnMap,
        array $aliases,
        ?string $fieldKey = null
    ): bool {
        if ($fieldKey !== null && array_key_exists($fieldKey, $columnMap)) {
            $idx = $columnMap[$fieldKey];
            return is_int($idx) && $idx >= 0;
        }
        foreach ($aliases as $alias) {
            $key = self::normalizeHeaderKey($alias);
            if ($key !== '' && isset($headerMap[$key])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Resolve an active user ID from an email/username string using strict priority:
     * 1. User.email
     * 2. User.displayEmail
     * 3. UserAlias.aliasEmail joined to active User
     * 4. User.recoveryEmail
     * 5. User.email prefix match (when no '@' in candidate)
     *
     * Never matches soft-deleted rows when `$hasDeletedAtCol` is true.
     *
     * @param array<string, int> $emailCache
     */
    public static function resolveActiveUserId(
        string $emailOrIdentifier,
        array &$emailCache = [],
        bool $hasDeletedAtCol = true
    ): int {
        $activeUserCond     = $hasDeletedAtCol ? ' AND deletedAt IS NULL' : '';
        $activeUserJoinCond = $hasDeletedAtCol ? ' AND u.deletedAt IS NULL' : '';

        $emailCandidates = array_filter(array_map('trim', preg_split('/[,;\s]+/', $emailOrIdentifier) ?: []));
        foreach ($emailCandidates as $candidateEmail) {
            $emailKey = strtolower($candidateEmail);
            if (!array_key_exists($emailKey, $emailCache)) {
                // Step 1: exact primary email match (active user)
                $foundUser = Database::queryOne(
                    "SELECT id FROM `User` WHERE LOWER(TRIM(email)) = LOWER(:e){$activeUserCond} LIMIT 1",
                    [':e' => $candidateEmail]
                );

                // Step 2: exact displayEmail match (active user)
                if (!$foundUser) {
                    $foundUser = Database::queryOne(
                        "SELECT id FROM `User` WHERE LOWER(TRIM(displayEmail)) = LOWER(:e){$activeUserCond} LIMIT 1",
                        [':e' => $candidateEmail]
                    );
                }

                // Step 3: UserAlias joined to active User
                if (!$foundUser) {
                    $foundUser = Database::queryOne(
                        "SELECT u.id
                         FROM `UserAlias` a
                         JOIN `User` u ON u.id = a.userId
                         WHERE LOWER(TRIM(a.aliasEmail)) = LOWER(:a){$activeUserJoinCond}
                         LIMIT 1",
                        [':a' => $candidateEmail]
                    );
                }

                // Step 4 (only if steps 1-3 missed): exact recoveryEmail match (active user)
                if (!$foundUser) {
                    $foundUser = Database::queryOne(
                        "SELECT id FROM `User` WHERE LOWER(TRIM(recoveryEmail)) = LOWER(:e){$activeUserCond} LIMIT 1",
                        [':e' => $candidateEmail]
                    );
                }

                // Step 5 (only if no '@'): email prefix match (active user)
                if (!$foundUser && !str_contains($candidateEmail, '@')) {
                    $foundUser = Database::queryOne(
                        "SELECT id FROM `User` WHERE LOWER(email) LIKE LOWER(:prefix){$activeUserCond} LIMIT 1",
                        [':prefix' => $candidateEmail . '@%']
                    );
                }

                $emailCache[$emailKey] = $foundUser ? (int) $foundUser['id'] : 0;
            }
            if ($emailCache[$emailKey] > 0) {
                return $emailCache[$emailKey];
            }
        }

        return 0;
    }

    /**
     * Synchronize `Workspace.renewalDate` for a user from their latest eligible invoice
     * (`MAX(renewalDate)` excluding CANCELLED/VOID/REFUNDED/FAILED) and an optional
     * `$candidateRenewalDate`. Never wipes an existing Workspace.renewalDate to NULL,
     * and avoids downgrading a newer date unless rolling back `$previousRenewalDate`.
     */
    public static function syncWorkspaceRenewalFromInvoices(
        int $userId,
        ?string $previousRenewalDate = null,
        ?string $candidateRenewalDate = null
    ): ?string {
        if ($userId <= 0) {
            return null;
        }

        $maxInvRow = Database::queryOne(
            "SELECT MAX(renewalDate) AS maxRenewal
             FROM `invoices`
             WHERE userId = :uid
               AND renewalDate IS NOT NULL
               AND UPPER(COALESCE(status, '')) NOT IN ('CANCELLED', 'VOID', 'REFUNDED', 'FAILED', 'PENDING')",
            [':uid' => $userId]
        );

        $maxInvRenewal = null;
        if (!empty($maxInvRow['maxRenewal'])) {
            $maxInvRenewal = self::parseDate(substr((string) $maxInvRow['maxRenewal'], 0, 10), null);
        }

        $candidateDate = ($candidateRenewalDate !== null && trim($candidateRenewalDate) !== '')
            ? self::parseDate($candidateRenewalDate, null)
            : null;

        $bestDate = $maxInvRenewal;
        if ($candidateDate !== null && ($bestDate === null || $candidateDate > $bestDate)) {
            $bestDate = $candidateDate;
        }

        $latestInv = Database::queryOne(
            "SELECT id, baseAmount, gstAmount, totalAmount, discountPercent, renewalDate, invoiceDate
             FROM `invoices`
             WHERE userId = :uid
               AND UPPER(COALESCE(status, '')) NOT IN ('CANCELLED', 'VOID', 'REFUNDED', 'FAILED', 'PENDING')
               AND COALESCE(totalAmount, 0) > 0
             ORDER BY COALESCE(renewalDate, invoiceDate) DESC, invoiceDate DESC, id DESC
             LIMIT 1",
            [':uid' => $userId]
        );
        $latestBase = 0.0;
        $latestDiscount = null;
        if ($latestInv) {
            $invTotal = (float) ($latestInv['totalAmount'] ?? 0);
            $latestBase = (float) ($latestInv['baseAmount'] ?? 0);
            if ($latestBase <= 0 && $invTotal > 0) {
                $latestBase = round($invTotal / 1.18, 2);
            } else {
                $latestBase = round($latestBase, 2);
            }
            if (isset($latestInv['discountPercent']) && (float) $latestInv['discountPercent'] > 0) {
                $latestDiscount = round((float) $latestInv['discountPercent'], 2);
            }
        }

        if ($bestDate === null && $latestBase <= 0) {
            return null;
        }

        $ws = Database::queryOne(
            'SELECT w.id, w.renewalDate, w.baseAmountPaid, w.discount_percent, w.planId, w.billingPeriod,
                    p.priceINR, p.priceYearlyINR, p.priceMonthlyINR
             FROM `Workspace` w
             LEFT JOIN "Plan" p ON p.id = w.planId
             WHERE w.userId = :uid
             ORDER BY w.id DESC
             LIMIT 1',
            [':uid' => $userId]
        );

        $prevRaw  = $previousRenewalDate !== null ? trim($previousRenewalDate) : '';
        $prevDate = $prevRaw !== '' ? substr($prevRaw, 0, 10) : null;

        if ($ws) {
            $setClauses = [];
            $params = [':id' => (int) $ws['id'], ':now' => date('Y-m-d H:i:s')];

            if ($bestDate !== null) {
                $wsRaw  = trim((string) ($ws['renewalDate'] ?? ''));
                $wsDate = $wsRaw !== '' ? substr($wsRaw, 0, 10) : null;

                $shouldUpdateRenewal = $wsDate === null
                    || $wsDate === ''
                    || $bestDate > $wsDate
                    || ($prevDate !== null && $prevDate !== '' && $wsDate === $prevDate && $bestDate !== $wsDate);

                if ($shouldUpdateRenewal) {
                    $setClauses[] = 'renewalDate = :rd';
                    $params[':rd'] = $bestDate . ' 00:00:00';
                }
            }

            if ($latestBase > 0) {
                $currentPaid = $ws['baseAmountPaid'] !== null ? round((float) $ws['baseAmountPaid'], 2) : null;
                if ($currentPaid === null || abs($currentPaid - $latestBase) > 0.01) {
                    $setClauses[] = 'baseAmountPaid = :basePaid';
                    $params[':basePaid'] = $latestBase;
                }
            }

            if ($latestDiscount !== null && $latestDiscount > 0) {
                $currentDisc = $ws['discount_percent'] !== null ? round((float) $ws['discount_percent'], 2) : 0.0;
                if (abs($currentDisc - $latestDiscount) > 0.01) {
                    $setClauses[] = 'discount_percent = :discPct';
                    $params[':discPct'] = $latestDiscount;
                }
            }

            if (!empty($setClauses)) {
                $setClauses[] = 'updatedAt = :now';
                Database::execute(
                    'UPDATE `Workspace` SET ' . implode(', ', $setClauses) . ' WHERE id = :id',
                    $params
                );
            }
        } elseif ($bestDate !== null) {
            $now = date('Y-m-d H:i:s');
            Database::insert(
                'INSERT INTO `Workspace` (userId, status, renewalDate, baseAmountPaid, createdAt, updatedAt)
                 VALUES (:uid, \'ACTIVE\', :rd, :basePaid, :now1, :now2)',
                [
                    ':uid'      => $userId,
                    ':rd'       => $bestDate . ' 00:00:00',
                    ':basePaid' => $latestBase > 0 ? $latestBase : null,
                    ':now1'     => $now,
                    ':now2'     => $now,
                ]
            );
        }

        return $bestDate;
    }
}
