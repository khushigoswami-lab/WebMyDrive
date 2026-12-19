<?php
/**
 * PaymentController
 *
 * Routes:
 *   POST /api/payment/create-session   [public]  — create Zoho payment session
 *   POST /api/webhook/zoho-payment     [public]  — Zoho webhook handler
 */

declare(strict_types=1);

class PaymentController
{
    private static function encryptCheckoutPassword(string $plain): ?string
    {
        if ($plain === '' || !function_exists('openssl_encrypt')) return null;
        $key = hash('sha256', (string) JWT_SECRET, true);
        $iv  = random_bytes(12);
        $tag = '';
        $ct  = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
        return $ct !== false ? base64_encode($iv . $tag . $ct) : null;
    }

    private static function decryptCheckoutPassword(?string $encoded): ?string
    {
        if (!$encoded || !function_exists('openssl_decrypt')) return null;
        $raw = base64_decode($encoded, true);
        if ($raw === false || strlen($raw) <= 28) return null;
        $key = hash('sha256', (string) JWT_SECRET, true);
        $pt  = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
        return ($pt !== false && $pt !== '') ? $pt : null;
    }

    // ── Create Zoho Payment Session ───────────────────────────────────────────

    public function createSession(Request $req): void
    {
        $b = $req->body;

        $planId        = (int)   ($b['planId']        ?? 0);
        $amount        = (float) ($b['amount']        ?? 0);   // post-GST total (pre-discount, frontend sends full price)
        $billingPeriod = strtolower((string)($b['billingPeriod'] ?? 'yearly'));
        if (!in_array($billingPeriod, ['monthly', 'quarterly', 'yearly'], true)) {
            $billingPeriod = 'yearly';
        }
        $planName      = (string)($b['planName']      ?? '');
        $username      = (string)($b['username']      ?? '');  // full email e.g. john@webmydrive.com
        $password      = (string)($b['password']      ?? '');
        $firstName     = (string)($b['firstName']     ?? '');
        $lastName      = (string)($b['lastName']      ?? '');
        $customerEmail = (string)($b['customerEmail'] ?? '');
        $customerPhone = (string)($b['customerPhone'] ?? '');
        $recoveryEmail = (string)($b['recoveryEmail'] ?? '');
        $whatsapp      = (string)($b['whatsapp']      ?? '');
        $companyName   = (string)($b['companyName']   ?? '');
        $gstNumber     = (string)($b['gstNumber']     ?? '');
        $billingAddr   = $b['billingAddress'] ?? [];
        $autoRenew     = !empty($b['autoRenew']);
        $promoCode        = trim((string)($b['promoCode'] ?? ''))  ?: null;
        $isPaidAd         = !empty($b['isPaidAd']);
        $useWalletAmount  = max(0, (float)($b['useWalletAmount'] ?? 0));  // amount user wants to pay from wallet

        if (!$planId || $amount < 0 || !$username || !$password || !$customerEmail) {
            Response::error('planId, amount, username, password and customerEmail are required', 400);
        }

        if (!str_contains($username, '@')) {
            $username .= '@' . APP_DOMAIN;
        }

        $plan = Database::queryOne('SELECT * FROM `Plan` WHERE id = :id AND isActive = 1', [':id' => $planId]);
        if (!$plan) Response::error('Plan not found', 404);

        // Check username not already taken
        $taken = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $username]);
        if ($taken) Response::error('Username already taken. Please choose another.', 409);

        // Calculate referral / paid-ads discount
        $discountPercent = 0.0;
        $resolvedReferrerId = null;

        if ($isPaidAd) {
            $globalCfg = ConfigService::getUserReferralConfig();
            $discountPercent = (float) ($globalCfg['paidAdsDiscountRate'] ?? 0.20);
        } elseif ($promoCode) {
            // First: check USER referral link or user's personal referral code
            $validLink = ReferralLinkService::validateCode($promoCode);
            $referrer  = null;
            if ($validLink && $validLink['role'] === 'USER') {
                $referrer = Database::queryOne('SELECT id FROM `User` WHERE id = :id', [':id' => $validLink['referrerId']]);
            } elseif ($validLink && $validLink['role'] === 'DISTRIBUTOR') {
                // Distributor referral link (e.g. ?ref=KAPILG14) — apply distributor discount + attribute commission
                $distConfig      = ConfigService::getDistributorConfig();
                $planDiscounts   = $distConfig['promoDiscounts'] ?? [];
                $shortName       = trim((string) preg_replace('/^Cloud Storage\s*[-–]\s*/i', '', $plan['name'] ?? ''));
                $discountPercent = (float)($planDiscounts[$shortName] ?? 0) / 100;
                $promoCode       = 'DIST_' . ((int)$validLink['referrerId']) . ':' . strtoupper(trim((string)($b['promoCode'] ?? '')));
            } else {
                $referrer = Database::queryOne('SELECT id FROM `User` WHERE referralCode = :c', [':c' => $promoCode]);
            }
            if ($referrer) {
                $slab               = ConfigService::getPlanReferralSlab($plan['name'] ?? '');
                $discountPercent    = $slab['referredDiscount'];
                $resolvedReferrerId = (int) $referrer['id'];
            } else {
                // Then: check distributor promo code
                $distPromoRow = Database::queryOne(
                    'SELECT pc.id, dpc.distributorId FROM `PromoCode` pc
                     JOIN `DistributorPromoCode` dpc ON dpc.promoCodeId = pc.id
                     WHERE pc.code = :code AND dpc.isActive = 1
                       AND (pc.expiresAt IS NULL OR pc.expiresAt > NOW())
                     LIMIT 1',
                    [':code' => strtoupper($promoCode)]
                );
                if ($distPromoRow) {
                    $distConfig    = ConfigService::getDistributorConfig();
                    $planDiscounts = $distConfig['promoDiscounts'] ?? [];
                    $shortName = trim((string) preg_replace('/^Cloud Storage\s*[-–]\s*/i', '', $plan['name'] ?? ''));
                    $discountPercent = (float)($planDiscounts[$shortName] ?? 0) / 100;
                    // Rewrite to DIST_ format so the webhook handler can attribute commission
                    $promoCode = 'DIST_' . $distPromoRow['distributorId'] . ':' . strtoupper(trim((string)($b['promoCode'] ?? '')));
                } else {
                    // Check standalone promo code (not tied to a distributor)
                    $standalonePromo = Database::queryOne(
                        'SELECT discountPercent, applicablePlans FROM `PromoCode`
                         WHERE code = :code AND LOWER(status) = \'active\'
                           AND (expiresAt IS NULL OR expiresAt > NOW())
                           AND (usesLimit IS NULL OR usesCount < usesLimit)
                         LIMIT 1',
                        [':code' => strtoupper($promoCode)]
                    );
                    if ($standalonePromo) {
                        $ap = !empty($standalonePromo['applicablePlans']) ? json_decode((string) $standalonePromo['applicablePlans'], true) : null;
                        if (empty($ap) || in_array((int) $planId, array_map('intval', (array) $ap), true)) {
                            $discountPercent = (float) $standalonePromo['discountPercent'] / 100;
                        }
                    }
                }
            }
            // Unknown code: silently ignore discount (don't block purchase)
        }

        // Apply discount to base amount (ex-GST)
        // Frontend passes full plan price; we recalculate final amount here
        $planBasePrice = (float) ($plan['priceINR'] ?? $plan['yearlyPrice'] ?? $plan['price'] ?? $amount);
        if ($billingPeriod === 'monthly') {
            $planBasePrice = (float) ($plan['priceMonthlyINR'] ?? $plan['monthlyPrice'] ?? $planBasePrice / 12);
        } elseif ($billingPeriod === 'quarterly') {
            $rawQ = (float) ($plan['priceQuarterlyINR'] ?? 0);
            if ($rawQ > 0) {
                $planBasePrice = $rawQ;
            } else {
                $monthly = (float) ($plan['priceMonthlyINR'] ?? $plan['monthlyPrice'] ?? $planBasePrice / 12);
                $planBasePrice = round($monthly * 3 * 0.9, 2);
            }
        }
        $discountedBase = round($planBasePrice * (1 - $discountPercent), 2);
        $gstAmount      = round($discountedBase * 0.18, 2);
        $finalAmount    = round($discountedBase + $gstAmount, 2);

        // Wallet deduction — only allowed for authenticated user spending their own wallet
        $walletDeduction  = 0.0;
        $existingUserId   = null;
        if ($useWalletAmount > 0) {
            $authToken = $req->bearerToken();
            if (!$authToken) {
                Response::error('Authentication required to use wallet balance.', 401);
            }
            try {
                $tokenPayload = JwtHelper::decode($authToken);
            } catch (RuntimeException $e) {
                Response::error('Invalid session. Please sign in again.', 401);
            }
            $authUid  = (int) ($tokenPayload['userId'] ?? 0);
            $authRole = strtoupper((string) ($tokenPayload['role'] ?? ''));
            if ($authUid <= 0 || $authRole === 'DISTRIBUTOR') {
                Response::error('Only authenticated user accounts can use wallet balance here.', 403);
            }
            $existingUserRow = Database::queryOne(
                'SELECT id, walletBalance FROM `User` WHERE id = :id AND isDisabled = 0',
                [':id' => $authUid]
            );
            if (!$existingUserRow) {
                Response::error('Authenticated user account not found.', 404);
            }
            $availableWallet = (float) $existingUserRow['walletBalance'];
            $walletDeduction = min($useWalletAmount, $availableWallet, $finalAmount);
            // Minimum chargeable via Zoho is ₹1; if partial deduction leaves < ₹1, cap deduction so ₹1 remains
            if ($walletDeduction > 0 && $walletDeduction < $finalAmount && ($finalAmount - $walletDeduction) < 1.0) {
                $walletDeduction = max(0.0, round($finalAmount - 1.0, 2));
            }
            $existingUserId  = (int) $existingUserRow['id'];
        }
        $amountAfterWallet = round($finalAmount - $walletDeduction, 2);
        // Minimum chargeable via Zoho is ₹1; if wallet covers everything charge ₹0 (free order)
        $zohoChargeAmount = max(0.0, $amountAfterWallet);

        $passwordHash    = password_hash($password, PASSWORD_BCRYPT);
        $referenceNumber = 'WMD-' . strtoupper(bin2hex(random_bytes(5)));
        $now             = date('Y-m-d H:i:s');
        $customerName    = trim("$firstName $lastName") ?: $username;

        // payments_session_id added after session creation below
        $checkoutMetaArr = [
            'username'          => $username,
            'passwordHash'      => $passwordHash,
            'wsPasswordEnc'     => self::encryptCheckoutPassword($password),
            'firstName'         => $firstName,
            'lastName'          => $lastName,
            'recoveryEmail'     => $recoveryEmail,
            'whatsapp'          => $whatsapp,
            'companyName'       => $companyName,
            'gstNumber'         => $gstNumber,
            'billingAddress'    => $billingAddr,
            'autoRenew'         => $autoRenew,
            'discountPercent'   => $discountPercent,
            'resolvedReferrerId'=> $resolvedReferrerId,
            'isPaidAd'          => $isPaidAd,
            'walletDeduction'   => $walletDeduction,
            'zohoChargeAmount'  => $zohoChargeAmount,
            'existingUserId'    => $existingUserId,
        ];
        $checkoutMeta = json_encode($checkoutMetaArr);

        // Store pending checkout
        Database::insert(
            'INSERT INTO `PendingCheckout`
             (referenceNumber, planId, amount, billingPeriod, customerEmail, customerName, customerPhone, checkoutMeta, promoCode, status, createdAt, updatedAt)
             VALUES (:ref, :planId, :amount, :bp, :email, :name, :phone, :meta, :promo, \'PENDING\', :now1, :now2)',
            [
                ':ref'    => $referenceNumber,
                ':planId' => $planId,
                ':amount' => $finalAmount,
                ':bp'     => $billingPeriod,
                ':email'  => $customerEmail,
                ':name'   => $customerName,
                ':phone'  => $customerPhone,
                ':meta'   => $checkoutMeta,
                ':promo'  => $promoCode,
                ':now1'   => $now,
                ':now2'   => $now,
            ]
        );

        AuditService::log('PAYMENT_SESSION_CREATED', null, $req->ip, [
            'referenceNumber' => $referenceNumber,
            'planId'          => $planId,
            'amount'          => $finalAmount,
        ]);

        // Create server-side Zoho payment session (required by widget)
        // ZOHO_BYPASS=true (env) skips Zoho and auto-succeeds the payment. OFF by default;
        // must never be enabled on production.
        $zohoBypass  = strtolower((string) env('ZOHO_BYPASS', 'false')) === 'true';
        $isFreeOrder = ($zohoChargeAmount <= 0);
        $description = "WebMyDrive - {$planName} (" . ucfirst($billingPeriod) . ")"
            . ($discountPercent > 0 ? ' [' . round($discountPercent * 100) . '% off]' : '');
        try {
            if ($zohoBypass || $isFreeOrder) {
                $paymentsSessionId = $isFreeOrder ? 'free_session' : 'mock_session';
                $session = ['payments_session_id' => $paymentsSessionId];
                $checkoutMetaArr['paymentsSessionId'] = $paymentsSessionId;
                Database::execute(
                    'UPDATE `PendingCheckout` SET checkoutMeta=:meta WHERE referenceNumber=:ref',
                    [':meta' => json_encode($checkoutMetaArr), ':ref' => $referenceNumber]
                );
                $this->handlePaymentSucceeded([
                    'event_object' => [
                        'payment' => [
                            'reference_number' => $referenceNumber,
                            'payment_id'       => $isFreeOrder ? ('FREE_' . $referenceNumber) : 'MOCK_PAY_ID',
                            'amount'           => $isFreeOrder ? 0.0 : max(1.0, $zohoChargeAmount),
                        ]
                    ]
                ]);
            } else {
                $session = ZohoPaymentService::createSession(max(1.0, $zohoChargeAmount), $referenceNumber, $description);
            }
        } catch (Throwable $e) {
            Logger::error('[PaymentController] Payment session failed: ' . $e->getMessage());
            Response::error('Payment gateway error: ' . $e->getMessage(), 502);
        }

        // Store session ID in meta so getStatus can fallback to Zoho API
        $paymentsSessionId = $session['payments_session_id'] ?? '';
        if ($paymentsSessionId && !$zohoBypass && !$isFreeOrder) {
            $checkoutMetaArr['paymentsSessionId'] = $paymentsSessionId;
            Database::execute(
                'UPDATE `PendingCheckout` SET checkoutMeta=:meta WHERE referenceNumber=:ref',
                [':meta' => json_encode($checkoutMetaArr), ':ref' => $referenceNumber]
            );
        }

        Response::json([
            'success'             => true,
            'freeOrder'           => $isFreeOrder,
            'account_id'          => ($zohoBypass || $isFreeOrder) ? 'mock_account' : ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'             => ($zohoBypass || $isFreeOrder) ? 'mock_api_key' : ZOHO_PAYMENTS_API_KEY,
            'payments_session_id' => $paymentsSessionId,
            'amount'              => $finalAmount,
            'zohoChargeAmount'    => $zohoChargeAmount,
            'walletDeduction'     => $walletDeduction,
            'originalAmount'      => round($planBasePrice * 1.18, 2),
            'discountPercent'     => $discountPercent,
            'discountedBase'      => $discountedBase,
            'gstAmount'           => $gstAmount,
            'referenceNumber'     => $referenceNumber,
            'description'         => $description,
        ]);
    }

    // ── Payment Status ────────────────────────────────────────────────────────

    public function getStatus(Request $req): void
    {
        $ref = trim($req->query['ref'] ?? '');
        if (!$ref) Response::error('ref is required', 400);

        $checkout = Database::queryOne(
            'SELECT status, checkoutMeta FROM `PendingCheckout` WHERE referenceNumber = :ref',
            [':ref' => $ref]
        );

        if (!$checkout) Response::error('Not found', 404);

        $status = $checkout['status'];

        // If still PENDING, ask Zoho directly as a fallback (in case webhook didn't fire)
        if ($status === 'PENDING') {
            $meta = json_decode($checkout['checkoutMeta'] ?? '{}', true);
            $sessionId = $meta['paymentsSessionId'] ?? '';
            if ($sessionId) {
                try {
                    $sessionDetails = ZohoPaymentService::getSessionDetails($sessionId);
                    $zohoStatus = $sessionDetails['status'];
                    Logger::info("[PaymentStatus] Zoho session {$sessionId} status={$zohoStatus} paymentId={$sessionDetails['payment_id']} ref={$ref}");
                    if (in_array($zohoStatus, ['paid', 'succeeded', 'success', 'completed'], true)) {
                        // Webhook hasn't fired yet — trigger processing now
                        Logger::info("[PaymentStatus] Zoho paid but webhook pending — triggering processing for ref={$ref}");
                        $fakePayload = [
                            'event_type' => 'payment.succeeded',
                            'event_id'   => 'fallback-' . time(),
                            'event_object' => [
                                'payment' => [
                                    'reference_number' => $ref,
                                    'payment_id'       => $sessionDetails['payment_id'] !== '' ? $sessionDetails['payment_id'] : ('ZOHO-DIRECT-' . time()),
                                    'amount'           => 0, // will use checkout amount
                                ]
                            ]
                        ];
                        if (($meta['type'] ?? '') === 'RENEWAL') {
                            $this->handleRenewalPaymentSucceeded($fakePayload, $meta);
                        } elseif (($meta['type'] ?? '') === 'REACTIVATION') {
                            $this->handleReactivationPaymentSucceeded($fakePayload, $meta);
                        } else {
                            $this->handlePaymentSucceeded($fakePayload);
                        }
                        // Re-fetch status
                        $updated = Database::queryOne('SELECT status FROM `PendingCheckout` WHERE referenceNumber=:ref', [':ref' => $ref]);
                        $status = $updated['status'] ?? $status;
                    } elseif (in_array($zohoStatus, ['failed', 'cancelled', 'expired'], true)) {
                        $status = 'FAILED';
                    }
                } catch (Throwable $e) {
                    Logger::warn('[PaymentStatus] Zoho fallback check failed: ' . $e->getMessage());
                }
            }
        }

        if ($status === 'COMPLETED') {
            $this->reconcileCompletedCheckout($ref);
        }

        Response::json(['status' => $status]);
    }

    /**
     * Idempotent safety net for new-signup checkouts completed by a process that skipped
     * distributor attribution or Google account creation. Safe to call repeatedly.
     */
    private function reconcileCompletedCheckout(string $ref): void
    {
        try {
            $co = Database::queryOne(
                'SELECT promoCode, planId, createdUserId, customerEmail, customerName, billingPeriod, checkoutMeta
                 FROM `PendingCheckout` WHERE referenceNumber = :r',
                [':r' => $ref]
            );
            if (!$co || empty($co['createdUserId'])) return;
            $meta = json_decode($co['checkoutMeta'] ?? '{}', true) ?: [];
            if (!empty($meta['type'])) return; // new signups only
            $userId = (int) $co['createdUserId'];
            $promo  = (string) ($co['promoCode'] ?? '');

            // 1. Distributor attribution + commission
            if (str_starts_with($promo, 'DIST_')) {
                $distId = (int) str_replace('DIST_', '', explode(':', $promo, 2)[0]);
                $order  = Database::queryOne('SELECT id, amount FROM `Order` WHERE gatewayTxId = :r ORDER BY id DESC', [':r' => $ref]);
                if ($distId > 0 && $order) {
                    Database::execute(
                        'UPDATE `User` SET distributorId = :d WHERE id = :u AND (distributorId IS NULL OR distributorId = 0)',
                        [':d' => $distId, ':u' => $userId]
                    );
                    DistributorService::processSale($distId, $userId, (int) $order['id'], (float) $order['amount'], false);
                }
            }

            // 2. Google Workspace account
            $user = Database::queryOne('SELECT email, name FROM `User` WHERE id = :id', [':id' => $userId]);
            if ($user && !GoogleWorkspaceService::userExists($user['email'])) {
                $plan = Database::queryOne('SELECT name, googleOrgUnit FROM `Plan` WHERE id = :id', [':id' => (int) $co['planId']]);
                $parts = explode(' ', (string) $user['name'], 2);
                $chosenPw = self::decryptCheckoutPassword($meta['wsPasswordEnc'] ?? null);
                $tempPassword = GoogleWorkspaceService::createUser($user['email'], $parts[0] ?? '', $parts[1] ?? '', $plan['googleOrgUnit'] ?? '/', $chosenPw);
                if (isset($meta['wsPasswordEnc'])) {
                    unset($meta['wsPasswordEnc']);
                    Database::execute('UPDATE `PendingCheckout` SET checkoutMeta = :m WHERE referenceNumber = :r', [':m' => json_encode($meta), ':r' => $ref]);
                }
                $ws = Database::queryOne('SELECT renewalDate FROM `Workspace` WHERE userId = :u', [':u' => $userId]);
                self::sendWelcomeEmail(
                    toEmail: $co['customerEmail'], toName: $co['customerName'], wsEmail: $user['email'],
                    tempPassword: $tempPassword, planName: $plan['name'] ?? '',
                    renewalDate: $ws['renewalDate'] ?? date('Y-m-d H:i:s'),
                    billingPeriod: strtoupper($co['billingPeriod'] ?? 'YEARLY'),
                    usedChosenPassword: $chosenPw !== null
                );
                Logger::info("[PaymentStatus] Reconciled Google account for {$user['email']} ref={$ref}");
            }
        } catch (Throwable $e) {
            Logger::warn('[PaymentStatus] Reconcile failed (non-fatal): ' . $e->getMessage());
        }
    }

    // ── Zoho Webhook Handler ──────────────────────────────────────────────────

    public function zohoWebhook(Request $req): void
    {
        // Read raw body BEFORE any parsing
        $rawBody    = file_get_contents('php://input');
        $sigHeader  = $_SERVER['HTTP_X_ZOHO_WEBHOOK_SIGNATURE'] ?? '';

        // Verify signature
        if (!ZohoPaymentService::verifyWebhookSignature($rawBody, $sigHeader)) {
            Logger::warn('[ZohoWebhook] Invalid signature — rejected');
            http_response_code(401);
            echo json_encode(['error' => 'Invalid signature']);
            exit;
        }

        $payload   = json_decode($rawBody, true) ?? [];
        $eventType = $payload['event_type'] ?? '';
        $eventId   = $payload['event_id']   ?? '';

        Logger::info("[ZohoWebhook] Received event: {$eventType} (id={$eventId})");

        switch ($eventType) {
            case 'payment.succeeded':
                // Route to renewal or reactivation handler if applicable
                $ref = $payload['event_object']['payment']['reference_number'] ?? '';
                if (strpos($ref, 'WMD-QPAY-') === 0 && preg_match('/^WMD-QPAY-(\d+)-/', $ref, $qm)) {
                    try {
                        QuotationService::finalizePaid((int) $qm[1], (string) ($payload['event_object']['payment']['payment_id'] ?? ''));
                    } catch (Throwable $qe) {
                        Logger::error('[ZohoWebhook] quotation finalize failed: ' . $qe->getMessage());
                    }
                    break;
                }
                $co  = $ref ? Database::queryOne('SELECT checkoutMeta FROM `PendingCheckout` WHERE referenceNumber=:r', [':r' => $ref]) : null;
                $coMeta = $co ? (json_decode($co['checkoutMeta'] ?? '{}', true) ?? []) : [];
                if (($coMeta['type'] ?? '') === 'RENEWAL') {
                    $this->handleRenewalPaymentSucceeded($payload, $coMeta);
                } elseif (($coMeta['type'] ?? '') === 'REACTIVATION') {
                    $this->handleReactivationPaymentSucceeded($payload, $coMeta);
                } else {
                    $this->handlePaymentSucceeded($payload);
                }
                break;
            case 'payment.failed':
                $this->handlePaymentFailed($payload);
                break;
            default:
                Logger::info("[ZohoWebhook] Unhandled event: {$eventType}");
        }

        http_response_code(200);
        echo json_encode(['received' => true]);
        exit;
    }

    // ── Private: Payment Succeeded ────────────────────────────────────────────

    private function handlePaymentSucceeded(array $payload): void
    {
        $payment         = $payload['event_object']['payment'] ?? [];
        $referenceNumber = $payment['reference_number'] ?? '';
        $zohoPaymentId   = $payment['payment_id']       ?? '';
        $paidAmount      = (float) ($payment['amount']  ?? 0);

        if (!$referenceNumber || !$zohoPaymentId) {
            Logger::warn('[ZohoWebhook] payment.succeeded missing reference_number or payment_id');
            return;
        }

        // Idempotency — already processed?
        $checkout = Database::queryOne(
            'SELECT * FROM `PendingCheckout` WHERE referenceNumber = :ref',
            [':ref' => $referenceNumber]
        );

        if (!$checkout) {
            Logger::warn("[ZohoWebhook] No PendingCheckout for ref={$referenceNumber}");
            return;
        }

        if ($checkout['status'] === 'COMPLETED') {
            Logger::info("[ZohoWebhook] Already processed ref={$referenceNumber}, skipping");
            return;
        }

        $meta = json_decode($checkout['checkoutMeta'] ?? '{}', true);
        $now  = date('Y-m-d H:i:s');

        Database::beginTransaction();
        try {
            // 1. Mark checkout as processing idempotently
            $affected = Database::execute(
                'UPDATE `PendingCheckout` SET status=\'PROCESSING\', zohoPaymentId=:zpid, updatedAt=:now WHERE referenceNumber=:ref AND status IN (\'PENDING\', \'FAILED\')',
                [':zpid' => $zohoPaymentId, ':now' => $now, ':ref' => $referenceNumber]
            );
            if ($affected === 0) {
                Database::rollback();
                Logger::info("[ZohoWebhook] PendingCheckout {$referenceNumber} already processed or currently processing, skipping duplicate");
                return;
            }

            // 2. Create user account
            $username = $meta['username'] ?? '';
            $existing = Database::queryOne('SELECT id FROM `User` WHERE email = :e', [':e' => $username]);

            if ($existing) {
                Logger::warn("[ZohoWebhook] User already exists: {$username}");
                $userId = (int) $existing['id'];
            } else {
                $name = trim(($meta['firstName'] ?? '') . ' ' . ($meta['lastName'] ?? ''))
                    ?: explode('@', $username)[0];

                // Generate standardized 8-character user referral code
                $refBase = strtoupper(preg_replace('/[^A-Z0-9]/', '', strtoupper(preg_split('/\s+/', $name)[0])));
                if (strlen($refBase) < 4) {
                    $refBase = str_pad($refBase, 4, 'U');
                } else {
                    $refBase = substr($refBase, 0, 4);
                }
                $refCode = $refBase . date('Y');

                // Ensure unique 8-character code
                $attempt = 1;
                while (Database::queryOne('SELECT id FROM `User` WHERE referralCode = :c', [':c' => $refCode])) {
                    $refCode = $refBase . mt_rand(1000, 9999);
                    if (++$attempt > 10) break;
                }

                $userPhone = $checkout['customerPhone'] ?? ($meta['whatsapp'] ?? null);

                $userId = Database::insert(
                    'INSERT INTO `User`
                     (name, email, displayEmail, passwordHash, role, referralCode, walletBalance,
                      phone, recoveryPhone, recoveryEmail, passwordResetRequired, isDisabled, createdAt, updatedAt)
                     VALUES (:name, :email, :displayEmail, :hash, \'USER\', :ref, 0,
                             :phone, :recPhone, :recovery, 0, 0, :now1, :now2)',
                    [
                        ':name'         => $name,
                        ':email'        => $username,
                        ':displayEmail' => $meta['recoveryEmail'] ?? $checkout['customerEmail'],
                        ':hash'         => $meta['passwordHash'] ?? '',
                        ':ref'          => $refCode,
                        ':phone'        => $userPhone,
                        ':recPhone'     => $userPhone,
                        ':recovery'     => $meta['recoveryEmail'] ?? '',
                        ':now1'         => $now,
                        ':now2'         => $now,
                    ]
                );

                Logger::info("[ZohoWebhook] User created: {$username} (id={$userId})");
            }

            // 3. Create Order record
            $orderId = Database::insert(
                'INSERT INTO `Order`
                 (userId, planId, amount, currency, status, paymentId, gatewayTxId, createdAt, updatedAt)
                 VALUES (:uid, :planId, :amount, \'INR\', \'PAID\', :payId, :ref, :now1, :now2)',
                [
                    ':uid'    => $userId,
                    ':planId' => (int) $checkout['planId'],
                    ':amount' => $paidAmount ?: (float) $checkout['amount'],
                    ':payId'  => $zohoPaymentId,
                    ':ref'    => $referenceNumber,
                    ':now1'   => $now,
                    ':now2'   => $now,
                ]
            );

            // Check if workspace exists
            $wsExists = Database::queryOne('SELECT id, renewalDate FROM `Workspace` WHERE userId = :uid', [':uid' => $userId]);
            $isRenewalOrder = (bool) $wsExists;

            // 4. Create Workspace / Subscription (Cumulative renewal if unexpired!)
            $billingPeriod = strtoupper($checkout['billingPeriod'] ?? 'YEARLY');
            $baseTs = ($wsExists && !empty($wsExists['renewalDate']) && strtotime($wsExists['renewalDate']) > time())
                ? strtotime($wsExists['renewalDate'])
                : time();

            if ($billingPeriod === 'MONTHLY') {
                $renewalDate = date('Y-m-d H:i:s', strtotime('+1 month', $baseTs));
            } elseif ($billingPeriod === 'QUARTERLY') {
                $renewalDate = date('Y-m-d H:i:s', strtotime('+3 months', $baseTs));
            } else {
                $renewalDate = date('Y-m-d H:i:s', strtotime('+1 year', $baseTs));
            }
            $autoRenew     = !empty($meta['autoRenew']) ? 1 : 0;
            $billingPeriodLower = strtolower($billingPeriod);

            // Recover discount & referrer from checkout meta
            $discountPercent    = (float) ($meta['discountPercent']    ?? 0);
            $resolvedReferrerId = isset($meta['resolvedReferrerId']) && $meta['resolvedReferrerId']
                                    ? (int) $meta['resolvedReferrerId'] : null;

            if (!$wsExists) {
                Database::insert(
                    'INSERT INTO `Workspace`
                     (userId, planId, discount_percent, referred_by, status, renewalDate, billingPeriod, autoRenew, createdAt, updatedAt)
                     VALUES (:uid, :planId, :disc, :refBy, \'ACTIVE\', :renewal, :bp, :ar, :now1, :now2)',
                    [
                        ':uid'     => $userId,
                        ':planId'  => (int) $checkout['planId'],
                        ':disc'    => $discountPercent,
                        ':refBy'   => $resolvedReferrerId,
                        ':renewal' => $renewalDate,
                        ':bp'      => $billingPeriodLower,
                        ':ar'      => $autoRenew,
                        ':now1'    => $now,
                        ':now2'    => $now,
                    ]
                );
            } else {
                Database::execute(
                    'UPDATE `Workspace` SET planId=:planId, status=\'ACTIVE\', renewalDate=:renewal,
                     billingPeriod=:bp, autoRenew=:ar, updatedAt=:now WHERE userId=:uid',
                    [':planId' => (int) $checkout['planId'], ':renewal' => $renewalDate,
                     ':bp' => $billingPeriodLower, ':ar' => $autoRenew, ':now' => $now, ':uid' => $userId]
                );
                $wsRow = Database::queryOne('SELECT id FROM `Workspace` WHERE userId=:uid ORDER BY id DESC LIMIT 1', [':uid' => $userId]);
                if ($wsRow) {
                    WhatsappAutomationService::cancelPendingForWorkspace((int) $wsRow['id']);
                }

                // Auto-sync UserFollowup status to RENEWED on online renewal
                try {
                    $existingFup = Database::queryOne('SELECT id FROM `UserFollowup` WHERE userId = :uid', [':uid' => $userId]);
                    $fupSummary = "Online renewal payment completed via Payment Gateway (Ref: {$referenceNumber}, Amount: ₹" . ($paidAmount ?: (float)$checkout['amount']) . ")";
                    if ($existingFup) {
                        Database::execute(
                            'UPDATE `UserFollowup` SET status = \'RENEWED\', contactMethod = \'GATEWAY\', notes = :nt, lastContactedAt = :lca, updatedAt = :now WHERE id = :id',
                            [':nt' => $fupSummary, ':lca' => $now, ':now' => $now, ':id' => $existingFup['id']]
                        );
                        $fid = (int) $existingFup['id'];
                    } else {
                        $fid = Database::insert(
                            'INSERT INTO `UserFollowup` (userId, status, contactMethod, notes, lastContactedAt, createdAt, updatedAt)
                             VALUES (:uid, \'RENEWED\', \'GATEWAY\', :nt, :lca, :now1, :now2)',
                            [':uid' => $userId, ':nt' => $fupSummary, ':lca' => $now, ':now1' => $now, ':now2' => $now]
                        );
                    }
                    Database::insert(
                        'INSERT INTO `UserFollowupNote` (followupId, userId, adminName, note, status, contactMethod, createdAt)
                         VALUES (:fid, :uid, \'Payment Gateway\', :note, \'RENEWED\', \'GATEWAY\', :now)',
                        [':fid' => $fid, ':uid' => $userId, ':note' => "ONLINE RENEWAL COMPLETED: Extended expiry to " . date('d M Y', strtotime($renewalDate)) . ". Ref: {$referenceNumber}", ':now' => $now]
                    );
                } catch (\Throwable $fupEx) {
                    Logger::warning('Failed to sync UserFollowup on online renewal: ' . $fupEx->getMessage());
                }
            }

            // 4a. If auto-renew opted in, create mandate session (non-fatal — requires ZohoPay.mandates.ALL scope)
            if ($autoRenew) {
                try {
                    $plan = Database::queryOne('SELECT price, monthlyPrice FROM `Plan` WHERE id = :id', [':id' => (int)$checkout['planId']]);
                    $planAmt = ($billingPeriodLower === 'monthly')
                        ? (float)($plan['monthlyPrice'] ?? round((float)$plan['price'] / 12, 2))
                        : (float)($plan['price'] ?? 0);
                    $maxAmount   = round($planAmt * 1.5, 2);
                    $mandateRef  = 'WMD-MND-' . strtoupper(bin2hex(random_bytes(4)));
                    $mandateSess = ZohoMandateService::createMandateSession(
                        $maxAmount, $mandateRef, 'WebMyDrive Auto-Renewal'
                    );
                    $mandateSessionId = $mandateSess['id'] ?? ($mandateSess['mandate_session_id'] ?? '');
                    if ($mandateSessionId) {
                        Database::execute(
                            'UPDATE `Workspace` SET mandateId=:mid, updatedAt=:now WHERE userId=:uid',
                            [':mid' => 'SESSION:' . $mandateSessionId, ':now' => $now, ':uid' => $userId]
                        );
                        Logger::info("[ZohoWebhook] Mandate session created={$mandateSessionId} for userId={$userId}");
                    }
                } catch (Throwable $me) {
                    Logger::error('[ZohoWebhook] Mandate session creation failed (non-fatal): ' . $me->getMessage());
                }
            }

            // 5. Deduct wallet if used (strictly consistent inside transaction + race guard)
            $walletDeduction = (float)($meta['walletDeduction'] ?? 0);
            $walletTargetId  = !empty($meta['existingUserId']) ? (int) $meta['existingUserId'] : $userId;
            if ($walletDeduction > 0 && $walletTargetId > 0) {
                $u = Database::queryOne('SELECT walletBalance FROM `User` WHERE id = :id FOR UPDATE', [':id' => $walletTargetId]);
                $currentBal = (float)($u['walletBalance'] ?? 0);
                $actualDed = min($walletDeduction, $currentBal);
                $expectedShortfall = (float) $checkout['amount'] - $actualDed;
                if ($actualDed < ($walletDeduction - 0.01) && $paidAmount < ($expectedShortfall - 0.01)) {
                    Database::rollback();
                    Database::execute(
                        'UPDATE `PendingCheckout` SET status=\'FAILED\', updatedAt=:now WHERE referenceNumber=:ref',
                        [':now' => $now, ':ref' => $referenceNumber]
                    );
                    Logger::error("[ZohoWebhook] Wallet race detected for ref={$referenceNumber}: needed ₹{$walletDeduction}, available ₹{$currentBal}, paid ₹{$paidAmount}");
                    return;
                }
                if ($actualDed > 0) {
                    $dedAffected = Database::execute(
                        'UPDATE `User` SET walletBalance = walletBalance - :amt, updatedAt = :now WHERE id = :id AND walletBalance >= :amt',
                        [':amt' => $actualDed, ':now' => $now, ':id' => $walletTargetId]
                    );
                    if ($dedAffected === 0) {
                        Database::rollback();
                        Logger::error("[ZohoWebhook] Concurrent wallet debit failed for ref={$referenceNumber}");
                        return;
                    }
                    Database::insert(
                        "INSERT INTO `WalletTransaction`
                         (userId, amount, type, source, description, orderId, createdAt)
                         VALUES (:uid, :amt, 'DEBIT', 'SPEND', :desc, :oid, :now)",
                        [':uid' => $walletTargetId, ':amt' => $actualDed,
                         ':desc' => "Wallet used for order #{$orderId}",
                         ':oid' => $orderId, ':now' => $now]
                    );
                    Logger::info("[ZohoWebhook] Wallet ₹{$actualDed} deducted from user {$walletTargetId} for order #{$orderId}");
                }
            }

            // 6. Mark checkout as completed
            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'COMPLETED\', createdUserId=:uid, updatedAt=:now WHERE referenceNumber=:ref',
                [':uid' => $userId, ':now' => $now, ':ref' => $referenceNumber]
            );

            Database::commit();

            // 7. Process referral/distributor commission & promo code usage (non-fatal, after commit)
            $promoCode = $checkout['promoCode'] ?? ($meta['promoCode'] ?? null);
            if ($promoCode) {
                try {
                    $rawPromo = str_starts_with((string)$promoCode, 'DIST_')
                        ? (explode(':', (string)$promoCode, 2)[1] ?? '')
                        : (string)$promoCode;
                    if ($rawPromo !== '') {
                        Database::execute(
                            'UPDATE `PromoCode` SET usesCount = usesCount + 1, updatedAt = :now WHERE code = :c',
                            [':now' => $now, ':c' => strtoupper($rawPromo)]
                        );
                    }
                    if (str_starts_with((string)$promoCode, 'DIST_')) {
                        // Distributor promo code — attribute commission to the distributor
                        $parts = explode(':', (string)$promoCode, 2);
                        $distributorId = (int) str_replace('DIST_', '', $parts[0]);
                        if ($distributorId > 0) {
                            $orderForDist = Database::queryOne('SELECT amount FROM `Order` WHERE id = :id', [':id' => $orderId]);
                            DistributorService::processSale(
                                $distributorId,
                                $userId,
                                $orderId,
                                (float)($orderForDist['amount'] ?? 0),
                                $isRenewalOrder
                            );
                        }
                    } else {
                        ReferralService::processNewOrder($orderId, $userId, $promoCode);
                    }
                } catch (Throwable $re) {
                    Logger::error('[ZohoWebhook] Commission processing failed (non-fatal): ' . $re->getMessage());
                }
            }

            AuditService::log('PAYMENT_COMPLETED', $userId, null, [
                'referenceNumber' => $referenceNumber,
                'zohoPaymentId'   => $zohoPaymentId,
                'orderId'         => $orderId,
                'amount'          => $paidAmount,
            ]);

            Logger::info("[ZohoWebhook] Payment completed for ref={$referenceNumber}, userId={$userId}");

            // Create Google Workspace account + send welcome email (non-fatal)
            $tempPassword = null;
            try {
                $plan = Database::queryOne('SELECT name, googleOrgUnit FROM `Plan` WHERE id = :id', [':id' => (int)$checkout['planId']]);
                $orgUnit = $plan['googleOrgUnit'] ?? '/';

                Logger::info("[ZohoWebhook] Creating GWS user orgUnit='" . $orgUnit . "' planId=" . $checkout['planId']);

                $nameParts = explode(' ', $name, 2);
                $firstName = $nameParts[0] ?? '';
                $lastName  = $nameParts[1] ?? '';

                $chosenPw = self::decryptCheckoutPassword($meta['wsPasswordEnc'] ?? null);
                $tempPassword = GoogleWorkspaceService::createUser($username, $firstName, $lastName, $orgUnit, $chosenPw);
                if (isset($meta['wsPasswordEnc'])) {
                    unset($meta['wsPasswordEnc']);
                    Database::execute('UPDATE `PendingCheckout` SET checkoutMeta = :m WHERE referenceNumber = :r', [':m' => json_encode($meta), ':r' => $referenceNumber]);
                }

                // Set recovery email and phone on Google account
                $recoveryEmail = $meta['recoveryEmail'] ?? '';
                $rawPhone = preg_replace('/\D/', '', $checkout['customerPhone'] ?? '');
                $recoveryPhone = $rawPhone ? (str_starts_with($rawPhone, '91') && strlen($rawPhone) > 10 ? '+' . $rawPhone : '+91' . $rawPhone) : null;
                if ($recoveryEmail || $recoveryPhone) {
                    GoogleWorkspaceService::updateRecovery($username, $recoveryEmail ?: null, $recoveryPhone);
                }

                // Send welcome email
                self::sendWelcomeEmail(
                    toEmail:      $checkout['customerEmail'],
                    toName:       $checkout['customerName'],
                    wsEmail:      $username,
                    tempPassword: $tempPassword,
                    planName:     $plan['name'] ?? '',
                    renewalDate:  $renewalDate,
                    billingPeriod:$billingPeriod,
                    usedChosenPassword: $chosenPw !== null
                );

                Logger::info("[ZohoWebhook] Google account created and welcome email sent → {$username}");
            } catch (Throwable $ge) {
                Logger::error('[ZohoWebhook] Google provisioning failed (non-fatal): ' . $ge->getMessage());
            }

            // Prepare shared Zoho Flow details (consistent customer name, pricing, discount, series)
            $invPlan = $checkout['planId']
                ? Database::queryOne('SELECT * FROM `Plan` WHERE id = :id', [':id' => $checkout['planId']])
                : [];
            $invPlanStorageGB = (int) ($invPlan['storageGB'] ?? 0);
            $invPlanName   = ZohoFlowHelper::formatPlanNameWithStorage(
                (string) ($checkout['planName'] ?? ($invPlan['name'] ?? '')),
                $invPlanStorageGB
            );
            $billingPeriod = strtolower((string) ($checkout['billingPeriod'] ?? 'yearly'));
            if ($billingPeriod === 'monthly') {
                $invPlanRate = (float) ($invPlan['priceMonthlyINR'] ?? $invPlan['priceINR'] ?? 0);
            } elseif ($billingPeriod === 'quarterly') {
                $rawQ = (float) ($invPlan['priceQuarterlyINR'] ?? 0);
                if ($rawQ > 0) {
                    $invPlanRate = $rawQ;
                } else {
                    $monthly     = (float) ($invPlan['priceMonthlyINR'] ?? 0);
                    $invPlanRate = $monthly > 0 ? round($monthly * 3 * 0.9, 2) : 0;
                }
            } else {
                $invPlanRate = (float) ($invPlan['priceYearlyINR'] ?? $invPlan['priceINR'] ?? 0);
            }

            $invDiscountPct = (float) ($meta['discountPercent'] ?? 0);
            $invDiscountAmt = $invPlanRate > 0 ? round($invPlanRate * $invDiscountPct, 2) : 0.0;
            $invBase        = (float) $checkout['amount'];
            $invEmail       = SalesEntryService::resolveBillingEmail([
                $meta['recoveryEmail'] ?? '',
                $checkout['customerEmail'] ?? '',
                $username ?? '',
            ]);
            $metaFullName   = trim(($meta['firstName'] ?? '') . ' ' . ($meta['lastName'] ?? ''));
            $resolvedCustomerName = ZohoFlowHelper::resolveCustomerName(
                [$metaFullName, (string) ($checkout['customerName'] ?? ''), $name ?? ''],
                $invEmail
            );
            if ($invBase <= 0) {
                Logger::info("[ZohoWebhook] Skipped GST invoice & Zoho Books/Creator sync for ₹0 free/100%-promo orderId={$orderId}");
            } else {
            $targetInvoiceNo = (
                (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED)
                || (defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED)
            ) ? ZohoBooksService::allocateNextInvNumber() : '';

            $billingAddr = $meta['billingAddress'] ?? [];
            if (!is_array($billingAddr)) $billingAddr = [];

            // Step 1 & 2: Zoho Creator (Companies -> Customers -> Sales_Entries)
            $salesEntry = null;
            try {
                $salesEntry = SalesEntryService::syncForOrder($orderId, [
                    'userId'          => $userId,
                    'planName'        => $invPlanName,
                    'customerEmail'   => $invEmail,
                    'customerName'    => $resolvedCustomerName,
                    'customerPhone'   => (string) ($checkout['customerPhone'] ?? ''),
                    'companyName'     => (string) ($meta['companyName'] ?? ''),
                    'gstNumber'       => (string) ($meta['gstNumber'] ?? ''),
                    'billingAddress'  => $billingAddr,
                    'planRate'        => $invPlanRate,
                    'discountPercent' => $invDiscountPct,
                    'discountAmount'  => $invDiscountAmt,
                    'invoiceNumber'   => $targetInvoiceNo,
                    'paymentId'       => $referenceNumber,
                    'amount'          => $invBase,
                ]);
                if (!empty($salesEntry['entryNumber']) && str_starts_with((string) $salesEntry['entryNumber'], 'INV-')) {
                    $targetInvoiceNo = (string) $salesEntry['entryNumber'];
                }
                Logger::info(
                    '[ZohoWebhook] SalesEntry '
                    . ($salesEntry['entryNumber'] ?? '')
                    . ' synced for orderId='
                    . $orderId
                    . ' (creatorRecordId='
                    . ($salesEntry['creatorRecordId'] ?? '')
                    . ')'
                );
            } catch (Throwable $seErr) {
                Logger::error("[ZohoWebhook] Failed to create SalesEntry for orderId={$orderId}: " . $seErr->getMessage());
            }

            $creatorRequired = defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED;
            $salesEntryReady = is_array($salesEntry)
                && ($salesEntry['status'] ?? '') !== 'CREATOR_FAILED'
                && $targetInvoiceNo !== ''
                && str_starts_with($targetInvoiceNo, 'INV-')
                && (!$creatorRequired || !SalesEntryService::isSimulatedCreatorId($salesEntry['creatorRecordId'] ?? null));

            // Step 3: Zoho Books invoice (only when live sync is enabled AND SalesEntry + INV-* succeeded)
            if (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED) {
                if (!$salesEntryReady) {
                    Logger::error("[ZohoWebhook] Skipped Zoho Books invoice for orderId={$orderId}: SalesEntry with valid INV-* invoice number is required first.");
                } else {
                try {
                    $seDetails       = !empty($salesEntry['details']) ? (json_decode((string) $salesEntry['details'], true) ?: []) : [];
                    $booksCustomerId = (string) ($seDetails['booksCustomerId'] ?? '');

                    $invoiceResult = ZohoBooksService::createAndSendInvoice([
                        'planName'        => $invPlanName,
                        'storageGB'       => $invPlanStorageGB,
                        'username'        => $meta['username'] ?? '',
                        'customerName'    => $resolvedCustomerName,
                        'customerEmail'   => $invEmail,
                        'customerPhone'   => $checkout['customerPhone'] ?? '',
                        'companyName'     => $meta['companyName']   ?? '',
                        'gstNumber'       => $meta['gstNumber']     ?? '',
                        'billingAddress'  => $billingAddr,
                        'booksCustomerId' => $booksCustomerId,
                        'billingPeriod'   => $billingPeriod,
                        'activationDate'  => $now,
                        'renewalDate'     => $renewalDate,
                        'planRate'        => $invPlanRate,
                        'discountPercent' => $invDiscountPct,
                        'discountAmount'  => $invDiscountAmt,
                        'baseAmount'      => $invBase,
                        'invoiceNumber'   => $targetInvoiceNo,
                        'referenceNumber' => $referenceNumber,
                        'paymentId'       => ($zohoPaymentId !== '' ? $zohoPaymentId : $referenceNumber),
                        'markPaid'        => true,
                        'orderId'         => $orderId,
                    ]);

                    $zohoInvNumber = $invoiceResult['invoice_number'] ?? '';
                    $zohoInvId     = $invoiceResult['invoice_id'] ?? '';
                    if ($zohoInvNumber) {
                        $invBaseNet = round($invBase / 1.18, 2);
                        $invGstAmt  = round($invBase - $invBaseNet, 2);
                        $invDisc    = ZohoFlowHelper::resolveInvoiceDiscountFields(
                            $invPlanName,
                            $invBaseNet,
                            $invDiscountPct,
                            $invDiscountAmt,
                            $invPlanRate,
                            $billingPeriod
                        );
                        $invPayNote = 'Payment ID: ' . ($zohoPaymentId !== '' ? $zohoPaymentId : $referenceNumber);
                        Database::insert(
                            "INSERT INTO `invoices`
                             (userId, orderId, invoiceNumber, invoiceDate, renewalDate,
                              planName, baseAmount, gstAmount, totalAmount,
                              discountPercent, rate, discountAmount, taxRate,
                              currency, status, source, notes, createdAt, updatedAt)
                             VALUES
                             (:uid, :oid, :num, :idate, :rdate,
                              :plan, :base, :gst, :total,
                              :dp, :rate, :da, 18.0,
                              'INR', 'PAID', 'SYSTEM', :notes, :now1, :now2)",
                            [
                                ':uid'   => $userId,
                                ':oid'   => $orderId,
                                ':num'   => $zohoInvNumber,
                                ':idate' => date('Y-m-d'),
                                ':rdate' => date('Y-m-d', strtotime($renewalDate)),
                                ':plan'  => $invPlanName,
                                ':base'  => $invBaseNet,
                                ':gst'   => $invGstAmt,
                                ':total' => $invBase,
                                ':dp'    => $invDisc['discountPercent'],
                                ':rate'  => $invDisc['rate'],
                                ':da'    => $invDisc['discountAmount'],
                                ':notes' => $invPayNote,
                                ':now1'  => $now,
                                ':now2'  => $now,
                            ]
                        );
                        SalesEntryService::linkBooksInvoice($orderId, $zohoInvNumber, $zohoInvId);
                        Logger::info("[ZohoWebhook] Invoice {$zohoInvNumber} stored locally for orderId={$orderId}");
                    }
                } catch (Throwable $ie) {
                    Logger::error("[ZohoWebhook] Invoice creation failed (non-fatal) orderId={$orderId} ref={$referenceNumber}: " . $ie->getMessage());
                }
                }
            } else {
                Logger::info("[ZohoWebhook] Test mode active: skipped direct Zoho Books invoice generation for orderId={$orderId}");
            }
            }

        } catch (Throwable $e) {
            Database::rollback();
            // Mark as failed so it can be retried
            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'FAILED\', updatedAt=:now WHERE referenceNumber=:ref',
                [':now' => $now, ':ref' => $referenceNumber]
            );
            Logger::error('[ZohoWebhook] handlePaymentSucceeded failed: ' . $e->getMessage());
        }
    }

    // ── Private: Welcome Email ────────────────────────────────────────────────

    private function sendWelcomeEmail(
        string $toEmail,
        string $toName,
        string $wsEmail,
        string $tempPassword,
        string $planName,
        string $renewalDate,
        string $billingPeriod,
        bool   $usedChosenPassword = false
    ): void {
        $firstName    = explode(' ', trim($toName))[0] ?: 'there';
        $renewalLabel = $billingPeriod === 'MONTHLY' ? 'Monthly' : 'Annual';
        $renewalShow  = date('d M Y', strtotime($renewalDate . ' -1 day'));
        $domain       = APP_DOMAIN;
        $siteUrl      = SITE_URL;
        $dashUrl      = SITE_URL . '/user/dashboard';
        $subject      = "Your {$domain} account is ready - Login Details Inside";
        $pwLabel      = $usedChosenPassword ? 'Password' : 'Temporary Password';
        $pwDisplay    = $usedChosenPassword ? 'Use the password you set during signup' : htmlspecialchars($tempPassword);
        $pwNoteHtml   = $usedChosenPassword
            ? "<p style='font-size:13px;color:#059669;margin:0 0 24px;'>Use your signup password to sign in to Google Drive, Photos, Gmail, and the WebMyDrive Portal.</p>"
            : "<p style='font-size:13px;color:#ef4444;margin:0 0 24px;'>You will be asked to set a new password on your first login.</p>";

        $htmlBody = "<!DOCTYPE html><html><body style='font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#333;'>
<div style='background:#4a90e2;padding:24px 32px;border-radius:8px 8px 0 0;'>
  <h1 style='color:#fff;margin:0;font-size:22px;'>Congratulations, {$firstName}!</h1>
  <p style='color:#dbeafe;margin:6px 0 0;font-size:14px;'>Your {$domain} account is now active.</p>
</div>
<div style='background:#fff;border:1px solid #e2e8f0;border-top:none;padding:32px;border-radius:0 0 8px 8px;'>

  <h2 style='font-size:15px;color:#1e293b;margin:0 0 16px;'>Your Login Details</h2>
  <table style='width:100%;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:16px;border-spacing:0;margin-bottom:24px;'>
    <tr><td style='padding:6px 12px;color:#64748b;font-size:13px;width:140px;'>Login Email</td><td style='padding:6px 12px;font-weight:bold;font-size:13px;color:#0f172a;'>{$wsEmail}</td></tr>
    <tr><td style='padding:6px 12px;color:#64748b;font-size:13px;'>{$pwLabel}</td><td style='padding:6px 12px;font-weight:bold;font-size:13px;color:#0f172a;font-family:monospace;letter-spacing:0.5px;'>{$pwDisplay}</td></tr>
  </table>
  {$pwNoteHtml}

  <h2 style='font-size:15px;color:#1e293b;margin:0 0 12px;'>Access Your Services</h2>
  <table style='width:100%;border-spacing:0 8px;margin-bottom:24px;'>
    <tr><td><a href='https://mail.google.com' style='display:block;padding:12px 16px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;text-decoration:none;color:#dc2626;font-size:13px;font-weight:600;'>Gmail &rarr;</a></td></tr>
    <tr><td><a href='https://drive.google.com' style='display:block;padding:12px 16px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;text-decoration:none;color:#2563eb;font-size:13px;font-weight:600;'>Google Drive &rarr;</a></td></tr>
    <tr><td><a href='https://photos.google.com' style='display:block;padding:12px 16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;text-decoration:none;color:#16a34a;font-size:13px;font-weight:600;'>Google Photos &rarr;</a></td></tr>
    <tr><td><a href='{$dashUrl}' style='display:block;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;text-decoration:none;color:#475569;font-size:13px;font-weight:600;'>Portal Dashboard &rarr;</a></td></tr>
  </table>

  <h2 style='font-size:15px;color:#1e293b;margin:0 0 12px;'>Subscription Details</h2>
  <table style='width:100%;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:16px;border-spacing:0;margin-bottom:24px;'>
    <tr><td style='padding:6px 12px;color:#64748b;font-size:13px;width:140px;'>Plan</td><td style='padding:6px 12px;font-size:13px;color:#0f172a;'>{$planName}</td></tr>
    <tr><td style='padding:6px 12px;color:#64748b;font-size:13px;'>Billing</td><td style='padding:6px 12px;font-size:13px;color:#0f172a;'>{$renewalLabel}</td></tr>
    <tr><td style='padding:6px 12px;color:#64748b;font-size:13px;'>Next Renewal</td><td style='padding:6px 12px;font-size:13px;color:#0f172a;'>{$renewalShow}</td></tr>
  </table>

  <p style='font-size:12px;color:#94a3b8;text-align:center;margin:0;'>Need help? Reply to this email or visit <a href='{$siteUrl}' style='color:#4a90e2;'>{$domain}</a><br>Team {$domain}</p>
</div>
</body></html>";

        $pwPlainLine = $usedChosenPassword
            ? "PASSWORD:           Use the password you set during signup\n\n"
            : "TEMP PASSWORD:      {$tempPassword}\n\nYou will be asked to set a new password on your first login.\n\n";
        $plainBody = "Hi {$firstName},\n\nCongratulations! Your {$domain} account is now active.\n\n"
            . "LOGIN EMAIL:        {$wsEmail}\n"
            . $pwPlainLine
            . "SERVICES:\n"
            . "  Gmail:         https://mail.google.com\n"
            . "  Google Drive:  https://drive.google.com\n"
            . "  Google Photos: https://photos.google.com\n"
            . "  Portal:        {$dashUrl}\n\n"
            . "PLAN: {$planName} | {$renewalLabel} | Renewal: {$renewalShow}\n\n"
            . "Team {$domain} | support@{$domain}";

        $sent = EmailService::send($toEmail, $subject, $htmlBody, $plainBody);
        if ($sent) {
            Logger::info("[WelcomeEmail] Sent to {$toEmail}");
        } else {
            Logger::error("[WelcomeEmail] FAILED to send to {$toEmail}");
        }
    }

    // ── Public: Reactivation Info (public, token-authenticated) ──────────────

    public function getReactivationInfo(Request $req): void
    {
        $token = trim($_GET['token'] ?? '');
        if (!$token) Response::error('Token required', 400);

        $link = Database::queryOne(
            "SELECT sl.*, u.name, u.email, u.deletedAt
             FROM `SecurityLink` sl
             JOIN `User` u ON u.id = sl.userId
             WHERE sl.token = :tok AND sl.type = 'REACTIVATION' AND sl.status = 'ACTIVE'",
            [':tok' => $token]
        );

        if (!$link)                              Response::error('Invalid or expired link', 404);
        if (strtotime($link['expiresAt']) < time()) Response::error('This reactivation link has expired', 410);

        // Get current plan info
        $ws = Database::queryOne(
            'SELECT w.planId, p.name AS planName, p.priceINR, p.price
             FROM `Workspace` w LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE w.userId = :uid ORDER BY w.createdAt DESC LIMIT 1',
            [':uid' => $link['userId']]
        );

        $basePrice   = (float)($ws['priceINR'] ?? $ws['price'] ?? 0);
        $gstAmount   = round($basePrice * 0.18, 2);
        $totalAmount = round($basePrice + $gstAmount, 2);

        $daysLeft    = max(0, ceil((strtotime($link['expiresAt']) - time()) / 86400));

        Response::json([
            'name'       => $link['name'] ?? explode('@', $link['email'])[0],
            'email'      => $link['email'],
            'planName'   => $ws['planName'] ?? 'Unknown',
            'baseAmount' => $basePrice,
            'gstAmount'  => $gstAmount,
            'total'      => $totalAmount,
            'daysLeft'   => $daysLeft,
            'tokenId'    => (int)$link['id'],
            'userId'     => (int)$link['userId'],
        ]);
    }

    // ── Public: Create Reactivation Payment Session ───────────────────────────

    public function createReactivationSession(Request $req): void
    {
        $token = trim($req->body['token'] ?? '');
        if (!$token) Response::error('Token required', 400);

        $link = Database::queryOne(
            "SELECT sl.*, u.name, u.email
             FROM `SecurityLink` sl JOIN `User` u ON u.id = sl.userId
             WHERE sl.token = :tok AND sl.type = 'REACTIVATION' AND sl.status = 'ACTIVE'",
            [':tok' => $token]
        );
        if (!$link || strtotime($link['expiresAt']) < time())
            Response::error('Invalid or expired token', 404);

        $ws = Database::queryOne(
            'SELECT w.planId, p.name AS planName, p.priceINR, p.price
             FROM `Workspace` w LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE w.userId = :uid ORDER BY w.createdAt DESC LIMIT 1',
            [':uid' => $link['userId']]
        );

        $basePrice   = (float)($ws['priceINR'] ?? $ws['price'] ?? 0);
        $totalAmount = round($basePrice * 1.18, 2);

        $referenceNumber = 'WMD-REACT-' . strtoupper(bin2hex(random_bytes(6)));
        $now             = date('Y-m-d H:i:s');

        $checkoutMeta = json_encode([
            'type'    => 'REACTIVATION',
            'userId'  => (int)$link['userId'],
            'tokenId' => (int)$link['id'],
            'planId'  => (int)($ws['planId'] ?? 0),
        ]);

        Database::insert(
            'INSERT INTO `PendingCheckout`
             (referenceNumber, planId, amount, billingPeriod, customerEmail, customerName, customerPhone, checkoutMeta, status, createdAt, updatedAt)
             VALUES (:ref, :planId, :amount, \'monthly\', :email, :name, \'\', :meta, \'PENDING\', :now1, :now2)',
            [
                ':ref'    => $referenceNumber,
                ':planId' => (int)($ws['planId'] ?? 0),
                ':amount' => $totalAmount,
                ':email'  => $link['email'],
                ':name'   => $link['name'] ?? '',
                ':meta'   => $checkoutMeta,
                ':now1'   => $now,
                ':now2'   => $now,
            ]
        );

        $description = 'WebMyDrive Reactivation — ' . ($ws['planName'] ?? 'Plan');
        $session     = ZohoPaymentService::createSession(max(1.0, $totalAmount), $referenceNumber, $description);

        // Store session ID for fallback polling
        $paymentsSessionId = $session['payments_session_id'] ?? '';
        if ($paymentsSessionId) {
            $metaArr = json_decode($checkoutMeta, true);
            $metaArr['paymentsSessionId'] = $paymentsSessionId;
            Database::execute(
                'UPDATE `PendingCheckout` SET checkoutMeta=:meta WHERE referenceNumber=:ref',
                [':meta' => json_encode($metaArr), ':ref' => $referenceNumber]
            );
        }

        AuditService::log('REACTIVATION_SESSION_CREATED', (int)$link['userId'], $req->ip, [
            'referenceNumber' => $referenceNumber,
            'amount'          => $totalAmount,
        ]);

        Response::json([
            'account_id'         => ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'            => ZOHO_PAYMENTS_API_KEY ?? '',
            'payments_session_id'=> $paymentsSessionId,
            'amount'             => $totalAmount,
            'referenceNumber'    => $referenceNumber,
        ]);
    }

    // ── Private: Reactivation Payment Succeeded ───────────────────────────────

    private function handleReactivationPaymentSucceeded(array $payload, array $meta): void
    {
        $payment         = $payload['event_object']['payment'] ?? [];
        $referenceNumber = $payment['reference_number'] ?? '';
        $zohoPaymentId   = $payment['payment_id']       ?? '';
        $paidAmount      = (float)($payment['amount']   ?? 0);

        $checkout = Database::queryOne(
            'SELECT * FROM `PendingCheckout` WHERE referenceNumber = :ref',
            [':ref' => $referenceNumber]
        );
        if (!$checkout || $checkout['status'] === 'COMPLETED') return;

        $userId  = (int)($meta['userId']  ?? 0);
        $tokenId = (int)($meta['tokenId'] ?? 0);
        $planId  = (int)($meta['planId']  ?? $checkout['planId'] ?? 0);
        $now     = date('Y-m-d H:i:s');
        $renewal = date('Y-m-d H:i:s', strtotime('+1 month'));

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) { Logger::error("[Reactivation] User {$userId} not found"); return; }

        Database::beginTransaction();
        try {
            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'PROCESSING\', zohoPaymentId=:zpid, updatedAt=:now WHERE referenceNumber=:ref',
                [':zpid' => $zohoPaymentId, ':now' => $now, ':ref' => $referenceNumber]
            );

            // Restore portal account
            Database::execute(
                'UPDATE `User` SET isDisabled=0, deletedAt=NULL, scheduledGwsDeleteAt=NULL, updatedAt=:now WHERE id=:id',
                [':now' => $now, ':id' => $userId]
            );

            // Restore workspace + extend renewal
            Database::execute(
                "UPDATE `Workspace` SET status='ACTIVE', planId=:pid, renewalDate=:renewal, updatedAt=:now WHERE userId=:uid",
                [':pid' => $planId, ':renewal' => $renewal, ':now' => $now, ':uid' => $userId]
            );

            // Create order record
            $orderId = Database::insert(
                'INSERT INTO `Order` (userId, planId, amount, currency, status, paymentId, gatewayTxId, createdAt, updatedAt)
                 VALUES (:uid, :pid, :amt, \'INR\', \'PAID\', :payId, :ref, :now1, :now2)',
                [':uid' => $userId, ':pid' => $planId,
                 ':amt' => $paidAmount ?: (float)$checkout['amount'],
                 ':payId' => $zohoPaymentId, ':ref' => $referenceNumber,
                 ':now1' => $now, ':now2' => $now]
            );

            // Mark SecurityLink token as used
            if ($tokenId) {
                Database::execute(
                    "UPDATE `SecurityLink` SET status='USED', usedAt=:now WHERE id=:id",
                    [':now' => $now, ':id' => $tokenId]
                );
            }

            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'COMPLETED\', createdUserId=:uid, updatedAt=:now WHERE referenceNumber=:ref',
                [':uid' => $userId, ':now' => $now, ':ref' => $referenceNumber]
            );

            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'FAILED\', updatedAt=:now WHERE referenceNumber=:ref',
                [':now' => $now, ':ref' => $referenceNumber]
            );
            Logger::error('[Reactivation] handleReactivationPaymentSucceeded failed: ' . $e->getMessage());
            return;
        }

        // Unsuspend GWS (non-fatal)
        GoogleWorkspaceService::unsuspendUser($user['email']);

        // Confirmation email
        $name    = $user['name'] ?? explode('@', $user['email'])[0];
        $subject = "Your WebMyDrive account has been reactivated";
        $body    = "Hi {$name},\r\n\r\n"
                 . "Great news — your WebMyDrive account has been successfully reactivated.\r\n\r\n"
                 . "Your Google Workspace login: {$user['email']}\r\n"
                 . "Next renewal: " . date('d M Y', strtotime($renewal)) . "\r\n\r\n"
                 . "Login at: " . SITE_URL . "\r\n\r\n"
                 . "WebMyDrive Team\r\nsupport@webmydrive.com";
        $headers = "From: WebMyDrive <support@webmydrive.com>\r\nReply-To: support@webmydrive.com\r\nX-Mailer: PHP/" . PHP_VERSION;
        @mail($user['email'], $subject, $body, $headers);

        AuditService::log('[Payment] REACTIVATION_COMPLETE', $userId, null, [
            'referenceNumber' => $referenceNumber,
            'orderId'         => $orderId,
            'amount'          => $paidAmount,
        ]);

        Logger::info("[Reactivation] Account restored for userId={$userId} ref={$referenceNumber}");
    }

    // ── Private: Payment Failed ───────────────────────────────────────────────

    private function handlePaymentFailed(array $payload): void
    {
        $payment         = $payload['event_object']['payment'] ?? [];
        $referenceNumber = $payment['reference_number'] ?? '';

        if (!$referenceNumber) return;

        $now = date('Y-m-d H:i:s');
        Database::execute(
            'UPDATE `PendingCheckout` SET status=\'FAILED\', updatedAt=:now WHERE referenceNumber=:ref AND status=\'PENDING\'',
            [':now' => $now, ':ref' => $referenceNumber]
        );

        Logger::info("[ZohoWebhook] Payment failed for ref={$referenceNumber}");
    }

    // ── Public: 1-Click Renewal Details (Signed link — no login needed) ────────
    public function getRenewalDetails(Request $req): void
    {
        $userId = (int)($req->query['user'] ?? $req->query['userId'] ?? 0);
        $sig    = trim((string)($req->query['sig'] ?? ''));
        $promo  = strtoupper(trim((string)($req->query['promo'] ?? $req->query['promoCode'] ?? '')));

        if (!$userId || !$sig) {
            Response::error('User ID and security signature are required', 400);
        }

        $user = Database::queryOne(
            "SELECT u.id, u.name, u.email, u.phone, u.recoveryEmail, u.recoveryPhone,
                    u.storageUsed, u.storageLimit, u.sharedDrivesStorage,
                    w.id AS workspaceId, w.renewalDate, w.billingPeriod, w.planId,
                    p.id AS currentPlanId, p.name AS planName, p.storageGB, p.priceINR, p.price,
                    p.priceYearlyINR, p.priceMonthlyINR
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.id = :id AND u.deletedAt IS NULL",
            [':id' => $userId]
        );

        if (!$user) {
            Response::error('User account not found', 404);
        }

        $expectedSig = hash_hmac('sha256', "renew:{$user['id']}:{$user['email']}", JWT_SECRET);
        if (!hash_equals($expectedSig, $sig)) {
            Response::error('Invalid or expired renewal link signature', 403);
        }

        $billingPeriod = strtolower((string)($user['billingPeriod'] ?: 'yearly'));
        $resolved      = RenewalPricingService::resolveForUser($user, $billingPeriod);
        $planName      = $resolved['planName'];
        $planGb        = $resolved['storageGB'];
        $basePrice     = $resolved['basePrice'];

        $discountPercent = 0.0;
        if ($promo !== '') {
            $promoRow = Database::queryOne(
                'SELECT discountPercent FROM `PromoCode`
                 WHERE code = :code AND LOWER(status) = \'active\'
                   AND (expiresAt IS NULL OR expiresAt > NOW())
                   AND (usesLimit IS NULL OR usesCount < usesLimit)
                 LIMIT 1',
                [':code' => $promo]
            );
            if ($promoRow) {
                $discountPercent = (float)$promoRow['discountPercent'] / 100;
            }
        }

        $discountedBase = round($basePrice * (1 - $discountPercent), 2);
        $gstAmount      = round($discountedBase * 0.18, 2);
        $totalAmount    = round($discountedBase + $gstAmount, 2);

        $baseTs = (!empty($user['renewalDate']) && strtotime($user['renewalDate']) > time())
            ? strtotime($user['renewalDate'])
            : time();

        if ($billingPeriod === 'monthly') {
            $newRenewalDate = date('Y-m-d H:i:s', strtotime('+1 month', $baseTs));
        } elseif ($billingPeriod === 'quarterly') {
            $newRenewalDate = date('Y-m-d H:i:s', strtotime('+3 months', $baseTs));
        } else {
            $newRenewalDate = date('Y-m-d H:i:s', strtotime('+1 year', $baseTs));
        }

        $daysLeft = null;
        if (!empty($user['renewalDate'])) {
            $daysLeft = (int)ceil((strtotime($user['renewalDate']) - time()) / 86400);
        }

        Response::json([
            'userId'             => (int)$user['id'],
            'name'               => $user['name'] ?: explode('@', $user['email'])[0],
            'email'              => $user['email'],
            'phone'              => $user['phone'] ?? $user['recoveryPhone'] ?? '',
            'planId'             => $resolved['planId'],
            'planName'           => $planName,
            'storageGB'          => $planGb,
            'storageUsed'        => $resolved['storageUsed'],
            'storageLabel'       => $resolved['storageLabel'],
            'storageLimit'       => (int)($user['storageLimit'] ?? $resolved['storageLimitBytes']),
            'isUpgraded'         => $resolved['isUpgraded'],
            'previousPlanName'   => $resolved['previousPlanName'],
            'previousStorageGB'  => $resolved['previousStorageGB'],
            'currentRenewalDate' => $user['renewalDate'],
            'newRenewalDate'     => $newRenewalDate,
            'daysLeft'           => $daysLeft,
            'billingPeriod'      => $billingPeriod,
            'baseAmount'         => $basePrice,
            'discountPercent'    => $discountPercent * 100,
            'discountedBase'     => $discountedBase,
            'gstAmount'          => $gstAmount,
            'total'              => $totalAmount,
            'promoCode'          => $promo,
        ]);
    }

    // ── Public: Create Renewal Payment Session (1-Click Renewal) ───────────────
    public function createRenewalSession(Request $req): void
    {
        $userId = (int)($req->body['user'] ?? $req->body['userId'] ?? 0);
        $sig    = trim((string)($req->body['sig'] ?? ''));
        $promo  = strtoupper(trim((string)($req->body['promo'] ?? $req->body['promoCode'] ?? '')));
        $phone  = trim((string)($req->body['phone'] ?? ''));

        if (!$userId || !$sig) {
            Response::error('User ID and security signature are required', 400);
        }

        $user = Database::queryOne(
            "SELECT u.id, u.name, u.email, u.phone, u.recoveryEmail, u.recoveryPhone,
                    u.storageUsed, u.storageLimit, u.sharedDrivesStorage,
                    w.id AS workspaceId, w.renewalDate, w.billingPeriod, w.planId,
                    p.id AS currentPlanId, p.name AS planName, p.storageGB, p.priceINR, p.price,
                    p.priceYearlyINR, p.priceMonthlyINR
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY createdAt DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.id = :id AND u.deletedAt IS NULL",
            [':id' => $userId]
        );

        if (!$user) {
            Response::error('User account not found', 404);
        }

        $expectedSig = hash_hmac('sha256', "renew:{$user['id']}:{$user['email']}", JWT_SECRET);
        if (!hash_equals($expectedSig, $sig)) {
            Response::error('Invalid or expired renewal link signature', 403);
        }

        $billingPeriod = strtolower((string)($user['billingPeriod'] ?: 'yearly'));
        $resolved      = RenewalPricingService::resolveForUser($user, $billingPeriod);
        $planId        = $resolved['planId'];
        $planName      = $resolved['planName'];
        $basePrice     = $resolved['basePrice'];

        $discountPercent = 0.0;
        if ($promo !== '') {
            $promoRow = Database::queryOne(
                'SELECT discountPercent FROM `PromoCode`
                 WHERE code = :code AND LOWER(status) = \'active\'
                   AND (expiresAt IS NULL OR expiresAt > NOW())
                   AND (usesLimit IS NULL OR usesCount < usesLimit)
                 LIMIT 1',
                [':code' => $promo]
            );
            if ($promoRow) {
                $discountPercent = (float)$promoRow['discountPercent'] / 100;
            }
        }

        $discountedBase = round($basePrice * (1 - $discountPercent), 2);
        $gstAmount      = round($discountedBase * 0.18, 2);
        $totalAmount    = round($discountedBase + $gstAmount, 2);

        $referenceNumber = 'WMD-REN-' . strtoupper(bin2hex(random_bytes(6)));
        $now             = date('Y-m-d H:i:s');
        $customerPhone   = $phone ?: ($user['phone'] ?? $user['recoveryPhone'] ?? '');

        $checkoutMeta = json_encode([
            'type'              => 'RENEWAL',
            'userId'            => (int)$user['id'],
            'planId'            => $planId,
            'planName'          => $planName,
            'storageGB'         => $resolved['storageGB'],
            'storageLimitBytes' => $resolved['storageLimitBytes'],
            'storageUsed'       => $resolved['storageUsed'],
            'isUpgraded'        => $resolved['isUpgraded'],
            'previousPlanId'    => $resolved['previousPlanId'],
            'previousPlanName'  => $resolved['previousPlanName'],
            'billingPeriod'     => $billingPeriod,
            'discountPercent'   => $discountPercent,
            'promoCode'         => $promo ?: null,
            'recoveryEmail'     => $user['recoveryEmail'] ?? '',
        ]);

        Database::insert(
            'INSERT INTO `PendingCheckout`
             (referenceNumber, planId, amount, billingPeriod, customerEmail, customerName, customerPhone, promoCode, checkoutMeta, status, createdAt, updatedAt)
             VALUES (:ref, :planId, :amount, :bp, :email, :name, :phone, :promo, :meta, \'PENDING\', :now1, :now2)',
            [
                ':ref'     => $referenceNumber,
                ':planId'  => $planId,
                ':amount'  => $totalAmount,
                ':bp'      => $billingPeriod,
                ':email'   => $user['email'],
                ':name'    => $user['name'] ?: '',
                ':phone'   => $customerPhone,
                ':promo'   => $promo ?: null,
                ':meta'    => $checkoutMeta,
                ':now1'    => $now,
                ':now2'    => $now,
            ]
        );

        $zohoBypass = strtolower((string) env('ZOHO_BYPASS', 'false')) === 'true';
        if ($zohoBypass) {
            $paymentsSessionId = 'mock_session';
        } else {
            $description = "WebMyDrive Renewal — {$planName}";
            $session     = ZohoPaymentService::createSession(max(1.0, $totalAmount), $referenceNumber, $description);
            $paymentsSessionId = $session['payments_session_id'] ?? '';
            if ($paymentsSessionId) {
                $metaArr = json_decode($checkoutMeta, true);
                $metaArr['paymentsSessionId'] = $paymentsSessionId;
                Database::execute(
                    'UPDATE `PendingCheckout` SET checkoutMeta=:meta WHERE referenceNumber=:ref',
                    [':meta' => json_encode($metaArr), ':ref' => $referenceNumber]
                );
            }
        }

        AuditService::log('RENEWAL_SESSION_CREATED', (int)$user['id'], $req->ip, [
            'referenceNumber' => $referenceNumber,
            'amount'          => $totalAmount,
            'promoCode'       => $promo,
        ]);

        Response::json([
            'account_id'          => $zohoBypass ? 'mock_account' : ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'             => $zohoBypass ? 'mock_api_key' : (ZOHO_PAYMENTS_API_KEY ?? ''),
            'payments_session_id' => $paymentsSessionId,
            'amount'              => $totalAmount,
            'referenceNumber'     => $referenceNumber,
        ]);
    }

    // ── Private: Renewal Payment Succeeded ────────────────────────────────────
    private function handleRenewalPaymentSucceeded(array $payload, array $meta): void
    {
        $payment         = $payload['event_object']['payment'] ?? [];
        $referenceNumber = $payment['reference_number'] ?? '';
        $zohoPaymentId   = $payment['payment_id']       ?? '';
        $paidAmount      = (float)($payment['amount']   ?? 0);

        $checkout = Database::queryOne(
            'SELECT * FROM `PendingCheckout` WHERE referenceNumber = :ref',
            [':ref' => $referenceNumber]
        );
        if (!$checkout || $checkout['status'] === 'COMPLETED') return;

        $userId = (int)($meta['userId'] ?? 0);
        $planId = (int)($meta['planId'] ?? $checkout['planId'] ?? 0);
        $now    = date('Y-m-d H:i:s');

        $user = Database::queryOne('SELECT * FROM `User` WHERE id = :id', [':id' => $userId]);
        if (!$user) { Logger::error("[Renewal] User {$userId} not found"); return; }

        $ws = Database::queryOne('SELECT id, renewalDate FROM `Workspace` WHERE userId = :uid ORDER BY createdAt DESC LIMIT 1', [':uid' => $userId]);

        $baseTs = ($ws && !empty($ws['renewalDate']) && strtotime($ws['renewalDate']) > time())
            ? strtotime($ws['renewalDate'])
            : time();

        $billingPeriod = strtolower((string)($meta['billingPeriod'] ?? $checkout['billingPeriod'] ?? 'yearly'));
        if ($billingPeriod === 'monthly') {
            $newRenewalDate = date('Y-m-d H:i:s', strtotime('+1 month', $baseTs));
        } elseif ($billingPeriod === 'quarterly') {
            $newRenewalDate = date('Y-m-d H:i:s', strtotime('+3 months', $baseTs));
        } else {
            $newRenewalDate = date('Y-m-d H:i:s', strtotime('+1 year', $baseTs));
        }

        Database::beginTransaction();
        try {
            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'PROCESSING\', zohoPaymentId=:zpid, updatedAt=:now WHERE referenceNumber=:ref',
                [':zpid' => $zohoPaymentId, ':now' => $now, ':ref' => $referenceNumber]
            );

            // Re-enable user in case account was suspended/disabled, and sync storageLimit when upgraded
            $newStorageLimit = (int)($meta['storageLimitBytes'] ?? 0);
            if ($newStorageLimit > 0 && !empty($meta['isUpgraded'])) {
                Database::execute(
                    'UPDATE `User` SET isDisabled=0, scheduledGwsDeleteAt=NULL, storageLimit=GREATEST(COALESCE(storageLimit, 0), :slim), updatedAt=:now WHERE id=:id',
                    [':slim' => $newStorageLimit, ':now' => $now, ':id' => $userId]
                );
            } else {
                Database::execute(
                    'UPDATE `User` SET isDisabled=0, scheduledGwsDeleteAt=NULL, updatedAt=:now WHERE id=:id',
                    [':now' => $now, ':id' => $userId]
                );
            }

            // Update workspace renewal date
            if ($ws) {
                Database::execute(
                    'UPDATE `Workspace` SET status=\'ACTIVE\', planId=:pid, renewalDate=:renewal, billingPeriod=:bp, graceExpiry=NULL, updatedAt=:now WHERE id=:wsId',
                    [':pid' => $planId, ':renewal' => $newRenewalDate, ':bp' => $billingPeriod, ':now' => $now, ':wsId' => $ws['id']]
                );
                WhatsappAutomationService::cancelPendingForWorkspace((int) $ws['id']);
            }

            // Create Order record
            $orderId = Database::insert(
                'INSERT INTO `Order` (userId, planId, amount, currency, status, paymentId, gatewayTxId, createdAt, updatedAt)
                 VALUES (:uid, :pid, :amt, \'INR\', \'PAID\', :payId, :ref, :now1, :now2)',
                [':uid' => $userId, ':pid' => $planId,
                 ':amt' => $paidAmount ?: (float)$checkout['amount'],
                 ':payId' => $zohoPaymentId, ':ref' => $referenceNumber,
                 ':now1' => $now, ':now2' => $now]
            );

            // Sync UserFollowup status to RENEWED
            try {
                $existingFup = Database::queryOne('SELECT id FROM `UserFollowup` WHERE userId = :uid', [':uid' => $userId]);
                $fupSummary = "1-Click Direct Renewal completed (Ref: {$referenceNumber}, Amount: ₹" . ($paidAmount ?: (float)$checkout['amount']) . ")";
                if ($existingFup) {
                    Database::execute(
                        'UPDATE `UserFollowup` SET status = \'RENEWED\', contactMethod = \'DIRECT_RENEWAL\', notes = :nt, lastContactedAt = :lca, updatedAt = :now WHERE id = :id',
                        [':nt' => $fupSummary, ':lca' => $now, ':now' => $now, ':id' => $existingFup['id']]
                    );
                    $fid = (int)$existingFup['id'];
                } else {
                    $fid = Database::insert(
                        'INSERT INTO `UserFollowup` (userId, status, contactMethod, notes, lastContactedAt, createdAt, updatedAt)
                         VALUES (:uid, \'RENEWED\', \'DIRECT_RENEWAL\', :nt, :lca, :now1, :now2)',
                        [':uid' => $userId, ':nt' => $fupSummary, ':lca' => $now, ':now1' => $now, ':now2' => $now]
                    );
                }
                Database::insert(
                    'INSERT INTO `UserFollowupNote` (followupId, userId, adminName, note, status, contactMethod, createdAt)
                     VALUES (:fid, :uid, \'1-Click Renewal\', :note, \'RENEWED\', \'GATEWAY\', :now)',
                    [':fid' => $fid, ':uid' => $userId, ':note' => "1-CLICK RENEWAL SUCCESS: Cumulative expiry extended to " . date('d M Y', strtotime($newRenewalDate)) . ". Ref: {$referenceNumber}", ':now' => $now]
                );
            } catch (\Throwable $fupEx) {
                Logger::warning('Failed to sync UserFollowup on 1-click renewal: ' . $fupEx->getMessage());
            }

            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'COMPLETED\', createdUserId=:uid, updatedAt=:now WHERE referenceNumber=:ref',
                [':uid' => $userId, ':now' => $now, ':ref' => $referenceNumber]
            );

            Database::commit();
        } catch (Throwable $e) {
            Database::rollback();
            Database::execute(
                'UPDATE `PendingCheckout` SET status=\'FAILED\', updatedAt=:now WHERE referenceNumber=:ref',
                [':now' => $now, ':ref' => $referenceNumber]
            );
            Logger::error('[Renewal] handleRenewalPaymentSucceeded failed: ' . $e->getMessage());
            return;
        }

        // Post-commit: Zoho Creator & Sales Entry -> Zoho Books pipeline
        $invPlan = $planId ? Database::queryOne('SELECT * FROM `Plan` WHERE id = :id', [':id' => $planId]) : [];
        $rnwPlanStorageGB = (int) ($invPlan['storageGB'] ?? 0);
        $rnwPlanName = ZohoFlowHelper::formatPlanNameWithStorage(
            (string) ($invPlan['name'] ?? '500GB Cloud Storage'),
            $rnwPlanStorageGB
        );
        if ($billingPeriod === 'monthly') {
            $rnwPlanRate = (float)($invPlan['priceMonthlyINR'] ?? $invPlan['priceINR'] ?? 0);
        } elseif ($billingPeriod === 'quarterly') {
            $rawQ = (float)($invPlan['priceQuarterlyINR'] ?? 0);
            $rnwPlanRate = $rawQ > 0 ? $rawQ : round((float)($invPlan['priceMonthlyINR'] ?? 0) * 3 * 0.9, 2);
        } else {
            $rnwPlanRate = (float)($invPlan['priceYearlyINR'] ?? $invPlan['priceINR'] ?? 0);
        }
        $rnwDiscountPct  = (float)($meta['discountPercent'] ?? 0);
        $rnwDiscountAmt  = $rnwPlanRate > 0 ? round($rnwPlanRate * $rnwDiscountPct, 2) : 0.0;
        $rnwEmail        = SalesEntryService::resolveBillingEmail([
            $user['recoveryEmail'] ?? '',
            $meta['recoveryEmail'] ?? '',
            $checkout['customerEmail'] ?? '',
            $user['email'] ?? '',
        ]);
        $rnwCustomerName = ZohoFlowHelper::resolveCustomerName(
            [(string)($checkout['customerName'] ?? ''), (string)($user['name'] ?? '')],
            $rnwEmail
        );
        $rnwInvoiceNo = (
            (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED)
            || (defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED)
        ) ? ZohoBooksService::allocateNextInvNumber() : '';

        $rnwSalesEntry = null;
        try {
            $rnwSalesEntry = SalesEntryService::syncForOrder($orderId, [
                'userId'          => $userId,
                'planName'        => $rnwPlanName,
                'customerEmail'   => $rnwEmail,
                'customerName'    => $rnwCustomerName,
                'customerPhone'   => (string)($checkout['customerPhone'] ?? ($user['phone'] ?? '')),
                'planRate'        => $rnwPlanRate,
                'discountPercent' => $rnwDiscountPct,
                'discountAmount'  => $rnwDiscountAmt,
                'invoiceNumber'   => $rnwInvoiceNo,
                'paymentId'       => $referenceNumber,
                'amount'          => (float)$checkout['amount'],
            ]);
            if (!empty($rnwSalesEntry['entryNumber']) && str_starts_with((string)$rnwSalesEntry['entryNumber'], 'INV-')) {
                $rnwInvoiceNo = (string)$rnwSalesEntry['entryNumber'];
            }
            Logger::info('[Renewal] SalesEntry ' . ($rnwSalesEntry['entryNumber'] ?? '') . ' synced for orderId=' . $orderId);
        } catch (Throwable $seErr) {
            Logger::error("[Renewal] Failed to create SalesEntry for orderId={$orderId}: " . $seErr->getMessage());
        }

        $rnwCreatorRequired = defined('ZOHO_CREATOR_SYNC_ENABLED') && ZOHO_CREATOR_SYNC_ENABLED;
        $rnwSalesReady = is_array($rnwSalesEntry)
            && ($rnwSalesEntry['status'] ?? '') !== 'CREATOR_FAILED'
            && $rnwInvoiceNo !== ''
            && str_starts_with($rnwInvoiceNo, 'INV-')
            && (!$rnwCreatorRequired || !SalesEntryService::isSimulatedCreatorId($rnwSalesEntry['creatorRecordId'] ?? null));

        // Post-commit: Zoho Books invoice (only when enabled AND SalesEntry + INV-* succeeded)
        if (defined('ZOHO_BOOKS_SYNC_ENABLED') && ZOHO_BOOKS_SYNC_ENABLED) {
            if (!$rnwSalesReady) {
                Logger::error("[Renewal] Skipped Zoho Books invoice for orderId={$orderId}: SalesEntry with valid INV-* invoice number is required first.");
            } else {
                try {
                    $rnwSeDetails       = !empty($rnwSalesEntry['details']) ? (json_decode((string)$rnwSalesEntry['details'], true) ?: []) : [];
                    $rnwBooksCustomerId = (string)($rnwSeDetails['booksCustomerId'] ?? '');
                    if ($rnwBooksCustomerId === '') {
                        $rnwBooksCustomerId = SalesEntryService::resolveUserZohoIds($userId)['booksCustomerId'];
                    }

                    $rnwBookResult = ZohoBooksService::createAndSendInvoice([
                        'planName'        => $rnwPlanName,
                        'storageGB'       => $rnwPlanStorageGB,
                        'username'        => $user['email'],
                        'customerName'    => $rnwCustomerName,
                        'customerEmail'   => $rnwEmail,
                        'customerPhone'   => $checkout['customerPhone'] ?? $user['phone'] ?? '',
                        'booksCustomerId' => $rnwBooksCustomerId,
                        'billingPeriod'   => $billingPeriod,
                        'activationDate'  => $now,
                        'renewalDate'     => $newRenewalDate,
                        'planRate'        => $rnwPlanRate,
                        'discountPercent' => $rnwDiscountPct,
                        'discountAmount'  => $rnwDiscountAmt,
                        'baseAmount'      => (float)$checkout['amount'],
                        'invoiceNumber'   => $rnwInvoiceNo,
                        'referenceNumber' => $referenceNumber,
                        'paymentId'       => ($zohoPaymentId !== '' ? $zohoPaymentId : $referenceNumber),
                        'markPaid'        => true,
                        'orderId'         => $orderId,
                    ]);
                    $rnwInvNumber = $rnwBookResult['invoice_number'] ?? '';
                    $rnwInvId     = $rnwBookResult['invoice_id'] ?? '';
                    if ($rnwInvNumber !== '') {
                        $rnwAmt     = (float)$checkout['amount'];
                        $rnwBaseNet = round($rnwAmt / 1.18, 2);
                        $rnwGst     = round($rnwAmt - $rnwBaseNet, 2);
                        $rnwDisc    = ZohoFlowHelper::resolveInvoiceDiscountFields(
                            $rnwPlanName,
                            $rnwBaseNet,
                            $rnwDiscountPct,
                            $rnwDiscountAmt,
                            $rnwPlanRate,
                            $billingPeriod
                        );
                        $rnwPayNote = 'Payment ID: ' . ($zohoPaymentId !== '' ? $zohoPaymentId : $referenceNumber);
                        Database::insert(
                            "INSERT INTO `invoices`
                             (userId, orderId, invoiceNumber, invoiceDate, renewalDate,
                              planName, baseAmount, gstAmount, totalAmount,
                              discountPercent, rate, discountAmount, taxRate,
                              currency, status, source, notes, createdAt, updatedAt)
                             VALUES
                             (:uid, :oid, :num, :idate, :rdate,
                              :plan, :base, :gst, :total,
                              :dp, :rate, :da, 18.0,
                              'INR', 'PAID', 'SYSTEM', :notes, :now1, :now2)",
                            [
                                ':uid'   => $userId,
                                ':oid'   => $orderId,
                                ':num'   => $rnwInvNumber,
                                ':idate' => date('Y-m-d'),
                                ':rdate' => date('Y-m-d', strtotime($newRenewalDate)),
                                ':plan'  => $rnwPlanName,
                                ':base'  => $rnwBaseNet,
                                ':gst'   => $rnwGst,
                                ':total' => $rnwAmt,
                                ':dp'    => $rnwDisc['discountPercent'],
                                ':rate'  => $rnwDisc['rate'],
                                ':da'    => $rnwDisc['discountAmount'],
                                ':notes' => $rnwPayNote,
                                ':now1'  => $now,
                                ':now2'  => $now,
                            ]
                        );
                        SalesEntryService::linkBooksInvoice($orderId, $rnwInvNumber, $rnwInvId);
                    }
                } catch (Throwable $zbe) {
                    Logger::error('[Renewal] Zoho Books invoice failed: ' . $zbe->getMessage());
                }
            }
        }

        // Send renewal confirmation email to customer
        try {
            $toEmail   = $user['recoveryEmail'] ?: $user['email'];
            $planName  = $meta['planName'] ?? '500GB Cloud Storage';
            $expStr    = date('d M Y', strtotime($newRenewalDate));
            $subject   = "WebMyDrive Plan Renewed Successfully ({$planName})";
            $htmlBody  = "<div style='font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;'>"
                       . "<h2 style='color:#16a34a;margin-top:0;'>Plan Renewed Successfully!</h2>"
                       . "<p>Hi " . htmlspecialchars($user['name'] ?: 'there') . ",</p>"
                       . "<p>Thank you for renewing your <strong>{$planName}</strong> plan.</p>"
                       . "<div style='background:#f8fafc;padding:16px;border-radius:8px;margin:16px 0;border:1px solid #e2e8f0;'>"
                       . "<p style='margin:4px 0;'><strong>Extended Expiration Date:</strong> {$expStr}</p>"
                       . "<p style='margin:4px 0;'><strong>Payment Reference:</strong> {$referenceNumber}</p>"
                       . "<p style='margin:4px 0;'><strong>Amount Paid:</strong> ₹" . number_format((float)$checkout['amount'], 2) . "</p>"
                       . "</div>"
                       . "<p style='color:#64748b;font-size:13px;'>Your cloud storage and Google Workspace service remain fully active without any interruption.</p>"
                       . "<p>Team WebMyDrive</p></div>";
            $plainBody = "Hi " . ($user['name'] ?: 'there') . ",\n\nYour {$planName} plan has been renewed successfully!\nNew Expiration Date: {$expStr}\nPayment Ref: {$referenceNumber}\nAmount Paid: ₹" . number_format((float)$checkout['amount'], 2) . "\n\nTeam WebMyDrive";
            EmailService::send($toEmail, $subject, $htmlBody, $plainBody);
        } catch (Throwable $ee) {
            Logger::error('[Renewal] Confirmation email failed: ' . $ee->getMessage());
        }

        AuditService::log('RENEWAL_COMPLETED', $userId, null, [
            'referenceNumber' => $referenceNumber,
            'zohoPaymentId'   => $zohoPaymentId,
            'orderId'         => $orderId,
            'planId'          => $planId,
            'isUpgraded'      => !empty($meta['isUpgraded']),
            'previousPlanId'  => $meta['previousPlanId'] ?? null,
            'newRenewalDate'  => $newRenewalDate,
        ]);
        Logger::info("[Renewal] 1-Click Renewal completed for userId={$userId}, newRenewal={$newRenewalDate}");
    }

    /**
     * Load user + latest workspace/plan row for public renew endpoints.
     *
     * @return array<string, mixed>
     */
    private static function fetchRenewUserRow(int $userId): array
    {
        $user = Database::queryOne(
            'SELECT u.*, w.id AS workspaceId, w.planId, w.billingPeriod, w.renewalDate, w.status AS workspaceStatus,
                    p.name AS planName, p.storageGB, p.priceMonthlyINR, p.priceYearlyINR, p.priceINR
             FROM `User` u
             LEFT JOIN `Workspace` w ON w.id = (SELECT id FROM `Workspace` WHERE userId = u.id ORDER BY id DESC LIMIT 1)
             LEFT JOIN `Plan` p ON p.id = w.planId
             WHERE u.id = :id AND u.deletedAt IS NULL
             LIMIT 1',
            [':id' => $userId]
        );
        if (!$user) {
            Response::error('Account not found', 404);
        }
        return $user;
    }

    /**
     * Verify either a 3-char short code OR HMAC signature from /renew?user=<id>&sig=<hmac>.
     *
     * @return array{user: array<string, mixed>, isReactivate: bool, shortCode: string|null}
     */
    private static function resolvePublicRenewContext(string $code, int $userId, string $sig, bool $isReactivate): array
    {
        if ($code !== '') {
            $resolved = PublicShortLinkService::resolveCode($code);
            if (!$resolved) {
                Response::error('Invalid or expired payment link', 404);
            }
            $user = self::fetchRenewUserRow($resolved['userId']);
            return [
                'user'         => $user,
                'isReactivate' => $resolved['isReactivate'] || $isReactivate,
                'shortCode'    => $code,
            ];
        }

        if ($userId <= 0 || $sig === '') {
            Response::error('Invalid or missing renewal link parameters', 400);
        }

        $user = self::fetchRenewUserRow($userId);
        $expected = hash_hmac('sha256', "renew:{$userId}:" . (string) ($user['email'] ?? ''), JWT_SECRET);
        if (!hash_equals($expected, $sig)) {
            Response::error('Invalid or expired renewal link signature', 403);
        }

        return [
            'user'         => $user,
            'isReactivate' => $isReactivate,
            'shortCode'    => null,
        ];
    }

    /**
     * GET /api/public/renew?code=a7K  OR  ?user=<id>&sig=<hmac>
     * No-login public endpoint returning account renewal details and plans for upgrade/downgrade/renew.
     */
    public function publicRenewInfo(Request $req): void
    {
        $code         = trim((string) ($req->query['code'] ?? ''));
        $userId       = (int) ($req->query['user'] ?? 0);
        $sig          = trim((string) ($req->query['sig'] ?? ''));
        $isReactivate = !empty($req->query['reactivate']);
        $ctx          = self::resolvePublicRenewContext($code, $userId, $sig, $isReactivate);
        $user         = $ctx['user'];
        $isReactivate = $ctx['isReactivate'];
        $shortCode    = $ctx['shortCode'] ?? PublicShortLinkService::getOrCreateCode((int) $user['id'], $isReactivate);

        $plans = Database::query(
            'SELECT id, name, storageGB, priceMonthlyINR, priceYearlyINR, priceINR, features
             FROM `Plan`
             WHERE isActive = 1 AND isVisible = 1
             ORDER BY storageGB ASC, priceYearlyINR ASC, id ASC'
        );

        $formattedPlans = array_map(static function (array $p): array {
            $gb = (int) ($p['storageGB'] ?? 0);
            $monthly = (float) ($p['priceMonthlyINR'] ?? 0);
            $yearly  = (float) (($p['priceYearlyINR'] ?? 0) ?: ($p['priceINR'] ?? 0) ?: ($monthly * 12));
            return [
                'id'              => (int) $p['id'],
                'name'            => (string) $p['name'],
                'displayName'     => ZohoFlowHelper::formatPlanNameWithStorage((string) $p['name'], $gb),
                'storageGB'       => $gb,
                'storageLabel'    => ZohoFlowHelper::formatStorageLabel($gb),
                'priceMonthlyINR' => $monthly,
                'priceYearlyINR'  => $yearly,
                'features'        => json_decode((string) ($p['features'] ?? '[]'), true) ?: [],
            ];
        }, $plans);

        Response::json([
            'user' => [
                'userId'        => (int) $user['id'],
                'name'          => (string) ($user['name'] ?: $user['email']),
                'email'         => (string) $user['email'],
                'recoveryEmail' => (string) ($user['recoveryEmail'] ?? ''),
                'planId'        => $user['planId'] ? (int) $user['planId'] : null,
                'planName'      => ZohoFlowHelper::formatPlanNameWithStorage((string) ($user['planName'] ?? 'Cloud Storage'), (int) ($user['storageGB'] ?? 0)),
                'storageGB'     => (int) ($user['storageGB'] ?? 0),
                'storageUsed'   => (int) ($user['storageUsed'] ?? 0),
                'storageLimit'  => (int) ($user['storageLimit'] ?? 0),
                'renewalDate'   => $user['renewalDate'] ?? null,
                'billingPeriod' => strtolower((string) ($user['billingPeriod'] ?: 'yearly')),
                'status'        => (string) ($user['workspaceStatus'] ?? 'ACTIVE'),
            ],
            'reactivate'      => $isReactivate,
            'reactivationFee' => $isReactivate ? WhatsappAutomationService::getReactivationFee() : 0.0,
            'shortCode'       => $shortCode,
            'plans'           => $formattedPlans,
        ]);
    }

    /**
     * POST /api/admin/short-link
     * Body: { userId }
     * Generates or returns existing 3-character public payment short links for a user.
     */
    public function adminCreateShortLink(Request $req): void
    {
        $userId = (int) ($req->body['userId'] ?? 0);
        if ($userId <= 0) {
            Response::error('userId is required', 400);
        }
        $user = self::fetchRenewUserRow($userId);
        $baseUrl = (defined('SITE_URL') && SITE_URL !== '') ? rtrim(SITE_URL, '/') : 'https://webmydrive.com';
        $renewCode = PublicShortLinkService::getOrCreateCode($userId, false);
        $reactivateCode = PublicShortLinkService::getOrCreateCode($userId, true);

        Response::json([
            'userId'         => (int) $user['id'],
            'renewCode'      => $renewCode,
            'renewUrl'       => $baseUrl . '/renew/' . $renewCode,
            'reactivateCode' => $reactivateCode,
            'reactivateUrl'  => $baseUrl . '/reactivate/' . $reactivateCode,
        ]);
    }

    /**
     * POST /api/public/renew/session
     * Body: { code?, userId?, sig?, planId?, billingPeriod? }
     * Creates a Zoho Payments checkout session for renew / upgrade / downgrade without login.
     */
    public function publicRenewSession(Request $req): void
    {
        $code          = trim((string) ($req->body['code'] ?? ''));
        $userId        = (int) ($req->body['userId'] ?? 0);
        $sig           = trim((string) ($req->body['sig'] ?? ''));
        $targetPlanId  = (int) ($req->body['planId'] ?? 0);
        $isReactivate  = !empty($req->body['reactivate']);
        $promoInput    = trim((string) ($req->body['promoCode'] ?? ''));
        $billingPeriod = strtolower(trim((string) ($req->body['billingPeriod'] ?? '')));
        if (!in_array($billingPeriod, ['monthly', 'yearly'], true)) {
            $billingPeriod = '';
        }

        $ctx          = self::resolvePublicRenewContext($code, $userId, $sig, $isReactivate);
        $user         = $ctx['user'];
        $isReactivate = $ctx['isReactivate'];
        if ($billingPeriod === '') {
            $billingPeriod = strtolower((string) ($user['billingPeriod'] ?: 'yearly'));
            if (!in_array($billingPeriod, ['monthly', 'yearly'], true)) {
                $billingPeriod = 'yearly';
            }
        }

        $currentPlanId = (int) ($user['planId'] ?? 0);
        if ($targetPlanId <= 0) {
            $targetPlanId = $currentPlanId;
        }

        $chosenPlan = $targetPlanId > 0
            ? Database::queryOne('SELECT * FROM `Plan` WHERE id = :id AND isActive = 1', [':id' => $targetPlanId])
            : null;
        if (!$chosenPlan) {
            Response::error('Selected plan not found', 404);
        }

        $storageUsed = (int) ($user['storageUsed'] ?? 0);
        $chosenGB    = (int) ($chosenPlan['storageGB'] ?? 0);
        $chosenBytes = $chosenGB > 0 ? $chosenGB * 1024 * 1024 * 1024 : 0;
        if ($chosenBytes > 0 && $storageUsed > $chosenBytes) {
            Response::error('Cannot downgrade below your current storage usage (' . WhatsappAutomationService::formatStorageBytes($storageUsed) . ').', 400);
        }

        $basePrice = $billingPeriod === 'monthly'
            ? (float) ($chosenPlan['priceMonthlyINR'] ?? $chosenPlan['priceINR'] ?? 0)
            : (float) (($chosenPlan['priceYearlyINR'] ?? 0) ?: ($chosenPlan['priceINR'] ?? 0) ?: (((float) ($chosenPlan['priceMonthlyINR'] ?? 0)) * 12));

        if ($basePrice <= 0) {
            Response::error('Plan pricing not configured for this billing period', 400);
        }

        $discountPercent = 0.0;
        $appliedPromo    = null;
        if ($promoInput !== '') {
            $upperPromo = strtoupper($promoInput);
            $shortPlan  = explode(' ', trim((string) $chosenPlan['name']))[0] ?? '';

            $distPromoRow = Database::queryOne(
                "SELECT pc.*, dpc.distributorId FROM `PromoCode` pc
                 JOIN `DistributorPromoCode` dpc ON dpc.promoCodeId = pc.id
                 WHERE pc.code = :code AND LOWER(pc.status) = 'active' AND dpc.isActive = 1
                   AND (pc.expiresAt IS NULL OR pc.expiresAt > NOW())
                 LIMIT 1",
                [':code' => $upperPromo]
            );
            if ($distPromoRow) {
                $distConfig      = ConfigService::getDistributorConfig();
                $planDiscounts   = $distConfig['promoDiscounts'] ?? [];
                $discountPercent = (float) ($planDiscounts[$shortPlan] ?? 0) / 100;
                $appliedPromo    = 'DIST_' . ((int) $distPromoRow['distributorId']) . ':' . $upperPromo;
            } else {
                $standalonePromo = Database::queryOne(
                    "SELECT discountPercent, applicablePlans FROM `PromoCode`
                     WHERE code = :code AND LOWER(status) = 'active'
                       AND (expiresAt IS NULL OR expiresAt > NOW())
                       AND (usesLimit IS NULL OR usesCount < usesLimit)
                     LIMIT 1",
                    [':code' => $upperPromo]
                );
                if ($standalonePromo) {
                    $appPlans = json_decode((string) ($standalonePromo['applicablePlans'] ?? '[]'), true);
                    if (empty($appPlans) || in_array((int) $chosenPlan['id'], $appPlans, true) || in_array($chosenPlan['name'], $appPlans, true)) {
                        $discountPercent = (float) $standalonePromo['discountPercent'] / 100;
                        $appliedPromo    = $upperPromo;
                    }
                } elseif (class_exists('ReferralLinkService')) {
                    $validLink = ReferralLinkService::validateCode($promoInput);
                    if ($validLink && !empty($validLink['valid'])) {
                        $distConfig      = ConfigService::getDistributorConfig();
                        $planDiscounts   = $distConfig['promoDiscounts'] ?? [];
                        $discountPercent = (float) ($planDiscounts[$shortPlan] ?? 0) / 100;
                        $appliedPromo    = 'DIST_' . ((int) $validLink['referrerId']) . ':' . $upperPromo;
                    }
                }
            }
        }

        $discountAmount  = round($basePrice * $discountPercent, 2);
        $discountedBase  = round(max(0.0, $basePrice - $discountAmount), 2);
        $reactivationFee = $isReactivate ? WhatsappAutomationService::getReactivationFee() : 0.0;
        $taxableBase     = round($discountedBase + $reactivationFee, 2);

        $planName    = ZohoFlowHelper::formatPlanNameWithStorage((string) $chosenPlan['name'], $chosenGB);
        $gstAmount   = round($taxableBase * 0.18, 2);
        $totalAmount = round($taxableBase + $gstAmount, 2);
        $isUpgraded  = ($targetPlanId !== $currentPlanId) && ($chosenGB >= (int) ($user['storageGB'] ?? 0));

        $referenceNumber = 'WMD-REN-' . strtoupper(bin2hex(random_bytes(6)));
        $now             = date('Y-m-d H:i:s');
        $customerPhone   = (string) ($user['phone'] ?? $user['recoveryPhone'] ?? '');

        $checkoutMeta = json_encode([
            'type'              => 'RENEWAL',
            'userId'            => (int) $user['id'],
            'planId'            => (int) $chosenPlan['id'],
            'planName'          => $planName,
            'storageGB'         => $chosenGB,
            'storageLimitBytes' => $chosenBytes,
            'storageUsed'       => $storageUsed,
            'isUpgraded'        => $isUpgraded,
            'previousPlanId'    => $currentPlanId ?: null,
            'previousPlanName'  => (string) ($user['planName'] ?? ''),
            'billingPeriod'     => $billingPeriod,
            'reactivate'        => $isReactivate,
            'reactivationFee'   => $reactivationFee,
            'discountPercent'   => $discountPercent,
            'discountAmount'    => $discountAmount,
            'promoCode'         => $appliedPromo,
            'recoveryEmail'     => (string) ($user['recoveryEmail'] ?? ''),
            'source'            => 'PUBLIC_RENEW_LINK',
        ]);

        Database::insert(
            'INSERT INTO `PendingCheckout`
             (referenceNumber, planId, amount, billingPeriod, customerEmail, customerName, customerPhone, checkoutMeta, promoCode, status, createdAt, updatedAt)
             VALUES (:ref, :planId, :amount, :bp, :email, :name, :phone, :meta, :promo, \'PENDING\', :now1, :now2)',
            [
                ':ref'    => $referenceNumber,
                ':planId' => (int) $chosenPlan['id'],
                ':amount' => $totalAmount,
                ':bp'     => $billingPeriod,
                ':email'  => (string) $user['email'],
                ':name'   => (string) ($user['name'] ?: ''),
                ':phone'  => $customerPhone,
                ':meta'   => $checkoutMeta,
                ':promo'  => $appliedPromo,
                ':now1'   => $now,
                ':now2'   => $now,
            ]
        );

        $zohoBypass = strtolower((string) env('ZOHO_BYPASS', 'false')) === 'true';
        if ($zohoBypass) {
            $paymentsSessionId = 'mock_session';
        } else {
            $description = "WebMyDrive — {$planName} ({$billingPeriod})" . ($isReactivate ? ' + Reactivation' : '');
            $session     = ZohoPaymentService::createSession(max(1.0, $totalAmount), $referenceNumber, $description);
            $paymentsSessionId = $session['payments_session_id'] ?? '';
            if ($paymentsSessionId) {
                $metaArr = json_decode($checkoutMeta, true);
                $metaArr['paymentsSessionId'] = $paymentsSessionId;
                Database::execute(
                    'UPDATE `PendingCheckout` SET checkoutMeta=:meta WHERE referenceNumber=:ref',
                    [':meta' => json_encode($metaArr), ':ref' => $referenceNumber]
                );
            }
        }

        Response::json([
            'account_id'          => $zohoBypass ? 'mock_account' : ZOHO_PAYMENTS_ACCOUNT_ID,
            'api_key'             => $zohoBypass ? 'mock_api_key' : (ZOHO_PAYMENTS_API_KEY ?? ''),
            'payments_session_id' => $paymentsSessionId,
            'amount'              => $totalAmount,
            'basePrice'           => $basePrice,
            'gstAmount'           => $gstAmount,
            'referenceNumber'     => $referenceNumber,
            'description'         => "WebMyDrive — {$planName}",
            'name'                => (string) ($user['name'] ?: $user['email']),
            'email'               => (string) ($user['recoveryEmail'] ?: $user['email']),
            'phone'               => $customerPhone,
        ]);
    }
}
