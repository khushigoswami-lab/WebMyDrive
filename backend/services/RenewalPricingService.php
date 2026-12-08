<?php
/**
 * RenewalPricingService
 *
 * Single source of truth for storage-tiered future renewal pricing.
 * Selects the smallest active Plan whose storageGB covers the user's
 * effective storage usage (never auto-downgrading below their current plan).
 */

declare(strict_types=1);

class RenewalPricingService
{
    private const BYTES_PER_GB = 1073741824; // 1024 * 1024 * 1024

    public static function effectiveStorageBytes(array $user): int
    {
        $raw = max(0, (int) ($user['storageUsed'] ?? 0));
        $shared = max(0, (int) ($user['sharedDrivesStorage'] ?? 0));
        return max($raw, $raw + $shared);
    }

    public static function formatStorageLabel(int $bytes): string
    {
        $usedGB = $bytes / self::BYTES_PER_GB;
        if ($usedGB >= 1024) {
            return number_format($usedGB / 1024, 2) . ' TB';
        }
        if ($usedGB >= 1) {
            return number_format($usedGB, 2) . ' GB';
        }
        if ($bytes > 0) {
            return number_format($bytes / (1024 * 1024), 1) . ' MB';
        }
        return '0 GB';
    }

    public static function planPriceForPeriod(array $plan, string $billingPeriod): float
    {
        $period = strtolower(trim($billingPeriod));
        if ($period === 'monthly') {
            return (float) ($plan['priceMonthlyINR'] ?? round((float) ($plan['priceINR'] ?? $plan['price'] ?? 0) / 12, 2));
        }
        if ($period === 'quarterly') {
            return (float) ($plan['priceQuarterlyINR'] ?? round((float) ($plan['priceMonthlyINR'] ?? 0) * 3 * 0.9, 2));
        }
        return (float) (($plan['priceYearlyINR'] ?? 0) ?: ($plan['priceINR'] ?? 0) ?: ($plan['price'] ?? 0));
    }

    /**
     * Resolve the renewal plan & pricing for a user against a list of active plans.
     * Pure helper (safe for unit tests without DB).
     *
     * @param array<string,mixed> $user
     * @param array<int,array<string,mixed>> $plans
     * @return array<string,mixed>
     */
    public static function resolveFromPlans(array $user, array $plans, string $billingPeriod = 'yearly'): array
    {
        $period = strtolower(trim($billingPeriod ?: 'yearly'));
        $effectiveBytes = self::effectiveStorageBytes($user);
        $usedGB = $effectiveBytes / self::BYTES_PER_GB;

        $currentPlanId = (int) ($user['planId'] ?? $user['currentPlanId'] ?? 0);
        $currentPlanName = (string) ($user['planName'] ?? '');
        $currentPlanGb = (int) ($user['storageGB'] ?? 0);

        $activePlans = array_values(array_filter($plans, static function ($p): bool {
            return (int) ($p['storageGB'] ?? 0) > 0;
        }));
        usort($activePlans, static function ($a, $b): int {
            return (int) $a['storageGB'] <=> (int) $b['storageGB'];
        });

        $matched = null;
        foreach ($activePlans as $p) {
            $matched = $p;
            if ($usedGB <= (float) $p['storageGB']) {
                break;
            }
        }

        // Guard: never auto-downgrade below the user's existing plan capacity.
        $currentPlanRow = null;
        if ($currentPlanId > 0) {
            foreach ($activePlans as $p) {
                if ((int) ($p['id'] ?? 0) === $currentPlanId) {
                    $currentPlanRow = $p;
                    break;
                }
            }
        }
        if ($currentPlanRow && $matched && (int) $currentPlanRow['storageGB'] > (int) $matched['storageGB']) {
            $matched = $currentPlanRow;
        } elseif ($matched && $currentPlanGb > (int) $matched['storageGB']) {
            $matched = [
                'id'              => $currentPlanId,
                'name'            => $currentPlanName ?: '500GB Cloud Storage',
                'storageGB'       => $currentPlanGb,
                'priceYearlyINR'  => $user['priceYearlyINR'] ?? null,
                'priceQuarterlyINR' => $user['priceQuarterlyINR'] ?? null,
                'priceMonthlyINR' => $user['priceMonthlyINR'] ?? null,
                'priceINR'        => $user['priceINR'] ?? null,
                'price'           => $user['price'] ?? null,
            ];
        }

        if (!$matched) {
            $fallbackGb = $currentPlanGb > 0 ? $currentPlanGb : 500;
            $matched = [
                'id'              => $currentPlanId > 0 ? $currentPlanId : 1,
                'name'            => $currentPlanName ?: '500GB Cloud Storage',
                'storageGB'       => $fallbackGb,
                'priceYearlyINR'  => $user['priceYearlyINR'] ?? null,
                'priceQuarterlyINR' => $user['priceQuarterlyINR'] ?? null,
                'priceMonthlyINR' => $user['priceMonthlyINR'] ?? null,
                'priceINR'        => $user['priceINR'] ?? null,
                'price'           => $user['price'] ?? null,
            ];
        }

        $resolvedId = (int) ($matched['id'] ?? $currentPlanId);
        $resolvedName = (string) ($matched['name'] ?? ($currentPlanName ?: '500GB Cloud Storage'));
        $resolvedGb = max(1, (int) ($matched['storageGB'] ?? 500));
        $basePrice = self::planPriceForPeriod($matched, $period);

        $isUpgraded = $currentPlanGb > 0
            ? ($resolvedGb > $currentPlanGb)
            : ($currentPlanId > 0 && $resolvedId > 0 && $resolvedId !== $currentPlanId);

        $capLabel = $resolvedGb >= 1024 ? ($resolvedGb / 1024) . ' TB' : $resolvedGb . ' GB';

        return [
            'planId'            => $resolvedId,
            'planName'          => $resolvedName,
            'storageGB'         => $resolvedGb,
            'capacityLabel'     => $capLabel,
            'storageLimitBytes' => $resolvedGb * self::BYTES_PER_GB,
            'basePrice'         => round($basePrice, 2),
            'billingPeriod'     => $period,
            'storageUsed'       => $effectiveBytes,
            'usedGB'            => round($usedGB, 2),
            'storageLabel'      => self::formatStorageLabel($effectiveBytes),
            'isUpgraded'        => $isUpgraded,
            'previousPlanId'    => $currentPlanId > 0 ? $currentPlanId : null,
            'previousPlanName'  => $currentPlanName !== '' ? $currentPlanName : null,
            'previousStorageGB' => $currentPlanGb > 0 ? $currentPlanGb : null,
        ];
    }

    /**
     * Resolve renewal plan & pricing for a user using active plans from the DB.
     *
     * @param array<string,mixed> $user
     * @return array<string,mixed>
     */
    public static function resolveForUser(array $user, string $billingPeriod = 'yearly'): array
    {
        $plans = Database::query(
            'SELECT id, name, storageGB, priceYearlyINR, priceMonthlyINR, priceINR, price
               FROM `Plan`
              WHERE isActive = 1 AND storageGB > 0
              ORDER BY storageGB ASC'
        );
        return self::resolveFromPlans($user, $plans, $billingPeriod);
    }
}
