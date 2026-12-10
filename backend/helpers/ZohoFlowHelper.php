<?php
/**
 * ZohoFlowHelper
 *
 * Shared normalization and helper utilities for the Zoho Creator + Zoho Books flow:
 *  - Consistent Title Case customer naming ("Khushi Goswami", "Amit Saha")
 *  - Valid 15-character GSTIN extraction
 *  - Discount percentage normalization
 */

declare(strict_types=1);

class ZohoFlowHelper
{
    /**
     * Format a customer name into consistent Title Case ("Khushi Goswami", "Amit Saha").
     * Collapses repeated whitespace and falls back to email local-part if name is empty/generic.
     */
    public static function formatCustomerName(string $name, string $fallbackEmail = ''): string
    {
        $clean = preg_replace('/\s+/', ' ', trim($name)) ?? '';
        if ($clean === '' || strcasecmp($clean, 'WebMyDrive User') === 0 || str_contains($clean, '@')) {
            $local = strstr(trim($fallbackEmail), '@', true);
            $clean = $local !== false && $local !== '' ? $local : trim($fallbackEmail);
            $clean = preg_replace('/[._-]+/', ' ', $clean) ?? $clean;
            $clean = preg_replace('/\s+/', ' ', trim($clean)) ?? '';
        }

        if ($clean === '') {
            return 'WebMyDrive Customer';
        }

        $lower = function_exists('mb_strtolower')
            ? mb_strtolower($clean, 'UTF-8')
            : strtolower($clean);

        return function_exists('mb_convert_case')
            ? mb_convert_case($lower, MB_CASE_TITLE, 'UTF-8')
            : ucwords($lower);
    }

    /**
     * Resolve the best non-generic customer name from candidate values and normalize it.
     *
     * @param array<int, string|null> $candidates
     */
    public static function resolveCustomerName(array $candidates, string $fallbackEmail = ''): string
    {
        foreach ($candidates as $candidate) {
            $clean = preg_replace('/\s+/', ' ', trim((string) ($candidate ?? ''))) ?? '';
            if (
                $clean !== ''
                && strcasecmp($clean, 'WebMyDrive User') !== 0
                && strcasecmp($clean, 'Customer') !== 0
                && !str_contains($clean, '@')
            ) {
                return self::formatCustomerName($clean, $fallbackEmail);
            }
        }

        return self::formatCustomerName('', $fallbackEmail);
    }

    /**
     * Collapse whitespace on optional company name (returns '' if blank).
     */
    public static function normalizeCompanyName(string $companyName): string
    {
        return preg_replace('/\s+/', ' ', trim($companyName)) ?? '';
    }

    /**
     * Return uppercase 15-char GSTIN if valid length/format, or '' when absent/invalid.
     */
    public static function extractValidGstin(string $gstin): string
    {
        $clean = strtoupper(preg_replace('/\s+/', '', $gstin) ?? '');
        return strlen($clean) === 15 ? $clean : '';
    }

    /**
     * Extract 10-character PAN from a valid 15-character Indian GSTIN (chars 3..12).
     */
    public static function extractPanFromGstin(string $gstin): string
    {
        $valid = self::extractValidGstin($gstin);
        return $valid !== '' ? substr($valid, 2, 10) : '';
    }

    /**
     * Format a billing address array or string into a clean single-line address for Zoho Creator.
     *
     * @param array<string, mixed>|string $billingAddress
     */
    public static function formatBillingAddress(array|string $billingAddress): string
    {
        if (is_string($billingAddress)) {
            return preg_replace('/\s+/', ' ', trim($billingAddress)) ?? '';
        }

        $parts = [];
        foreach (['address', 'city', 'state', 'zipCode', 'zip', 'country'] as $key) {
            $val = preg_replace('/\s+/', ' ', trim((string) ($billingAddress[$key] ?? ''))) ?? '';
            if ($val !== '' && !in_array($val, $parts, true)) {
                $parts[] = $val;
            }
        }

        return implode(', ', $parts);
    }

    /**
     * Normalize an item/plan name for catalog matching (handles hyphens vs en/em-dashes).
     */
    public static function normalizeItemKey(string $name): string
    {
        $s = str_replace(["\u{2013}", "\u{2014}", '–', '—'], '-', $name);
        $s = preg_replace('/\s+/', ' ', trim($s)) ?? '';
        return strtolower($s);
    }

    /**
     * Normalize discount percentage to 0..100 scale (e.g., 0.20 or 20 -> 20.0).
     * Falls back to computing from discountAmount / planRate if explicit percent is omitted.
     */
    public static function normalizeDiscountPercent(
        mixed $rawPercent = null,
        float $discountAmount = 0.0,
        float $planRate = 0.0
    ): float {
        if ($rawPercent !== null && $rawPercent !== '') {
            $pct = (float) $rawPercent;
            if ($pct > 0 && $pct <= 1.0) {
                return round($pct * 100, 2);
            }
            if ($pct > 1.0) {
                return round($pct, 2);
            }
        }

        if ($discountAmount > 0 && $planRate > 0) {
            return round(($discountAmount / $planRate) * 100, 2);
        }

        return 0.0;
    }

    /**
     * Default yearly renewal/subscription discount rate by plan name.
     * Enterprise Plus has no discount (0%).
     */
    public static function defaultYearlyPlanDiscountPercent(string $planName): float
    {
        $p = strtolower(trim($planName));
        if ($p === '' || str_contains($p, 'enterprise plus')) {
            return 0.0;
        }
        if (str_contains($p, 'enterprise') || str_contains($p, 'premium')) {
            return 40.0;
        }
        if (str_contains($p, 'pro')) {
            return 20.0;
        }
        if (str_contains($p, 'basic')) {
            return 10.0;
        }
        return 0.0;
    }

    /**
     * Resolve actual discountPercent, discountAmount, and pre-discount rate.
     * Never fabricates a discount when planRate <= netBase and no explicit discount was given.
     *
     * @return array{discountPercent: float, discountAmount: float, rate: float}
     */
    public static function resolveInvoiceDiscountFields(
        string $planName,
        float $netBase,
        mixed $rawDiscountPercent = null,
        float $discountAmount = 0.0,
        float $planRate = 0.0,
        string $billingPeriod = 'yearly'
    ): array {
        $rate = $planRate > 0 ? $planRate : $netBase;
        $dp = self::normalizeDiscountPercent($rawDiscountPercent, $discountAmount, $rate);
        $da = $discountAmount;

        if ($dp <= 0 && $da <= 0 && $rate > $netBase + 0.05 && $netBase > 0) {
            $da = round($rate - $netBase, 2);
            $dp = round(($da / $rate) * 100, 2);
        } elseif ($dp > 0 && $da <= 0 && $rate > 0) {
            $da = round($rate * ($dp / 100), 2);
        } elseif ($da > 0 && $dp <= 0 && $rate > 0) {
            $dp = round(($da / $rate) * 100, 2);
        }

        return [
            'discountPercent' => round($dp, 2),
            'discountAmount'  => round($da, 2),
            'rate'            => round($rate, 2),
        ];
    }
}
