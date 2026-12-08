<?php
/**
 * Unit tests for RenewalPricingService::resolveFromPlans()
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/services/RenewalPricingService.php';

$plans = [
    ['id' => 1, 'name' => '500GB Cloud Storage', 'storageGB' => 500, 'priceYearlyINR' => 4500, 'priceQuarterlyINR' => 1300, 'priceMonthlyINR' => 450],
    ['id' => 2, 'name' => '1TB Cloud Storage',   'storageGB' => 1024, 'priceYearlyINR' => 9000, 'priceQuarterlyINR' => 2600, 'priceMonthlyINR' => 900],
    ['id' => 3, 'name' => '2TB Cloud Storage',   'storageGB' => 2048, 'priceYearlyINR' => 15000, 'priceQuarterlyINR' => 4200, 'priceMonthlyINR' => 1500],
];

$gb = 1073741824;

$cases = [
    'within_500gb' => [
        'user' => ['planId' => 1, 'planName' => '500GB Cloud Storage', 'storageGB' => 500, 'storageUsed' => 450 * $gb],
        'expect' => ['planId' => 1, 'storageGB' => 500, 'basePrice' => 4500.0, 'isUpgraded' => false],
    ],
    'above_500gb_upgrades_to_1tb' => [
        'user' => ['planId' => 1, 'planName' => '500GB Cloud Storage', 'storageGB' => 500, 'storageUsed' => 520 * $gb],
        'expect' => ['planId' => 2, 'storageGB' => 1024, 'basePrice' => 9000.0, 'isUpgraded' => true],
    ],
    'shared_drive_pushes_over_500gb' => [
        'user' => ['planId' => 1, 'planName' => '500GB Cloud Storage', 'storageGB' => 500, 'storageUsed' => 400 * $gb, 'sharedDrivesStorage' => 150 * $gb],
        'expect' => ['planId' => 2, 'storageGB' => 1024, 'basePrice' => 9000.0, 'isUpgraded' => true],
    ],
    'no_auto_downgrade_from_1tb' => [
        'user' => ['planId' => 2, 'planName' => '1TB Cloud Storage', 'storageGB' => 1024, 'storageUsed' => 200 * $gb],
        'expect' => ['planId' => 2, 'storageGB' => 1024, 'basePrice' => 9000.0, 'isUpgraded' => false],
    ],
    'exceeds_max_plan_caps_at_2tb' => [
        'user' => ['planId' => 1, 'planName' => '500GB Cloud Storage', 'storageGB' => 500, 'storageUsed' => 3000 * $gb],
        'expect' => ['planId' => 3, 'storageGB' => 2048, 'basePrice' => 15000.0, 'isUpgraded' => true],
    ],
];

$failures = [];
foreach ($cases as $name => $case) {
    $actual = RenewalPricingService::resolveFromPlans($case['user'], $plans, 'yearly');
    foreach ($case['expect'] as $k => $v) {
        if ($actual[$k] !== $v) {
            $failures[] = "{$name}.{$k}: expected " . var_export($v, true) . ", got " . var_export($actual[$k], true);
        }
    }
}

if (!empty($failures)) {
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, "FAILED:\n" . implode("\n", $failures) . "\n");
        exit(1);
    }
    http_response_code(500);
    echo json_encode(['passed' => false, 'failures' => $failures], JSON_PRETTY_PRINT);
    return;
}

$msg = ['passed' => true, 'cases' => count($cases)];
if (PHP_SAPI === 'cli') {
    echo json_encode($msg, JSON_PRETTY_PRINT) . "\n";
} else {
    echo json_encode($msg, JSON_PRETTY_PRINT);
}
