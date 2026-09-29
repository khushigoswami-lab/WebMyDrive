<?php
/**
 * ReferralService — Per-plan referral commissions + 2-level upline credit.
 *
 * Rules:
 *  - Level-1: Direct referrer gets plan-slab credit on referred user's FIRST purchase.
 *  - Level-2: Upline of the direct referrer gets level2CreditRate (default 1%) of the same order.
 *  - No renewals. Self-referral and loop guards preserved.
 *  - Credits stored in WalletTransaction with expiry; User.walletBalance updated live.
 */

declare(strict_types=1);

class ReferralService
{
    /**
     * Process a new PAID order — credit the direct referrer (L1) and optional upline (L2).
     */
    public static function processNewOrder(int $orderId, int $purchasingUserId, ?string $promoCode): void
    {
        Logger::info("[ReferralService] processNewOrder — orderId=$orderId, userId=$purchasingUserId, code=$promoCode");

        $order = Database::queryOne(
            'SELECT * FROM `Order` WHERE id = :id',
            [':id' => $orderId]
        );

        if (!$order || $order['status'] !== 'PAID') {
            Logger::warn("[ReferralService] Order $orderId not found or not PAID — aborting");
            return;
        }

        if ((int) $order['userId'] !== $purchasingUserId) {
            Logger::error("[ReferralService] Order $orderId userId mismatch — aborting");
            return;
        }

        // Idempotency: abort if Level-1 already processed for this order
        $existingLog = Database::queryOne(
            "SELECT id FROM `ReferralLog` WHERE orderId = :orderId AND type = 'INITIAL'",
            [':orderId' => $orderId]
        );
        if ($existingLog) {
            Logger::warn("[ReferralService] Referral already processed for order $orderId");
            return;
        }

        $userReferralConfig = ConfigService::getUserReferralConfig();
        if (empty($userReferralConfig['allowNewReferrals'])) {
            Logger::warn('[ReferralService] Referral program is disabled');
            return;
        }

        // Only credit on FIRST purchase — if this user was already a referee, skip
        $priorReferralAsReferee = Database::queryOne(
            'SELECT id FROM `ReferralLog` WHERE refereeId = :uid ORDER BY createdAt ASC LIMIT 1',
            [':uid' => $purchasingUserId]
        );

        if ($priorReferralAsReferee) {
            Logger::info("[ReferralService] User $purchasingUserId is a renewal — no referrer commission (first-purchase-only policy)");
            return;
        }

        // ── INITIAL PURCHASE ──────────────────────────────────────────────────
        if (!$promoCode) {
            Logger::info("[ReferralService] No promo code on initial purchase — no commission");
            return;
        }

        // Resolve referrer (Level-1 / direct)
        $referrer  = null;
        $validLink = ReferralLinkService::validateCode($promoCode);

        if ($validLink && $validLink['role'] === 'USER') {
            $referrer = Database::queryOne(
                'SELECT * FROM `User` WHERE id = :id',
                [':id' => $validLink['referrerId']]
            );
        } else {
            $referrer = Database::queryOne(
                'SELECT * FROM `User` WHERE referralCode = :code',
                [':code' => $promoCode]
            );
        }

        if (!$referrer) {
            Logger::warn("[ReferralService] Promo code \"$promoCode\" not found — no commission");
            return;
        }

        // Self-referral guard
        if ((int) $referrer['id'] === $purchasingUserId) {
            Logger::warn("[ReferralService] Self-referral blocked for user $purchasingUserId");
            AuditService::log('SELF_REFERRAL_BLOCKED', $purchasingUserId, null, ['promoCode' => $promoCode]);
            return;
        }

        // Loop guard: buyer has already referred the referrer
        $reverseReferral = Database::queryOne(
            'SELECT id FROM `ReferralLog` WHERE referrerId = :buyer AND refereeId = :referrer',
            [':buyer' => $purchasingUserId, ':referrer' => $referrer['id']]
        );
        if ($reverseReferral) {
            Logger::warn("[ReferralService] Referral loop blocked between {$referrer['id']} and $purchasingUserId");
            return;
        }

        // Determine plan name and per-plan credit rate
        $plan     = null;
        $planName = '';
        if ($order['planId']) {
            $plan     = Database::queryOne('SELECT * FROM `Plan` WHERE id = :id', [':id' => $order['planId']]);
            $planName = $plan['name'] ?? '';
        }

        $slab       = ConfigService::getPlanReferralSlab($planName);
        $creditRate = $slab['referrerCredit'];

        $baseAmount = (float) $order['amount'];
        $commission = round($baseAmount * $creditRate, 2);
        Logger::info("[ReferralService] Plan '{$planName}' rate={$creditRate} — crediting referrer {$referrer['id']} ₹$commission");

        $expiryMonths = (int) ($userReferralConfig['creditExpiryMonths'] ?? 24);
        $expiresAt    = date('Y-m-d H:i:s', strtotime("+{$expiryMonths} months"));
        $now          = date('Y-m-d H:i:s');

        // Resolve Level-2 upline (who referred the direct referrer) before opening txn
        $uplineId = null;
        $level2Enabled = (bool) ($userReferralConfig['level2Enabled'] ?? true);
        $level2Rate = (float) ($userReferralConfig['level2CreditRate'] ?? 0.01);
        $level2Commission = 0.0;

        if ($level2Enabled && $level2Rate > 0) {
            $uplineId = self::resolveUplineReferrerId((int) $referrer['id']);
            if ($uplineId
                && $uplineId !== (int) $referrer['id']
                && $uplineId !== $purchasingUserId
            ) {
                $level2Commission = round($baseAmount * $level2Rate, 2);
            } else {
                $uplineId = null;
            }
        }

        Database::beginTransaction();
        try {
            // ── Level-1 credit ────────────────────────────────────────────────
            Database::insert(
                'INSERT INTO `ReferralLog`
                 (referrerId, refereeId, orderId, amount, commissionEarned, referralYear, referrer_credited, status, type, createdAt, updatedAt)
                 VALUES (:rr, :re, :oid, :baseAmt, :commission, 1, 1, \'VESTED\', \'INITIAL\', :now1, :now2)',
                [
                    ':rr'         => $referrer['id'],
                    ':re'         => $purchasingUserId,
                    ':oid'        => $orderId,
                    ':baseAmt'    => $baseAmount,
                    ':commission' => $commission,
                    ':now1'       => $now,
                    ':now2'       => $now,
                ]
            );

            Database::insert(
                'INSERT INTO `WalletTransaction`
                 (userId, amount, type, source, description, orderId, expires_at, createdAt)
                 VALUES (:uid, :amt, \'CREDIT\', \'REFERRAL\', :desc, :oid, :exp, :now)',
                [
                    ':uid'  => $referrer['id'],
                    ':amt'  => $commission,
                    ':desc' => "Referral commission (L1) — {$planName} purchase by user #{$purchasingUserId}",
                    ':oid'  => $orderId,
                    ':exp'  => $expiresAt,
                    ':now'  => $now,
                ]
            );

            Database::execute(
                'UPDATE `User` SET walletBalance = walletBalance + :amt WHERE id = :id',
                [':amt' => $commission, ':id' => $referrer['id']]
            );

            // ── Level-2 upline credit ─────────────────────────────────────────
            if ($uplineId && $level2Commission > 0) {
                // Idempotency for L2 on same order
                $existingL2 = Database::queryOne(
                    "SELECT id FROM `ReferralLog` WHERE orderId = :oid AND type = 'LEVEL2'",
                    [':oid' => $orderId]
                );
                if (!$existingL2) {
                    Database::insert(
                        'INSERT INTO `ReferralLog`
                         (referrerId, refereeId, orderId, amount, commissionEarned, referralYear, referrer_credited, status, type, createdAt, updatedAt)
                         VALUES (:rr, :re, :oid, :baseAmt, :commission, 1, 1, \'VESTED\', \'LEVEL2\', :now1, :now2)',
                        [
                            ':rr'         => $uplineId,
                            ':re'         => $purchasingUserId,
                            ':oid'        => $orderId,
                            ':baseAmt'    => $baseAmount,
                            ':commission' => $level2Commission,
                            ':now1'       => $now,
                            ':now2'       => $now,
                        ]
                    );

                    Database::insert(
                        'INSERT INTO `WalletTransaction`
                         (userId, amount, type, source, description, orderId, expires_at, createdAt)
                         VALUES (:uid, :amt, \'CREDIT\', \'REFERRAL\', :desc, :oid, :exp, :now)',
                        [
                            ':uid'  => $uplineId,
                            ':amt'  => $level2Commission,
                            ':desc' => "Upline referral commission (L2) — {$planName} purchase by user #{$purchasingUserId} via referrer #{$referrer['id']}",
                            ':oid'  => $orderId,
                            ':exp'  => $expiresAt,
                            ':now'  => $now,
                        ]
                    );

                    Database::execute(
                        'UPDATE `User` SET walletBalance = walletBalance + :amt WHERE id = :id',
                        [':amt' => $level2Commission, ':id' => $uplineId]
                    );
                }
            }

            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Logger::error("[ReferralService] Transaction failed: " . $e->getMessage());
            return;
        }

        AuditService::log('REFERRAL_COMMISSION_CREDITED', $referrer['id'], null, [
            'orderId'          => $orderId,
            'purchasingUserId' => $purchasingUserId,
            'commission'       => $commission,
            'planName'         => $planName,
            'creditRate'       => $creditRate,
            'level'            => 1,
            'promoCode'        => $promoCode,
            'expiresAt'        => $expiresAt,
        ]);

        if ($uplineId && $level2Commission > 0) {
            AuditService::log('REFERRAL_LEVEL2_COMMISSION_CREDITED', $uplineId, null, [
                'orderId'          => $orderId,
                'purchasingUserId' => $purchasingUserId,
                'directReferrerId' => (int) $referrer['id'],
                'commission'       => $level2Commission,
                'creditRate'       => $level2Rate,
                'level'            => 2,
                'planName'         => $planName,
                'expiresAt'        => $expiresAt,
            ]);
            Logger::info("[ReferralService] ✅ L2 commission ₹$level2Commission credited to upline user $uplineId");
        }

        Logger::info("[ReferralService] ✅ L1 commission ₹$commission credited to user {$referrer['id']} (expires {$expiresAt})");
    }

    /**
     * Resolve who referred $userId (one hop up the chain).
     * Prefers earliest ReferralLog edge; falls back to Workspace.referred_by.
     */
    private static function resolveUplineReferrerId(int $userId): ?int
    {
        $log = Database::queryOne(
            "SELECT referrerId FROM `ReferralLog`
             WHERE refereeId = :uid AND type IN ('INITIAL', 'MANUAL_ASSIGN')
             ORDER BY createdAt ASC LIMIT 1",
            [':uid' => $userId]
        );
        if ($log && !empty($log['referrerId'])) {
            return (int) $log['referrerId'];
        }

        $ws = Database::queryOne(
            'SELECT referred_by FROM `Workspace` WHERE userId = :uid AND referred_by IS NOT NULL ORDER BY createdAt ASC LIMIT 1',
            [':uid' => $userId]
        );
        if ($ws && !empty($ws['referred_by'])) {
            return (int) $ws['referred_by'];
        }

        return null;
    }

    /**
     * Recalculate a user's wallet balance from non-expired WalletTransactions.
     * Call after any expiry sweep or manual adjustment.
     */
    public static function recalcWalletBalance(int $userId): void
    {
        $now = date('Y-m-d H:i:s');
        $balance = Database::queryOne(
            "SELECT
               COALESCE(SUM(CASE WHEN type='CREDIT' AND (expires_at IS NULL OR expires_at > :now1) THEN amount ELSE 0 END), 0)
             - COALESCE(SUM(CASE WHEN type='DEBIT'  THEN amount ELSE 0 END), 0) AS bal
             FROM `WalletTransaction` WHERE userId = :uid",
            [':uid' => $userId, ':now1' => $now]
        );
        $bal = max(0, (float) ($balance['bal'] ?? 0));
        Database::execute(
            'UPDATE `User` SET walletBalance = :bal WHERE id = :id',
            [':bal' => $bal, ':id' => $userId]
        );
    }

    /**
     * Returns locked discount_percent for a user's current workspace.
     * Used at renewal billing to apply the grandfathered rate.
     */
    public static function getLockedDiscount(int $userId): float
    {
        $ws = Database::queryOne(
            'SELECT discount_percent FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1',
            [':uid' => $userId]
        );
        return $ws ? (float) $ws['discount_percent'] : 0.0;
    }

    // ── Dashboard / History ───────────────────────────────────────────────────

    public static function getUserReferralDashboard(int $userId): ?array
    {
        $user = Database::queryOne(
            'SELECT id, walletBalance, referralCodeChanges FROM `User` WHERE id = :id',
            [':id' => $userId]
        );
        if (!$user)
            return null;

        $referredRows  = Database::query(
            "SELECT DISTINCT refereeId FROM `ReferralLog` WHERE referrerId = :id AND type IN ('INITIAL', 'MANUAL_ASSIGN')",
            [':id' => $userId]
        );
        $referredIds   = array_column($referredRows, 'refereeId');
        $totalReferrals = count($referredIds);

        $activeRefereesCount = 0;
        if (!empty($referredIds)) {
            $placeholders        = implode(',', array_fill(0, count($referredIds), '?'));
            $activeRefereesCount = Database::count(
                '"Workspace"',
                "userId IN ($placeholders) AND status = 'ACTIVE'",
                $referredIds
            );
        }

        $config     = ConfigService::getUserReferralConfig();
        $activeLink = ReferralLinkService::getActiveLink($userId, 'USER');
        $changesUsed = (int)($user['referralCodeChanges'] ?? 0);

        $walletTx = Database::query(
            "SELECT amount, type, source, description, expires_at, createdAt
             FROM `WalletTransaction`
             WHERE userId = :uid
             ORDER BY createdAt DESC
             LIMIT 50",
            [':uid' => $userId]
        );

        $level2Earned = (float) (Database::scalar(
            "SELECT COALESCE(SUM(commissionEarned), 0) FROM `ReferralLog` WHERE referrerId = :id AND type = 'LEVEL2'",
            [':id' => $userId]
        ) ?? 0);

        return [
            'promoCode'                     => $activeLink['code'],
            'totalReferrals'                => $totalReferrals,
            'activeReferrals'               => $activeRefereesCount,
            'creditBalance'                 => (float) $user['walletBalance'],
            'level2Earned'                  => $level2Earned,
            'level2CreditRate'              => (float) ($config['level2CreditRate'] ?? 0.01),
            'level2Enabled'                 => (bool) ($config['level2Enabled'] ?? true),
            'walletTransactions'            => $walletTx,
            'isEligibleForDistributorNudge' => $totalReferrals >= (int) ($config['nudgeThreshold'] ?? 5),
            'changesUsed'                   => $changesUsed,
            'changesRemaining'              => max(0, 2 - $changesUsed),
        ];
    }

    public static function getUserReferralHistory(int $userId): array
    {
        $logs = Database::query(
            'SELECT rl.*, u.name AS refereeName, u.email AS refereeEmail, o.amount AS orderAmount
             FROM `ReferralLog` rl
             LEFT JOIN `User` u  ON u.id  = rl.refereeId
             LEFT JOIN `Order` o ON o.id = rl.orderId
             WHERE rl.referrerId = :id
             ORDER BY rl.createdAt DESC',
            [':id' => $userId]
        );

        return array_map(function (array $log): array {
            $type = (string) ($log['type'] ?? 'INITIAL');
            $level = $type === 'LEVEL2' ? 2 : 1;
            return [
                'id'         => $log['id'],
                'user'       => $log['refereeName'] ?? $log['refereeEmail'] ?? 'Unknown',
                'plan'       => '₹' . number_format((float) ($log['orderAmount'] ?? 0), 0, '.', ','),
                'date'       => date('d/m/Y', strtotime($log['createdAt'])),
                'commission' => '₹' . number_format((float) $log['commissionEarned'], 0, '.', ','),
                'status'     => $log['status'],
                'type'       => $type,
                'level'      => $level,
                'levelLabel' => $level === 2 ? 'Upline (L2)' : 'Direct (L1)',
            ];
        }, $logs);
    }
}
