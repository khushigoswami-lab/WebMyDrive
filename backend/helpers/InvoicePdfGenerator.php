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

    /** Absolute text placement (PDF user space: origin bottom-left). */
    private static function textAt(
        float $x,
        float $y,
        string $text,
        string $font = '/F1 9 Tf',
        string $color = '0 0 0 rg'
    ): string {
        return "{$color}\n{$font}\n1 0 0 1 {$x} {$y} Tm (" . self::escapePdf($text) . ") Tj\n";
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

        $totalAmount = (float) ($data['totalAmount'] ?? 0.0);
        $baseAmount  = (float) ($data['baseAmount'] ?? round($totalAmount / 1.18, 2));
        $gstAmount   = (float) ($data['gstAmount'] ?? round($totalAmount - $baseAmount, 2));
        $cgstAmount  = round($gstAmount / 2, 2);
        $sgstAmount  = round($gstAmount - $cgstAmount, 2);

        // Optional clickable payment link (unpaid invoices only)
        $paymentLink = trim((string) ($data['paymentLink'] ?? ''));
        $hasPayLink  = $paymentLink !== '' && preg_match('#^https?://#i', $paymentLink) === 1;

        $stream = '';

        // Top banner
        $stream .= "0.08 0.18 0.36 rg\n36 752 523 54 re f\n";
        $stream .= "BT\n";
        $stream .= self::textAt(50, 782, 'WebMyDrive', '/F2 18 Tf', '1 1 1 rg');
        $stream .= self::textAt(50, 765, 'Enterprise Cloud Storage & Google Workspace Management', '/F1 9 Tf', '0.85 0.9 1 rg');
        $stream .= self::textAt(400, 780, 'TAX INVOICE', '/F2 14 Tf', '1 1 1 rg');
        $stream .= self::textAt(400, 766, 'ORIGINAL FOR RECIPIENT', '/F1 8 Tf', '0.85 0.9 1 rg');
        $stream .= "ET\n";

        // Metadata card background
        $stream .= "0.92 0.94 0.97 rg\n36 672 523 68 re f\n";
        $stream .= "0.8 0.84 0.9 RG 0.5 w\n36 672 523 68 re S\n";

        $stream .= "BT\n";
        $stream .= self::textAt(48, 724, 'INVOICE NUMBER', '/F2 8 Tf', '0.3 0.35 0.45 rg');
        $stream .= self::textAt(48, 710, $invoiceNumber, '/F2 10 Tf', '0.1 0.15 0.25 rg');
        $stream .= self::textAt(48, 696, 'Order Ref: ' . $orderReference, '/F1 8 Tf', '0.4 0.4 0.4 rg');
        $stream .= self::textAt(48, 684, 'Date: ' . $invoiceDate, '/F1 8 Tf', '0.4 0.4 0.4 rg');

        $stream .= self::textAt(200, 724, 'CREATOR & SALES ENTRY', '/F2 8 Tf', '0.3 0.35 0.45 rg');
        $stream .= self::textAt(200, 710, 'Zoho Creator: ' . $creatorRef, '/F2 9 Tf', '0.1 0.45 0.2 rg');
        $stream .= self::textAt(200, 696, 'Sales Entry: ' . $salesEntryRef, '/F2 9 Tf', '0.15 0.35 0.65 rg');
        $stream .= self::textAt(200, 684, 'Status: Synced in Creator', '/F1 7.5 Tf', '0.4 0.5 0.4 rg');

        $stream .= self::textAt(400, 724, 'PAYMENT STATUS', '/F2 8 Tf', '0.3 0.35 0.45 rg');
        if ($hasPayLink) {
            $stream .= self::textAt(400, 708, 'DUE (INR ' . number_format($totalAmount, 2) . ')', '/F2 11 Tf', '0.8 0.45 0.05 rg');
            $stream .= self::textAt(400, 694, 'Pay Now (click here) >>', '/F2 8 Tf', '0.1 0.3 0.8 rg');
        } else {
            $stream .= self::textAt(400, 708, 'PAID (INR ' . number_format($totalAmount, 2) . ')', '/F2 11 Tf', '0.1 0.55 0.25 rg');
            $stream .= self::textAt(400, 694, 'Payment Mode: Online / UPI', '/F1 8 Tf', '0.4 0.4 0.4 rg');
        }
        $stream .= self::textAt(400, 684, 'Billing Cycle: ' . $billingPeriod, '/F1 8 Tf', '0.4 0.4 0.4 rg');
        $stream .= "ET\n";

        // Bill from / bill to
        $stream .= "BT\n";
        $stream .= self::textAt(48, 650, 'ISSUED BY:', '/F2 9 Tf', '0.15 0.25 0.4 rg');
        $stream .= self::textAt(48, 636, 'WebMyDrive / Edgecom', '/F2 10 Tf', '0.1 0.1 0.1 rg');
        $stream .= self::textAt(48, 623, 'Website: https://webmydrive.com', '/F1 8.5 Tf', '0.3 0.3 0.3 rg');
        $stream .= self::textAt(48, 610, 'Support: support@edgecom.co.in', '/F1 8.5 Tf', '0.3 0.3 0.3 rg');
        $stream .= self::textAt(48, 597, 'GSTIN: 27AABCT3518Q1ZY (Maharashtra)', '/F1 8.5 Tf', '0.3 0.3 0.3 rg');

        $displayName = $companyName !== '' ? $companyName : $customerName;
        $stream .= self::textAt(300, 650, 'BILLED TO:', '/F2 9 Tf', '0.15 0.25 0.4 rg');
        $stream .= self::textAt(300, 636, $displayName, '/F2 10 Tf', '0.1 0.1 0.1 rg');
        $y = 623;
        if ($companyName !== '' && $customerName !== $companyName) {
            $stream .= self::textAt(300, $y, 'Attn: ' . $customerName, '/F1 8.5 Tf', '0.3 0.3 0.3 rg');
            $y -= 13;
        }
        $stream .= self::textAt(300, $y, 'Email: ' . $customerEmail, '/F1 8.5 Tf', '0.3 0.3 0.3 rg');
        $y -= 13;
        if ($customerPhone !== '') {
            $stream .= self::textAt(300, $y, 'Phone: ' . $customerPhone, '/F1 8.5 Tf', '0.3 0.3 0.3 rg');
            $y -= 13;
        }
        if ($gstNumber !== '') {
            $stream .= self::textAt(300, $y, 'Customer GSTIN: ' . $gstNumber, '/F2 8.5 Tf', '0.2 0.2 0.2 rg');
        }
        $stream .= "ET\n";

        // Line items header
        $stream .= "0.15 0.25 0.4 rg\n36 548 523 22 re f\n";
        $stream .= "BT\n";
        $stream .= self::textAt(48, 555, '#', '/F2 8.5 Tf', '1 1 1 rg');
        $stream .= self::textAt(70, 555, 'ITEM DESCRIPTION', '/F2 8.5 Tf', '1 1 1 rg');
        $stream .= self::textAt(290, 555, 'HSN/SAC', '/F2 8.5 Tf', '1 1 1 rg');
        $stream .= self::textAt(350, 555, 'QTY', '/F2 8.5 Tf', '1 1 1 rg');
        $stream .= self::textAt(400, 555, 'RATE (INR)', '/F2 8.5 Tf', '1 1 1 rg');
        $stream .= self::textAt(480, 555, 'AMOUNT (INR)', '/F2 8.5 Tf', '1 1 1 rg');
        $stream .= "ET\n";

        // Line item row
        $stream .= "0.97 0.98 1 rg\n36 500 523 48 re f\n";
        $stream .= "0.85 0.88 0.92 RG 0.5 w\n36 500 523 48 re S\n";
        $stream .= "BT\n";
        $stream .= self::textAt(48, 532, '1', '/F1 9 Tf', '0.2 0.2 0.2 rg');
        $stream .= self::textAt(70, 532, 'WebMyDrive ' . $planName . ' Subscription (' . $billingPeriod . ')', '/F2 9.5 Tf', '0.1 0.15 0.25 rg');
        $stream .= self::textAt(70, 518, 'Cloud Workspace Storage & Account Provisioning', '/F1 8 Tf', '0.45 0.45 0.45 rg');
        $stream .= self::textAt(70, 506, 'Sales Entry: ' . $salesEntryRef . ' | Creator: ' . $creatorRef, '/F1 8 Tf', '0.45 0.45 0.45 rg');
        $stream .= self::textAt(290, 532, '998313', '/F1 9 Tf', '0.2 0.2 0.2 rg');
        $stream .= self::textAt(355, 532, '1', '/F1 9 Tf', '0.2 0.2 0.2 rg');
        $stream .= self::textAt(400, 532, number_format($baseAmount, 2), '/F1 9 Tf', '0.2 0.2 0.2 rg');
        $stream .= self::textAt(480, 532, number_format($baseAmount, 2), '/F2 9.5 Tf', '0.1 0.1 0.1 rg');
        $stream .= "ET\n";

        // Totals box
        $stream .= "0.85 0.88 0.92 RG 0.5 w\n300 370 259 115 re S\n";
        $stream .= "BT\n";
        $stream .= self::textAt(315, 465, 'Taxable Base Amount:', '/F1 9 Tf', '0.3 0.3 0.3 rg');
        $stream .= self::textAt(480, 465, 'INR ' . number_format($baseAmount, 2), '/F1 9 Tf', '0.1 0.1 0.1 rg');
        $stream .= self::textAt(315, 447, 'CGST (9%):', '/F1 8.5 Tf', '0.4 0.4 0.4 rg');
        $stream .= self::textAt(480, 447, 'INR ' . number_format($cgstAmount, 2), '/F1 8.5 Tf', '0.2 0.2 0.2 rg');
        $stream .= self::textAt(315, 431, 'SGST (9%):', '/F1 8.5 Tf', '0.4 0.4 0.4 rg');
        $stream .= self::textAt(480, 431, 'INR ' . number_format($sgstAmount, 2), '/F1 8.5 Tf', '0.2 0.2 0.2 rg');
        $stream .= self::textAt(315, 415, 'Total GST (18%):', '/F1 8.5 Tf', '0.4 0.4 0.4 rg');
        $stream .= self::textAt(480, 415, 'INR ' . number_format($gstAmount, 2), '/F1 8.5 Tf', '0.2 0.2 0.2 rg');
        $stream .= "ET\n";

        $stream .= "0.08 0.18 0.36 rg\n300 370 259 32 re f\n";
        $stream .= "BT\n";
        $stream .= self::textAt(315, 382, 'TOTAL AMOUNT:', '/F2 11 Tf', '1 1 1 rg');
        $stream .= self::textAt(460, 382, 'INR ' . number_format($totalAmount, 2), '/F2 12 Tf', '1 1 1 rg');
        $stream .= "ET\n";

        // Audit box
        $stream .= "0.95 0.97 0.95 rg\n36 370 250 115 re f\n";
        $stream .= "0.75 0.85 0.75 RG 0.5 w\n36 370 250 115 re S\n";
        $stream .= "BT\n";
        $orderId = str_pad((string) ($data['orderId'] ?? '0'), 4, '0', STR_PAD_LEFT);
        $stream .= self::textAt(48, 465, 'AUDIT & WORKFLOW CYCLE:', '/F2 8.5 Tf', '0.15 0.45 0.2 rg');
        $stream .= self::textAt(48, 450, '1. Order Paid: WMD-' . $orderId, '/F1 8 Tf', '0.25 0.35 0.25 rg');
        $stream .= self::textAt(48, 436, '2. Synced in Zoho Creator: ' . $creatorRef, '/F1 8 Tf', '0.25 0.35 0.25 rg');
        $stream .= self::textAt(48, 422, '3. Sales Entry Created: ' . $salesEntryRef, '/F1 8 Tf', '0.25 0.35 0.25 rg');
        $stream .= self::textAt(48, 408, '4. Tax Invoice Issued: ' . $invoiceNumber, '/F1 8 Tf', '0.25 0.35 0.25 rg');
        $stream .= self::textAt(48, 385, 'Cycle: Creator -> Sales Entry -> Invoice', '/F2 7.5 Tf', '0.2 0.5 0.2 rg');
        $stream .= "ET\n";

        // Terms
        $stream .= "BT\n";
        $stream .= self::textAt(48, 200, 'TERMS & CONDITIONS:', '/F2 8 Tf', '0.3 0.3 0.3 rg');
        $stream .= self::textAt(48, 186, '1. This is a computer-generated invoice and requires no physical signature.', '/F1 7.5 Tf', '0.45 0.45 0.45 rg');
        $stream .= self::textAt(48, 174, '2. Services are provided in accordance with WebMyDrive terms of service.', '/F1 7.5 Tf', '0.45 0.45 0.45 rg');
        $stream .= self::textAt(48, 162, '3. All prices include applicable GST as per Government of India norms.', '/F1 7.5 Tf', '0.45 0.45 0.45 rg');
        $stream .= self::textAt(48, 150, '4. For billing questions, contact support@edgecom.co.in.', '/F1 7.5 Tf', '0.45 0.45 0.45 rg');
        $stream .= "ET\n";

        if ($hasPayLink) {
            $stream .= "BT\n";
            $stream .= self::textAt(48, 135, 'Pay online: ' . $paymentLink, '/F2 8 Tf', '0.1 0.3 0.8 rg');
            $stream .= "ET\n";
        }

        $stream .= "0.85 0.88 0.92 RG 0.5 w\n36 120 523 0.5 re S\n";
        $stream .= "BT\n";
        $stream .= self::textAt(180, 105, 'Thank you for choosing WebMyDrive! | https://webmydrive.com', '/F1 7.5 Tf', '0.55 0.55 0.55 rg');
        $stream .= "ET\n";

        $streamLen = strlen($stream);

        $objects = [];
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $objects[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
        $annots = $hasPayLink ? ' /Annots [7 0 R 8 0 R]' : '';
        $objects[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >>' . $annots . ' >>';
        $objects[4] = "<< /Length $streamLen >>\nstream\n" . $stream . "\nendstream";
        $objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
        $objects[6] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
        if ($hasPayLink) {
            $uri = self::escapePdf($paymentLink);
            // Clickable "Pay Now" area (status box) and the footer URL line
            $objects[7] = "<< /Type /Annot /Subtype /Link /Rect [398 690 520 702] /Border [0 0 0] /A << /S /URI /URI ($uri) >> >>";
            $objects[8] = "<< /Type /Annot /Subtype /Link /Rect [48 131 559 145] /Border [0 0 0] /A << /S /URI /URI ($uri) >> >>";
        }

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

    public static function generateBase64(array $data): string
    {
        return base64_encode(self::generate($data));
    }
}
