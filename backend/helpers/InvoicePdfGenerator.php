<?php
/**
 * InvoicePdfGenerator
 * Lightweight, zero-dependency PDF 1.4 generator for Tax Invoices.
 * Produces valid A4 PDF documents suitable for browser iframe preview and printing.
 */

declare(strict_types=1);

class InvoicePdfGenerator
{
    private static function escapePdf(string $str): string
    {
        return strtr($str, [
            '\\' => '\\\\',
            '('  => '\\(',
            ')'  => '\\)',
            "\r" => '',
            "\n" => ' ',
        ]);
    }

    /**
     * Generate a Tax Invoice PDF binary string.
     */
    public static function generate(array $data): string
    {
        $invoiceNumber  = (string) ($data['invoiceNumber'] ?? 'INV-000000');
        $invoiceDate    = (string) ($data['invoiceDate'] ?? date('d M Y'));
        $orderReference = (string) ($data['orderReference'] ?? 'WMD-0000');
        $creatorRef     = (string) ($data['creatorReference'] ?? 'ZC-0000');
        $salesEntryRef  = (string) ($data['salesEntryReference'] ?? 'SE-WMD-0000');
        $customerName   = (string) ($data['customerName'] ?? 'Valued Customer');
        $customerEmail  = (string) ($data['customerEmail'] ?? '');
        $customerPhone  = (string) ($data['customerPhone'] ?? '');
        $companyName    = (string) ($data['companyName'] ?? '');
        $gstNumber      = (string) ($data['gstNumber'] ?? '');
        $planName       = (string) ($data['planName'] ?? 'Google Workspace');
        $billingPeriod  = ucfirst((string) ($data['billingPeriod'] ?? 'Yearly'));
        
        $totalAmount    = (float) ($data['totalAmount'] ?? 0.0);
        $baseAmount     = (float) ($data['baseAmount'] ?? round($totalAmount / 1.18, 2));
        $gstAmount      = (float) ($data['gstAmount'] ?? round($totalAmount - $baseAmount, 2));
        $cgstAmount     = round($gstAmount / 2, 2);
        $sgstAmount     = round($gstAmount - $cgstAmount, 2);

        $stream = "";

        // ── Top Header Banner (Dark Slate Blue) ──────────────────────────────────
        $stream .= "0.08 0.18 0.36 rg\n"; // #142e5c
        $stream .= "36 752 523 54 re f\n";

        // Company Title & Subtitle inside banner
        $stream .= "BT\n";
        $stream .= "/F2 18 Tf 1 1 1 rg 50 782 Td (" . self::escapePdf("WebMyDrive") . ") Tj\n";
        $stream .= "/F1 9 Tf 0.85 0.9 1 rg 50 765 Td (" . self::escapePdf("Enterprise Cloud Storage & Google Workspace Management") . ") Tj\n";
        
        // Right side badge in banner
        $stream .= "/F2 14 Tf 1 1 1 rg 400 780 Td (" . self::escapePdf("TAX INVOICE") . ") Tj\n";
        $stream .= "/F1 8 Tf 0.85 0.9 1 rg 400 766 Td (" . self::escapePdf("ORIGINAL FOR RECIPIENT") . ") Tj\n";
        $stream .= "ET\n";

        // ── Invoice Metadata Cards (Bordered Box) ────────────────────────────────
        $stream .= "0.92 0.94 0.97 rg\n";
        $stream .= "36 672 523 68 re f\n";
        $stream .= "0.8 0.84 0.9 RG 0.5 w\n";
        $stream .= "36 672 523 68 re S\n";

        $stream .= "BT\n";
        // Column 1: Invoice & Order
        $stream .= "/F2 8 Tf 0.3 0.35 0.45 rg 48 724 Td (" . self::escapePdf("INVOICE NUMBER") . ") Tj\n";
        $stream .= "/F2 10 Tf 0.1 0.15 0.25 rg 48 710 Td (" . self::escapePdf($invoiceNumber) . ") Tj\n";
        $stream .= "/F1 8 Tf 0.4 0.4 0.4 rg 48 696 Td (" . self::escapePdf("Order Ref: " . $orderReference) . ") Tj\n";
        $stream .= "/F1 8 Tf 0.4 0.4 0.4 rg 48 684 Td (" . self::escapePdf("Date: " . $invoiceDate) . ") Tj\n";

        // Column 2: Zoho Creator Pipeline Ref (Step 1 & 2)
        $stream .= "/F2 8 Tf 0.3 0.35 0.45 rg 200 724 Td (" . self::escapePdf("CREATOR & SALES ENTRY PIPELINE") . ") Tj\n";
        $stream .= "/F2 9 Tf 0.1 0.45 0.2 rg 200 710 Td (" . self::escapePdf("Zoho Creator: " . $creatorRef) . ") Tj\n";
        $stream .= "/F2 9 Tf 0.15 0.35 0.65 rg 200 696 Td (" . self::escapePdf("Sales Entry: " . $salesEntryRef) . ") Tj\n";
        $stream .= "/F1 7.5 Tf 0.4 0.5 0.4 rg 200 684 Td (" . self::escapePdf("Status: Synced & Verified in Creator") . ") Tj\n";

        // Column 3: Payment Status
        $stream .= "/F2 8 Tf 0.3 0.35 0.45 rg 400 724 Td (" . self::escapePdf("PAYMENT STATUS") . ") Tj\n";
        $stream .= "/F2 11 Tf 0.1 0.55 0.25 rg 400 708 Td (" . self::escapePdf("PAID (INR " . number_format($totalAmount, 2) . ")") . ") Tj\n";
        $stream .= "/F1 8 Tf 0.4 0.4 0.4 rg 400 694 Td (" . self::escapePdf("Payment Mode: Online / UPI") . ") Tj\n";
        $stream .= "/F1 8 Tf 0.4 0.4 0.4 rg 400 684 Td (" . self::escapePdf("Billing Cycle: " . $billingPeriod) . ") Tj\n";
        $stream .= "ET\n";

        // ── Bill From & Bill To Sections ─────────────────────────────────────────
        $stream .= "BT\n";
        // Billed By
        $stream .= "/F2 9 Tf 0.15 0.25 0.4 rg 48 650 Td (" . self::escapePdf("ISSUED BY:") . ") Tj\n";
        $stream .= "/F2 10 Tf 0.1 0.1 0.1 rg 48 636 Td (" . self::escapePdf("WebMyDrive / Edgecom") . ") Tj\n";
        $stream .= "/F1 8.5 Tf 0.3 0.3 0.3 rg 48 623 Td (" . self::escapePdf("Website: https://webmydrive.com") . ") Tj\n";
        $stream .= "/F1 8.5 Tf 0.3 0.3 0.3 rg 48 610 Td (" . self::escapePdf("Support: support@webmydrive.com") . ") Tj\n";
        $stream .= "/F1 8.5 Tf 0.3 0.3 0.3 rg 48 597 Td (" . self::escapePdf("GSTIN: 27AABCT3518Q1ZY (Maharashtra)") . ") Tj\n";

        // Billed To
        $stream .= "/F2 9 Tf 0.15 0.25 0.4 rg 300 650 Td (" . self::escapePdf("BILLED TO:") . ") Tj\n";
        $displayName = $companyName ?: $customerName;
        $stream .= "/F2 10 Tf 0.1 0.1 0.1 rg 300 636 Td (" . self::escapePdf($displayName) . ") Tj\n";
        if ($companyName && $customerName !== $companyName) {
            $stream .= "/F1 8.5 Tf 0.3 0.3 0.3 rg 300 623 Td (" . self::escapePdf("Attn: " . $customerName) . ") Tj\n";
        }
        $stream .= "/F1 8.5 Tf 0.3 0.3 0.3 rg 300 610 Td (" . self::escapePdf("Email: " . $customerEmail) . ") Tj\n";
        if ($customerPhone) {
            $stream .= "/F1 8.5 Tf 0.3 0.3 0.3 rg 300 597 Td (" . self::escapePdf("Phone: " . $customerPhone) . ") Tj\n";
        }
        if ($gstNumber) {
            $stream .= "/F2 8.5 Tf 0.2 0.2 0.2 rg 300 584 Td (" . self::escapePdf("Customer GSTIN: " . $gstNumber) . ") Tj\n";
        }
        $stream .= "ET\n";

        // ── Item Table Header ────────────────────────────────────────────────────
        $stream .= "0.15 0.25 0.4 rg\n";
        $stream .= "36 548 523 22 re f\n";

        $stream .= "BT\n";
        $stream .= "/F2 8.5 Tf 1 1 1 rg\n";
        $stream .= "48 555 Td (" . self::escapePdf("#") . ") Tj\n";
        $stream .= "70 555 Td (" . self::escapePdf("ITEM DESCRIPTION") . ") Tj\n";
        $stream .= "290 555 Td (" . self::escapePdf("HSN/SAC") . ") Tj\n";
        $stream .= "350 555 Td (" . self::escapePdf("QTY") . ") Tj\n";
        $stream .= "400 555 Td (" . self::escapePdf("RATE (INR)") . ") Tj\n";
        $stream .= "480 555 Td (" . self::escapePdf("AMOUNT (INR)") . ") Tj\n";
        $stream .= "ET\n";

        // ── Item Row ─────────────────────────────────────────────────────────────
        $stream .= "0.97 0.98 1 rg\n";
        $stream .= "36 500 523 48 re f\n";
        $stream .= "0.85 0.88 0.92 RG 0.5 w\n";
        $stream .= "36 500 523 48 re S\n";

        $stream .= "BT\n";
        $stream .= "/F1 9 Tf 0.2 0.2 0.2 rg\n";
        $stream .= "48 532 Td (1) Tj\n";
        $stream .= "/F2 9.5 Tf 0.1 0.15 0.25 rg\n";
        $stream .= "70 532 Td (" . self::escapePdf("WebMyDrive " . $planName . " Subscription (" . $billingPeriod . ")") . ") Tj\n";
        $stream .= "/F1 8 Tf 0.45 0.45 0.45 rg\n";
        $stream .= "70 518 Td (" . self::escapePdf("Cloud Workspace Storage & Account Provisioning") . ") Tj\n";
        $stream .= "70 506 Td (" . self::escapePdf("Linked Sales Entry: " . $salesEntryRef . " | Zoho Creator: " . $creatorRef) . ") Tj\n";

        $stream .= "/F1 9 Tf 0.2 0.2 0.2 rg\n";
        $stream .= "290 532 Td (998313) Tj\n";
        $stream .= "355 532 Td (1) Tj\n";
        $stream .= "400 532 Td (" . self::escapePdf(number_format($baseAmount, 2)) . ") Tj\n";
        $stream .= "/F2 9.5 Tf 0.1 0.1 0.1 rg\n";
        $stream .= "480 532 Td (" . self::escapePdf(number_format($baseAmount, 2)) . ") Tj\n";
        $stream .= "ET\n";

        // ── Totals & Tax Summary Table ───────────────────────────────────────────
        $stream .= "0.85 0.88 0.92 RG 0.5 w\n";
        $stream .= "300 370 259 115 re S\n";

        $stream .= "BT\n";
        // Taxable Base
        $stream .= "/F1 9 Tf 0.3 0.3 0.3 rg 315 465 Td (" . self::escapePdf("Taxable Base Amount:") . ") Tj\n";
        $stream .= "/F1 9 Tf 0.1 0.1 0.1 rg 480 465 Td (" . self::escapePdf("INR " . number_format($baseAmount, 2)) . ") Tj\n";

        // CGST 9%
        $stream .= "/F1 8.5 Tf 0.4 0.4 0.4 rg 315 447 Td (" . self::escapePdf("CGST (9%):") . ") Tj\n";
        $stream .= "/F1 8.5 Tf 0.2 0.2 0.2 rg 480 447 Td (" . self::escapePdf("INR " . number_format($cgstAmount, 2)) . ") Tj\n";

        // SGST 9%
        $stream .= "/F1 8.5 Tf 0.4 0.4 0.4 rg 315 431 Td (" . self::escapePdf("SGST (9%):") . ") Tj\n";
        $stream .= "/F1 8.5 Tf 0.2 0.2 0.2 rg 480 431 Td (" . self::escapePdf("INR " . number_format($sgstAmount, 2)) . ") Tj\n";

        // Total GST
        $stream .= "/F1 8.5 Tf 0.4 0.4 0.4 rg 315 415 Td (" . self::escapePdf("Total GST (18%):") . ") Tj\n";
        $stream .= "/F1 8.5 Tf 0.2 0.2 0.2 rg 480 415 Td (" . self::escapePdf("INR " . number_format($gstAmount, 2)) . ") Tj\n";
        $stream .= "ET\n";

        // Grand Total Bar
        $stream .= "0.08 0.18 0.36 rg\n";
        $stream .= "300 370 259 32 re f\n";

        $stream .= "BT\n";
        $stream .= "/F2 11 Tf 1 1 1 rg 315 382 Td (" . self::escapePdf("TOTAL AMOUNT:") . ") Tj\n";
        $stream .= "/F2 12 Tf 1 1 1 rg 460 382 Td (" . self::escapePdf("INR " . number_format($totalAmount, 2)) . ") Tj\n";
        $stream .= "ET\n";

        // ── Creator & Sales Entry Note (Audit Info Box) ──────────────────────────
        $stream .= "0.95 0.97 0.95 rg\n";
        $stream .= "36 370 250 115 re f\n";
        $stream .= "0.75 0.85 0.75 RG 0.5 w\n";
        $stream .= "36 370 250 115 re S\n";

        $stream .= "BT\n";
        $stream .= "/F2 8.5 Tf 0.15 0.45 0.2 rg 48 465 Td (" . self::escapePdf("AUDIT & WORKFLOW CYCLE:") . ") Tj\n";
        $stream .= "/F1 8 Tf 0.25 0.35 0.25 rg 48 450 Td (" . self::escapePdf("1. Order Paid: WMD-" . str_pad((string)($data['orderId'] ?? '0'), 4, '0', STR_PAD_LEFT)) . ") Tj\n";
        $stream .= "/F1 8 Tf 0.25 0.35 0.25 rg 48 436 Td (" . self::escapePdf("2. Synced in Zoho Creator: " . $creatorRef) . ") Tj\n";
        $stream .= "/F1 8 Tf 0.25 0.35 0.25 rg 48 422 Td (" . self::escapePdf("3. Sales Entry Created: " . $salesEntryRef) . ") Tj\n";
        $stream .= "/F1 8 Tf 0.25 0.35 0.25 rg 48 408 Td (" . self::escapePdf("4. Tax Invoice Issued: " . $invoiceNumber) . ") Tj\n";
        $stream .= "/F2 7.5 Tf 0.2 0.5 0.2 rg 48 385 Td (" . self::escapePdf("Cycle verified: Creator -> Sales Entry -> Invoice") . ") Tj\n";
        $stream .= "ET\n";

        // ── Terms & Footer ───────────────────────────────────────────────────────
        $stream .= "BT\n";
        $stream .= "/F2 8 Tf 0.3 0.3 0.3 rg 48 200 Td (" . self::escapePdf("TERMS & CONDITIONS:") . ") Tj\n";
        $stream .= "/F1 7.5 Tf 0.45 0.45 0.45 rg 48 186 Td (" . self::escapePdf("1. This is a computer-generated invoice and requires no physical signature.") . ") Tj\n";
        $stream .= "/F1 7.5 Tf 0.45 0.45 0.45 rg 48 174 Td (" . self::escapePdf("2. Services are provided in accordance with WebMyDrive terms of service.") . ") Tj\n";
        $stream .= "/F1 7.5 Tf 0.45 0.45 0.45 rg 48 162 Td (" . self::escapePdf("3. All prices include applicable GST as per Government of India norms.") . ") Tj\n";
        $stream .= "/F1 7.5 Tf 0.45 0.45 0.45 rg 48 150 Td (" . self::escapePdf("4. For billing questions or queries, please contact support@webmydrive.com.") . ") Tj\n";

        // Bottom border line & footer note
        $stream .= "ET\n";
        $stream .= "0.85 0.88 0.92 RG 0.5 w\n";
        $stream .= "36 120 523 0.5 re S\n";
        $stream .= "BT\n";
        $stream .= "/F1 7.5 Tf 0.55 0.55 0.55 rg 180 105 Td (" . self::escapePdf("Thank you for choosing WebMyDrive! | https://webmydrive.com") . ") Tj\n";
        $stream .= "ET\n";

        $streamLen = strlen($stream);

        $objects = [];
        $objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
        $objects[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
        $objects[3] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>";
        $objects[4] = "<< /Length $streamLen >>\nstream\n" . $stream . "\nendstream";
        $objects[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
        $objects[6] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $id => $obj) {
            $offsets[$id] = strlen($pdf);
            $pdf .= "$id 0 obj\n$obj\nendobj\n";
        }
        $xrefOffset = strlen($pdf);
        $pdf .= "xref\n0 " . (count($objects) + 1) . "\n";
        $pdf .= "0000000000 65535 f \n";
        for ($i = 1; $i <= count($objects); $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
        }
        $pdf .= "trailer\n<< /Size " . (count($objects) + 1) . " /Root 1 0 R >>\n";
        $pdf .= "startxref\n$xrefOffset\n%%EOF\n";

        return $pdf;
    }

    /**
     * Generate base64 data for embedding in data:application/pdf;base64,...
     */
    public static function generateBase64(array $data): string
    {
        return base64_encode(self::generate($data));
    }
}
