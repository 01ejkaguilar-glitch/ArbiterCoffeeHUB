<?php

namespace App\Services;

use App\Models\Announcement;
use App\Models\ArbiterPass;
use App\Models\ArbiterPassPayment;
use App\Models\ArbiterPassPerk;
use App\Models\ArbiterPassPerkProgress;
use App\Models\ArbiterPassPerkRedemption;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\SystemConfig;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ArbiterPassService
{
    public const CONFIG_KEY = 'arbiter_pass_config';

    public const SHOP_TIMEZONE = 'Asia/Manila';

    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    /**
     * @return array{
     *   spend_threshold: float,
     *   membership_fee: float,
     *   renewal_fee: float,
     *   reissue_fee: float,
     *   discount_percent: float,
     *   validity_months: int,
     *   birthday_window: string,
     *   apply_discount_on_delivery: bool
     * }
     */
    public function getConfig(): array
    {
        $raw = null;
        try {
            $raw = SystemConfig::getValue(self::CONFIG_KEY);
        } catch (\Throwable) {
            $raw = null;
        }

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        $cfg = is_array($raw) ? $raw : [];

        return [
            'spend_threshold' => isset($cfg['spend_threshold']) && is_numeric($cfg['spend_threshold'])
                ? max(0.0, (float) $cfg['spend_threshold'])
                : ArbiterPass::DEFAULT_SPEND_THRESHOLD,
            'membership_fee' => isset($cfg['membership_fee']) && is_numeric($cfg['membership_fee'])
                ? max(0.0, round((float) $cfg['membership_fee'], 2))
                : ArbiterPass::DEFAULT_MEMBERSHIP_FEE,
            'renewal_fee' => isset($cfg['renewal_fee']) && is_numeric($cfg['renewal_fee'])
                ? max(0.0, round((float) $cfg['renewal_fee'], 2))
                : ArbiterPass::DEFAULT_RENEWAL_FEE,
            'reissue_fee' => isset($cfg['reissue_fee']) && is_numeric($cfg['reissue_fee'])
                ? max(0.0, round((float) $cfg['reissue_fee'], 2))
                : ArbiterPass::DEFAULT_REISSUE_FEE,
            'discount_percent' => isset($cfg['discount_percent']) && is_numeric($cfg['discount_percent'])
                ? max(0.0, min(50.0, (float) $cfg['discount_percent']))
                : ArbiterPass::DEFAULT_DISCOUNT_PERCENT,
            'validity_months' => isset($cfg['validity_months']) && is_numeric($cfg['validity_months'])
                ? max(1, (int) round((float) $cfg['validity_months']))
                : ArbiterPass::DEFAULT_VALIDITY_MONTHS,
            'birthday_window' => 'birth_month',
            'apply_discount_on_delivery' => array_key_exists('apply_discount_on_delivery', $cfg)
                ? (bool) $cfg['apply_discount_on_delivery']
                : true,
        ];
    }

    public function generateUniquePassNumber(): string
    {
        $len = strlen(self::CODE_ALPHABET);
        for ($attempt = 0; $attempt < 20; $attempt++) {
            $suffix = '';
            for ($i = 0; $i < 8; $i++) {
                $suffix .= self::CODE_ALPHABET[random_int(0, $len - 1)];
            }
            $candidate = 'ARB-PASS-' . $suffix;
            if (!ArbiterPass::where('pass_number', $candidate)->exists()) {
                return $candidate;
            }
        }

        return 'ARB-PASS-' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 8));
    }

    public function lifetimeSettledSpend(User $user): float
    {
        $sum = Order::query()
            ->where('user_id', $user->id)
            ->settledSales()
            ->sum('total_amount');

        return round((float) $sum, 2);
    }

    public function syncExpiration(ArbiterPass $pass): ArbiterPass
    {
        if ($pass->status === ArbiterPass::STATUS_ACTIVE && $pass->isExpired()) {
            $pass->status = ArbiterPass::STATUS_EXPIRED;
            $pass->save();
        }

        return $pass;
    }

    public function getActivePassForUser(?User $user): ?ArbiterPass
    {
        if (!$user) {
            return null;
        }

        $pass = ArbiterPass::where('user_id', $user->id)->first();
        if (!$pass) {
            return null;
        }

        $pass = $this->syncExpiration($pass);

        return $pass->isActive() ? $pass : null;
    }

    public function isInBirthMonth(User $user, ?Carbon $now = null): bool
    {
        $birthday = $user->customerProfile?->birthday;
        if (!$birthday) {
            return false;
        }

        $manilaNow = ($now ?? Carbon::now())->copy()->timezone(self::SHOP_TIMEZONE);

        return (int) $birthday->month === (int) $manilaNow->month;
    }

    /**
     * @return array{
     *   birthday_set: bool,
     *   birth_month: string|null,
     *   eligible_now: bool,
     *   claimed_this_year: bool,
     *   claimed_at: string|null,
     *   claim_code: string|null
     * }
     */
    public function birthdayDrinkStatus(User $user, ?ArbiterPass $pass = null): array
    {
        $user->loadMissing('customerProfile');
        $birthday = $user->customerProfile?->birthday;
        $manilaNow = Carbon::now(self::SHOP_TIMEZONE);
        $currentYear = (int) $manilaNow->year;

        $claimedThisYear = $pass !== null && (int) $pass->birthday_drink_claimed_year === $currentYear;
        $inBirthMonth = $birthday !== null && (int) $birthday->month === (int) $manilaNow->month;
        $eligibleNow = $pass !== null && $pass->isActive() && $inBirthMonth && !$claimedThisYear;

        return [
            'birthday_set' => $birthday !== null,
            'birth_month' => $birthday?->format('F'),
            'eligible_now' => $eligibleNow,
            'claimed_this_year' => $claimedThisYear,
            'claimed_at' => $claimedThisYear ? $pass?->birthday_drink_claimed_at?->toIso8601String() : null,
            'claim_code' => $claimedThisYear ? $pass?->birthday_drink_claim_code : null,
        ];
    }

    public function applyForUser(
        User $user,
        ?string $birthday = null,
        ?string $paymentMethod = null,
        ?string $paymentReference = null
    ): ArbiterPass {
        $existing = ArbiterPass::where('user_id', $user->id)->first();
        if ($existing) {
            $existing = $this->syncExpiration($existing);
            if ($existing->isActive()) {
                throw ValidationException::withMessages([
                    'pass' => ['You already have an active Arbiter Pass.'],
                ]);
            }
            if ($existing->status === ArbiterPass::STATUS_PENDING) {
                return $existing;
            }
        }

        if ($birthday) {
            $user->customerProfile()->updateOrCreate(
                ['user_id' => $user->id],
                ['birthday' => $birthday]
            );
            $user->load('customerProfile');
        }

        $cfg = $this->getConfig();
        $spend = $this->lifetimeSettledSpend($user);

        if ($spend < $cfg['spend_threshold']) {
            $remaining = number_format($cfg['spend_threshold'] - $spend, 2);
            throw ValidationException::withMessages([
                'spend' => ["You need ₱{$remaining} more in completed orders to qualify for the Arbiter Pass."],
            ]);
        }

        $normalizedMethod = in_array($paymentMethod, ['counter', 'gcash'], true) ? $paymentMethod : 'counter';
        $normalizedRef = ($paymentReference !== null && trim($paymentReference) !== '')
            ? trim($paymentReference)
            : null;

        if ($existing) {
            $existing->update([
                'status' => ArbiterPass::STATUS_PENDING,
                'qualification_basis' => 'spend',
                'qualifying_spend' => $spend,
                'application_payment_method' => $normalizedMethod,
                'application_payment_reference' => $normalizedRef,
                'application_fee_amount' => $cfg['membership_fee'],
                'applied_at' => now(),
                'revoked_at' => null,
            ]);

            return $existing->fresh(['user.customerProfile', 'approvedBy']);
        }

        $pass = ArbiterPass::create([
            'user_id' => $user->id,
            'pass_number' => $this->generateUniquePassNumber(),
            'status' => ArbiterPass::STATUS_PENDING,
            'qualification_basis' => 'spend',
            'qualifying_spend' => $spend,
            'application_payment_method' => $normalizedMethod,
            'application_payment_reference' => $normalizedRef,
            'application_fee_amount' => $cfg['membership_fee'],
            'applied_at' => now(),
        ]);

        return $pass->load(['user.customerProfile', 'approvedBy']);
    }

    /**
     * @param  array<string, mixed>  $paymentInput
     */
    public function approvePass(ArbiterPass $pass, User $admin, ?string $notes = null, array $paymentInput = []): ArbiterPass
    {
        $cfg = $this->getConfig();
        $approvedPass = DB::transaction(function () use ($pass, $admin, $notes, $paymentInput, $cfg): ArbiterPass {
            /** @var ArbiterPass $locked */
            $locked = ArbiterPass::where('id', $pass->id)->with('user')->lockForUpdate()->firstOrFail();
            $spend = $this->lifetimeSettledSpend($locked->user);
            $approvedAt = now();
            $expiresAt = $approvedAt->copy()->addMonths($cfg['validity_months']);
            $cardNumber = $locked->card_number ?: $this->generateUniqueCardNumber($approvedAt);

            $locked->update([
                'status' => ArbiterPass::STATUS_ACTIVE,
                'card_number' => $cardNumber,
                'qualifying_spend' => max((float) $locked->qualifying_spend, $spend),
                'approved_by' => $admin->id,
                'approved_at' => $approvedAt,
                'expires_at' => $expiresAt,
                'revoked_at' => null,
                'notes' => $notes !== null ? $notes : $locked->notes,
            ]);

            $isWaived = (bool) ($paymentInput['waive_fee'] ?? false)
                || ($paymentInput['payment_method'] ?? null) === ArbiterPassPayment::METHOD_WAIVED;

            if ($isWaived) {
                $amount = 0.0;
                $method = ArbiterPassPayment::METHOD_WAIVED;
                $reference = null;
            } else {
                $rawAmount = $paymentInput['fee_amount'] ?? ($locked->application_fee_amount ?? $cfg['membership_fee']);
                $amount = is_numeric($rawAmount) ? max(0.0, round((float) $rawAmount, 2)) : (float) $cfg['membership_fee'];
                $rawMethod = $paymentInput['payment_method'] ?? ($locked->application_payment_method === 'gcash' ? ArbiterPassPayment::METHOD_GCASH : ArbiterPassPayment::METHOD_CASH);
                $method = in_array($rawMethod, [
                    ArbiterPassPayment::METHOD_CASH,
                    ArbiterPassPayment::METHOD_GCASH,
                    ArbiterPassPayment::METHOD_BANK_TRANSFER,
                    ArbiterPassPayment::METHOD_WAIVED,
                ], true) ? $rawMethod : ArbiterPassPayment::METHOD_CASH;
                $rawRef = $paymentInput['payment_reference'] ?? $locked->application_payment_reference;
                $reference = ($rawRef !== null && trim((string) $rawRef) !== '') ? trim((string) $rawRef) : null;
            }

            ArbiterPassPayment::create([
                'arbiter_pass_id' => $locked->id,
                'user_id' => $locked->user_id,
                'entry_type' => ArbiterPassPayment::TYPE_INITIAL,
                'amount' => $amount,
                'payment_method' => $method,
                'reference_number' => $reference,
                'status' => ArbiterPassPayment::STATUS_PAID,
                'is_legacy' => false,
                'received_by' => $admin->id,
                'paid_at' => $approvedAt,
                'period_start' => $approvedAt,
                'period_end' => $expiresAt,
                'notes' => $paymentInput['payment_notes'] ?? $notes ?? ($isWaived ? 'Membership fee waived on approval' : 'Initial membership fee'),
            ]);

            return $locked->fresh(['user.customerProfile', 'approvedBy']);
        });

        $this->notifyMember(
            $approvedPass->user,
            'Arbiter Pass Approved!',
            "Welcome to the Arbiter Pass VIP Club! Enjoy {$cfg['discount_percent']}% off all orders and a complimentary drink during your birth month.",
            '/account/arbiter-pass',
            'View Arbiter Pass'
        );

        return $approvedPass;
    }

    /**
     * @param  array<string, mixed>  $paymentInput
     */
    public function grantManualPass(User $targetUser, User $admin, ?string $notes = null, array $paymentInput = []): ArbiterPass
    {
        $cfg = $this->getConfig();
        $pass = DB::transaction(function () use ($targetUser, $admin, $notes, $paymentInput, $cfg): ArbiterPass {
            $spend = $this->lifetimeSettledSpend($targetUser);
            $existing = ArbiterPass::where('user_id', $targetUser->id)->first();
            $approvedAt = now();
            $expiresAt = $approvedAt->copy()->addMonths($cfg['validity_months']);

            if ($existing) {
                $cardNumber = $existing->card_number ?: $this->generateUniqueCardNumber($approvedAt);
                $existing->update([
                    'status' => ArbiterPass::STATUS_ACTIVE,
                    'card_number' => $cardNumber,
                    'qualification_basis' => 'manual',
                    'qualifying_spend' => $spend,
                    'approved_by' => $admin->id,
                    'approved_at' => $approvedAt,
                    'expires_at' => $expiresAt,
                    'revoked_at' => null,
                    'notes' => $notes !== null ? $notes : $existing->notes,
                ]);
                $locked = $existing;
            } else {
                $locked = ArbiterPass::create([
                    'user_id' => $targetUser->id,
                    'pass_number' => $this->generateUniquePassNumber(),
                    'card_number' => $this->generateUniqueCardNumber($approvedAt),
                    'status' => ArbiterPass::STATUS_ACTIVE,
                    'qualification_basis' => 'manual',
                    'qualifying_spend' => $spend,
                    'applied_at' => $approvedAt,
                    'approved_by' => $admin->id,
                    'approved_at' => $approvedAt,
                    'expires_at' => $expiresAt,
                    'notes' => $notes,
                ]);
            }

            $hasExplicitMethod = isset($paymentInput['payment_method'])
                && in_array($paymentInput['payment_method'], [
                    ArbiterPassPayment::METHOD_CASH,
                    ArbiterPassPayment::METHOD_GCASH,
                    ArbiterPassPayment::METHOD_BANK_TRANSFER,
                ], true);
            $hasExplicitPositiveFee = isset($paymentInput['fee_amount'])
                && is_numeric($paymentInput['fee_amount'])
                && (float) $paymentInput['fee_amount'] > 0;
            $explicitlyWaived = (bool) ($paymentInput['waive_fee'] ?? false)
                || ($paymentInput['payment_method'] ?? null) === ArbiterPassPayment::METHOD_WAIVED;

            if (!$explicitlyWaived && ($hasExplicitMethod || $hasExplicitPositiveFee)) {
                $method = $hasExplicitMethod ? (string) $paymentInput['payment_method'] : ArbiterPassPayment::METHOD_CASH;
                $amount = isset($paymentInput['fee_amount']) && is_numeric($paymentInput['fee_amount'])
                    ? max(0.0, round((float) $paymentInput['fee_amount'], 2))
                    : (float) $cfg['membership_fee'];
                $rawRef = $paymentInput['payment_reference'] ?? null;
                $reference = ($rawRef !== null && trim((string) $rawRef) !== '') ? trim((string) $rawRef) : null;
                $paymentNotes = $paymentInput['payment_notes'] ?? $notes ?? 'Membership fee collected on manual grant';
            } else {
                $method = ArbiterPassPayment::METHOD_WAIVED;
                $amount = 0.0;
                $reference = null;
                $paymentNotes = $paymentInput['payment_notes'] ?? ($notes ?: 'Manual admin VIP grant (fee waived)');
            }

            ArbiterPassPayment::create([
                'arbiter_pass_id' => $locked->id,
                'user_id' => $targetUser->id,
                'entry_type' => ArbiterPassPayment::TYPE_INITIAL,
                'amount' => $amount,
                'payment_method' => $method,
                'reference_number' => $reference,
                'status' => ArbiterPassPayment::STATUS_PAID,
                'is_legacy' => false,
                'received_by' => $admin->id,
                'paid_at' => $approvedAt,
                'period_start' => $approvedAt,
                'period_end' => $expiresAt,
                'notes' => $paymentNotes,
            ]);

            return $locked->fresh(['user.customerProfile', 'approvedBy']);
        });

        $this->notifyMember(
            $targetUser,
            'Arbiter Pass Activated!',
            "You've been granted an Arbiter Pass VIP Membership. Enjoy {$cfg['discount_percent']}% off all orders for 1 year!",
            '/account/arbiter-pass',
            'View Arbiter Pass'
        );

        return $pass;
    }

    /**
     * @param  array<string, mixed>  $paymentInput
     */
    public function renewPass(ArbiterPass $pass, User $admin, array $paymentInput = []): ArbiterPass
    {
        $cfg = $this->getConfig();
        $renewed = DB::transaction(function () use ($pass, $admin, $paymentInput, $cfg): ArbiterPass {
            /** @var ArbiterPass $locked */
            $locked = ArbiterPass::where('id', $pass->id)->with('user')->lockForUpdate()->firstOrFail();
            $base = ($locked->expires_at && $locked->expires_at->isFuture()) ? $locked->expires_at->copy() : now();
            $newExpiresAt = $base->copy()->addMonths($cfg['validity_months']);

            $locked->update([
                'status' => ArbiterPass::STATUS_ACTIVE,
                'approved_by' => $admin->id,
                'expires_at' => $newExpiresAt,
                'revoked_at' => null,
            ]);

            $isWaived = (bool) ($paymentInput['waive_fee'] ?? false)
                || ($paymentInput['payment_method'] ?? null) === ArbiterPassPayment::METHOD_WAIVED;

            if ($isWaived) {
                $amount = 0.0;
                $method = ArbiterPassPayment::METHOD_WAIVED;
                $reference = null;
            } else {
                $rawAmount = $paymentInput['fee_amount'] ?? $cfg['renewal_fee'];
                $amount = is_numeric($rawAmount) ? max(0.0, round((float) $rawAmount, 2)) : (float) $cfg['renewal_fee'];
                $rawMethod = $paymentInput['payment_method'] ?? ArbiterPassPayment::METHOD_CASH;
                $method = in_array($rawMethod, [
                    ArbiterPassPayment::METHOD_CASH,
                    ArbiterPassPayment::METHOD_GCASH,
                    ArbiterPassPayment::METHOD_BANK_TRANSFER,
                    ArbiterPassPayment::METHOD_WAIVED,
                ], true) ? $rawMethod : ArbiterPassPayment::METHOD_CASH;
                $rawRef = $paymentInput['payment_reference'] ?? null;
                $reference = ($rawRef !== null && trim((string) $rawRef) !== '') ? trim((string) $rawRef) : null;
            }

            ArbiterPassPayment::create([
                'arbiter_pass_id' => $locked->id,
                'user_id' => $locked->user_id,
                'entry_type' => ArbiterPassPayment::TYPE_RENEWAL,
                'amount' => $amount,
                'payment_method' => $method,
                'reference_number' => $reference,
                'status' => ArbiterPassPayment::STATUS_PAID,
                'is_legacy' => false,
                'received_by' => $admin->id,
                'paid_at' => now(),
                'period_start' => $base,
                'period_end' => $newExpiresAt,
                'notes' => $paymentInput['payment_notes'] ?? ($isWaived ? 'Renewal fee waived' : 'Annual membership renewal'),
            ]);

            return $locked->fresh(['user.customerProfile', 'approvedBy']);
        });

        $this->notifyMember(
            $renewed->user,
            'Arbiter Pass Renewed',
            "Your Arbiter Pass VIP Membership has been renewed for another {$cfg['validity_months']} months.",
            '/account/arbiter-pass',
            'View Pass'
        );

        return $renewed;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function recordPayment(ArbiterPass $pass, User $admin, array $data): ArbiterPassPayment
    {
        $method = (string) ($data['payment_method'] ?? ArbiterPassPayment::METHOD_CASH);
        $amount = $method === ArbiterPassPayment::METHOD_WAIVED
            ? 0.0
            : max(0.0, round((float) ($data['amount'] ?? 0), 2));
        $reference = isset($data['reference_number']) && trim((string) $data['reference_number']) !== ''
            ? trim((string) $data['reference_number'])
            : null;
        $paidAt = !empty($data['paid_at'])
            ? Carbon::parse((string) $data['paid_at'])
            : now();

        $payment = ArbiterPassPayment::create([
            'arbiter_pass_id' => $pass->id,
            'user_id' => $pass->user_id,
            'entry_type' => (string) ($data['entry_type'] ?? ArbiterPassPayment::TYPE_ADJUSTMENT),
            'amount' => $amount,
            'payment_method' => $method,
            'reference_number' => $reference,
            'status' => ArbiterPassPayment::STATUS_PAID,
            'is_legacy' => false,
            'received_by' => $admin->id,
            'paid_at' => $paidAt,
            'period_start' => !empty($data['period_start']) ? Carbon::parse((string) $data['period_start']) : null,
            'period_end' => !empty($data['period_end']) ? Carbon::parse((string) $data['period_end']) : null,
            'notes' => isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null,
        ]);

        return $payment->load(['arbiterPass', 'user', 'receivedBy', 'voidedBy']);
    }

    public function voidPayment(
        ArbiterPassPayment $payment,
        User $admin,
        string $reason,
        string $status = ArbiterPassPayment::STATUS_VOIDED
    ): ArbiterPassPayment {
        if ($payment->status !== ArbiterPassPayment::STATUS_PAID) {
            throw ValidationException::withMessages([
                'payment' => ["This entry is already {$payment->status} and cannot be voided again."],
            ]);
        }

        $targetStatus = in_array($status, [ArbiterPassPayment::STATUS_VOIDED, ArbiterPassPayment::STATUS_REFUNDED], true)
            ? $status
            : ArbiterPassPayment::STATUS_VOIDED;

        $payment->update([
            'status' => $targetStatus,
            'voided_at' => now(),
            'voided_by' => $admin->id,
            'void_reason' => trim($reason),
        ]);

        return $payment->fresh(['arbiterPass', 'user', 'receivedBy', 'voidedBy']);
    }

    public function revokeOrDeclinePass(ArbiterPass $pass, User $admin, string $status, ?string $notes = null): ArbiterPass
    {
        $pass->update([
            'status' => $status,
            'revoked_at' => now(),
            'approved_by' => $pass->approved_by ?? $admin->id,
            'notes' => $notes !== null ? $notes : $pass->notes,
        ]);

        return $pass->fresh(['user.customerProfile', 'approvedBy']);
    }

    public function reissuePassNumber(ArbiterPass $pass, User $admin): ArbiterPass
    {
        $pass->pass_number = $this->generateUniquePassNumber();
        $pass->approved_by = $pass->approved_by ?? $admin->id;
        $pass->save();

        return $pass->fresh(['user.customerProfile', 'approvedBy']);
    }

    /**
     * @param  array<string, mixed>  $options
     * @return array{claim_code: string, claimed_at: string, pass: array<string, mixed>, pending_member_notification?: array<string, mixed>|null}
     */
    public function redeemBirthdayDrink(ArbiterPass $pass, ?User $staffUser = null, array $options = []): array
    {
        return DB::transaction(function () use ($pass, $staffUser, $options): array {
            /** @var ArbiterPass $locked */
            $locked = ArbiterPass::where('id', $pass->id)
                ->with('user.customerProfile')
                ->lockForUpdate()
                ->firstOrFail();

            $locked = $this->syncExpiration($locked);

            if (!$locked->isActive()) {
                throw ValidationException::withMessages([
                    'pass' => ['This Arbiter Pass is not active.'],
                ]);
            }

            $user = $locked->user;
            if (!$user || !$user->customerProfile?->birthday) {
                throw ValidationException::withMessages([
                    'birthday' => ['Member birthday is not set on their profile yet.'],
                ]);
            }

            $manilaNow = Carbon::now(self::SHOP_TIMEZONE);
            if ((int) $user->customerProfile->birthday->month !== (int) $manilaNow->month) {
                $monthName = $user->customerProfile->birthday->format('F');
                throw ValidationException::withMessages([
                    'birthday' => ["Birthday drink is only valid during the member's birth month ({$monthName})."],
                ]);
            }

            if ((int) $locked->birthday_drink_claimed_year === (int) $manilaNow->year) {
                throw ValidationException::withMessages([
                    'birthday' => ['Birthday complimentary drink has already been claimed for this year.'],
                ]);
            }

            $claimCode = 'BDAY-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
            $claimedAt = now();
            $locked->update([
                'birthday_drink_claimed_year' => (int) $manilaNow->year,
                'birthday_drink_claimed_at' => $claimedAt,
                'birthday_drink_claimed_by' => $staffUser?->id,
                'birthday_drink_claim_code' => $claimCode,
            ]);

            $estimatedValue = isset($options['estimated_value']) && is_numeric($options['estimated_value'])
                ? max(0.0, round((float) $options['estimated_value'], 2))
                : 0.0;
            $orderId = !empty($options['order_id']) ? (int) $options['order_id'] : null;
            $notes = isset($options['notes']) && trim((string) $options['notes']) !== ''
                ? trim((string) $options['notes'])
                : "Birth month perk ({$manilaNow->format('F Y')})";

            ArbiterPassPerkRedemption::create([
                'arbiter_pass_id' => $locked->id,
                'user_id' => $locked->user_id,
                'perk_type' => ArbiterPassPerkRedemption::TYPE_BIRTHDAY_DRINK,
                'title' => 'Complimentary Birthday Drink',
                'claim_code' => $claimCode,
                'estimated_value' => $estimatedValue,
                'order_id' => $orderId,
                'redeemed_by' => $staffUser?->id,
                'redeemed_at' => $claimedAt,
                'notes' => $notes,
            ]);

            $deferSideEffects = (bool) ($options['defer_side_effects'] ?? false);
            $memberPayload = [
                'user' => $user,
                'title' => 'Happy Birthday from Arbiter!',
                'message' => "Your complimentary birthday drink has been redeemed (Code: {$claimCode}). Enjoy!",
                'action_url' => '/account/arbiter-pass',
                'action_label' => 'View Pass',
            ];

            if (!$deferSideEffects) {
                $this->notifyMember(
                    $memberPayload['user'],
                    $memberPayload['title'],
                    $memberPayload['message'],
                    $memberPayload['action_url'],
                    $memberPayload['action_label']
                );
            }

            return [
                'claim_code' => $claimCode,
                'claimed_at' => $locked->birthday_drink_claimed_at->toIso8601String(),
                'pass' => $this->formatPass($locked->fresh(['user.customerProfile', 'approvedBy'])),
                'pending_member_notification' => $deferSideEffects ? $memberPayload : null,
            ];
        });
    }

    public function generateUniqueCardNumber(?\DateTimeInterface $approvedAt = null): string
    {
        $datePart = Carbon::instance($approvedAt ?? now())
            ->timezone(self::SHOP_TIMEZONE)
            ->format('Y md');

        $existingNumbers = ArbiterPass::whereNotNull('card_number')->pluck('card_number');
        $maxSeq = 0;
        foreach ($existingNumbers as $cn) {
            if (is_string($cn) && preg_match('/(\d{4})$/', trim($cn), $matches)) {
                $val = (int) $matches[1];
                if ($val > $maxSeq) {
                    $maxSeq = $val;
                }
            }
        }

        $seq = $maxSeq + 1;
        for ($i = 0; $i < 20; $i++) {
            $candidate = 'ARB ' . $datePart . ' ' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
            if (!ArbiterPass::where('card_number', $candidate)->exists()) {
                return $candidate;
            }
            $seq++;
        }

        return 'ARB ' . $datePart . ' ' . str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
    }

    private function ensureCardNumber(ArbiterPass $pass): ArbiterPass
    {
        if (empty($pass->card_number) && ($pass->status === ArbiterPass::STATUS_ACTIVE || $pass->approved_at !== null)) {
            $pass->card_number = $this->generateUniqueCardNumber($pass->approved_at);
            $pass->save();
        }

        return $pass;
    }

    public function lookupByPassNumber(string $passNumber): ?ArbiterPass
    {
        $normalized = strtoupper(trim($passNumber));
        if ($normalized === '') {
            return null;
        }

        $compact = preg_replace('/[\s-]+/', '', $normalized) ?? $normalized;

        /** @var ArbiterPass|null $pass */
        $pass = ArbiterPass::with(['user.customerProfile', 'approvedBy'])
            ->where(function ($q) use ($normalized, $compact): void {
                $q->whereRaw('UPPER(pass_number) = ?', [$normalized])
                    ->orWhereRaw("REPLACE(REPLACE(UPPER(card_number), ' ', ''), '-', '') = ?", [$compact]);
            })
            ->first();

        return $pass ? $this->syncExpiration($pass) : null;
    }

    /**
     * @return array<string, mixed>
     */
    public function formatPayment(ArbiterPassPayment $payment): array
    {
        $payment->loadMissing(['arbiterPass', 'user', 'receivedBy', 'voidedBy']);

        return [
            'id' => $payment->id,
            'arbiter_pass_id' => $payment->arbiter_pass_id,
            'pass_number' => $payment->arbiterPass?->pass_number,
            'card_number' => $payment->arbiterPass?->card_number,
            'user_id' => $payment->user_id,
            'member_name' => $payment->user?->name ?? 'Member',
            'member_email' => $payment->user?->email ?? '',
            'entry_type' => $payment->entry_type,
            'amount' => round((float) $payment->amount, 2),
            'payment_method' => $payment->payment_method,
            'reference_number' => $payment->reference_number,
            'status' => $payment->status,
            'is_legacy' => (bool) $payment->is_legacy,
            'received_by_name' => $payment->receivedBy?->name,
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'period_start' => $payment->period_start?->toIso8601String(),
            'period_end' => $payment->period_end?->toIso8601String(),
            'notes' => $payment->notes,
            'voided_at' => $payment->voided_at?->toIso8601String(),
            'voided_by_name' => $payment->voidedBy?->name,
            'void_reason' => $payment->void_reason,
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatPerkRedemption(ArbiterPassPerkRedemption $perk): array
    {
        $perk->loadMissing(['arbiterPass', 'user', 'redeemedBy', 'voidedBy', 'order:id,order_number']);

        return [
            'id' => $perk->id,
            'arbiter_pass_id' => $perk->arbiter_pass_id,
            'pass_number' => $perk->arbiterPass?->pass_number,
            'card_number' => $perk->arbiterPass?->card_number,
            'user_id' => $perk->user_id,
            'member_name' => $perk->user?->name ?? 'Member',
            'member_email' => $perk->user?->email ?? '',
            'perk_type' => $perk->perk_type,
            'title' => $perk->title,
            'claim_code' => $perk->claim_code,
            'estimated_value' => round((float) $perk->estimated_value, 2),
            'order_id' => $perk->order_id,
            'order_number' => $perk->order?->order_number,
            'verification_method' => $perk->verification_method,
            'status' => $perk->status ?? ArbiterPassPerkRedemption::STATUS_REDEEMED,
            'redeemed_by_name' => $perk->redeemedBy?->name,
            'redeemed_at' => $perk->redeemed_at?->toIso8601String(),
            'notes' => $perk->notes,
            'voided_at' => $perk->voided_at?->toIso8601String(),
            'voided_by_name' => $perk->voidedBy?->name,
            'void_reason' => $perk->void_reason,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatPass(ArbiterPass $pass): array
    {
        $pass->loadMissing(['user.customerProfile', 'approvedBy']);
        $pass = $this->syncExpiration($pass);
        $pass = $this->ensureCardNumber($pass);
        $user = $pass->user;

        $paidPayments = ArbiterPassPayment::where('arbiter_pass_id', $pass->id)
            ->where('status', ArbiterPassPayment::STATUS_PAID)
            ->orderByDesc('paid_at')
            ->get(['amount', 'payment_method', 'is_legacy']);

        $totalFeesPaid = round((float) $paidPayments->sum('amount'), 2);
        $hasLegacy = $paidPayments->contains(fn (ArbiterPassPayment $p) => (bool) $p->is_legacy);
        $hasWaived = $paidPayments->contains(fn (ArbiterPassPayment $p) => $p->payment_method === ArbiterPassPayment::METHOD_WAIVED);

        if ($totalFeesPaid > 0) {
            $feeStatus = 'paid';
        } elseif ($hasLegacy) {
            $feeStatus = 'legacy';
        } elseif ($hasWaived) {
            $feeStatus = 'waived';
        } elseif ($pass->status === ArbiterPass::STATUS_PENDING && !empty($pass->application_payment_reference)) {
            $feeStatus = 'submitted';
        } elseif ($pass->status === ArbiterPass::STATUS_PENDING && $pass->application_payment_method === 'counter') {
            $feeStatus = 'counter_pending';
        } else {
            $feeStatus = 'unpaid';
        }

        $discountQuery = Order::query()
            ->settledSales()
            ->where('discount_type', 'arbiter_pass')
            ->where('arbiter_pass_id', $pass->id);
        $totalDiscountsGranted = round((float) (clone $discountQuery)->sum('discount_amount'), 2);
        $discountedOrdersCount = (clone $discountQuery)->count();
        $perksRedeemedCount = ArbiterPassPerkRedemption::where('arbiter_pass_id', $pass->id)
            ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
            ->count();

        return [
            'id' => $pass->id,
            'user_id' => $pass->user_id,
            'pass_number' => $pass->pass_number,
            'card_number' => $pass->card_number,
            'status' => $pass->status,
            'is_active' => $pass->isActive(),
            'qualification_basis' => $pass->qualification_basis,
            'qualifying_spend' => (float) $pass->qualifying_spend,
            'application_payment_method' => $pass->application_payment_method,
            'application_payment_reference' => $pass->application_payment_reference,
            'application_fee_amount' => $pass->application_fee_amount !== null ? (float) $pass->application_fee_amount : null,
            'fee_status' => $feeStatus,
            'total_fees_paid' => $totalFeesPaid,
            'total_discounts_granted' => $totalDiscountsGranted,
            'discounted_orders_count' => $discountedOrdersCount,
            'perks_redeemed_count' => $perksRedeemedCount,
            'applied_at' => $pass->applied_at?->toIso8601String(),
            'approved_at' => $pass->approved_at?->toIso8601String(),
            'approved_by_name' => $pass->approvedBy?->name,
            'expires_at' => $pass->expires_at?->toIso8601String(),
            'revoked_at' => $pass->revoked_at?->toIso8601String(),
            'birthday_drink_claimed_year' => $pass->birthday_drink_claimed_year,
            'birthday_drink_claimed_at' => $pass->birthday_drink_claimed_at?->toIso8601String(),
            'birthday_drink_claim_code' => $pass->birthday_drink_claim_code,
            'notes' => $pass->notes,
            'member_name' => $user?->name ?? 'Member',
            'member_email' => $user?->email ?? '',
            'member_avatar' => $user?->profile_picture,
            'birthday' => $user?->customerProfile?->birthday?->format('Y-m-d'),
            'birthday_drink' => $user ? $this->birthdayDrinkStatus($user, $pass) : null,
            'created_at' => $pass->created_at?->toIso8601String(),
        ];
    }

    /**
     * Customer-facing perks, completed VIP discounts, and membership fee receipts.
     *
     * @return array<string, mixed>
     */
    public function getCustomerPerksHistory(User $user, ?ArbiterPass $pass): array
    {
        $ordersBase = Order::query()
            ->settledSales()
            ->where('discount_type', 'arbiter_pass')
            ->where('discount_amount', '>', 0)
            ->where(function ($q) use ($user, $pass): void {
                $q->where('user_id', $user->id);
                if ($pass !== null) {
                    $q->orWhere('arbiter_pass_id', $pass->id);
                }
            });

        /** @var \Illuminate\Database\Eloquent\Collection<int, Order> $discountOrders */
        $discountOrders = (clone $ordersBase)
            ->orderByDesc('created_at')
            ->limit(100)
            ->get([
                'id',
                'order_number',
                'order_type',
                'barista_id',
                'subtotal',
                'discount_amount',
                'perk_discount_amount',
                'delivery_fee',
                'total_amount',
                'payment_method',
                'status',
                'arbiter_pass_number',
                'created_at',
                'completed_at',
            ]);

        $discounts = $discountOrders->map(fn (Order $o): array => [
            'order_id' => $o->id,
            'order_number' => $o->order_number,
            'channel' => ($o->barista_id !== null || str_starts_with((string) $o->order_number, 'POS-')) ? 'pos' : 'online',
            'order_type' => $o->order_type,
            'subtotal' => round((float) $o->subtotal, 2),
            'discount_amount' => round((float) $o->discount_amount, 2),
            'perk_discount_amount' => round((float) ($o->perk_discount_amount ?? 0), 2),
            'total_amount' => round((float) $o->total_amount, 2),
            'payment_method' => $o->payment_method,
            'pass_number' => $o->arbiter_pass_number,
            'date' => ($o->completed_at ?? $o->created_at)?->toIso8601String(),
        ])->values()->all();

        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPayment> $paymentRows */
        $paymentRows = ArbiterPassPayment::with(['arbiterPass', 'user', 'receivedBy', 'voidedBy'])
            ->where('user_id', $user->id)
            ->whereIn('status', [ArbiterPassPayment::STATUS_PAID, ArbiterPassPayment::STATUS_REFUNDED])
            ->orderByDesc('paid_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPerkRedemption> $perkRows */
        $perkRows = ArbiterPassPerkRedemption::with(['arbiterPass', 'user', 'redeemedBy', 'voidedBy'])
            ->where('user_id', $user->id)
            ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
            ->orderByDesc('redeemed_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $totalSaved = round((float) (clone $ordersBase)->sum('discount_amount'), 2);
        $discountedCount = (clone $ordersBase)->count();
        $totalFeesPaid = round((float) ArbiterPassPayment::where('user_id', $user->id)
            ->where('status', ArbiterPassPayment::STATUS_PAID)
            ->sum('amount'), 2);
        $hasLegacyWaiver = $paymentRows->contains(
            fn (ArbiterPassPayment $p) => $p->status === ArbiterPassPayment::STATUS_PAID && (bool) $p->is_legacy
        );
        $perksCount = ArbiterPassPerkRedemption::where('user_id', $user->id)
            ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
            ->count();

        return [
            'summary' => [
                'total_saved' => $totalSaved,
                'discounted_orders_count' => $discountedCount,
                'perks_redeemed_count' => $perksCount,
                'total_fees_paid' => $totalFeesPaid,
                'has_legacy_waiver' => $hasLegacyWaiver,
                'paid_for_itself' => $totalFeesPaid > 0 && $totalSaved >= $totalFeesPaid,
            ],
            'discounts' => $discounts,
            'perks' => $perkRows->map(fn (ArbiterPassPerkRedemption $perk) => $this->formatPerkRedemption($perk))->values()->all(),
            'payments' => $paymentRows->map(fn (ArbiterPassPayment $p) => $this->formatPayment($p))->values()->all(),
        ];
    }

    /**
     * Admin financial ledger & ROI report covering membership fees, settled VIP discounts, and perk redemptions.
     *
     * @return array<string, mixed>
     */
    public function getAdminFinancialReport(
        ?string $range = 'all',
        ?string $search = null,
        ?string $paymentMethod = null,
        ?string $entryType = null
    ): array {
        $normalizedRange = in_array($range, ['all', 'month', '30d', 'year'], true) ? $range : 'all';
        $manilaNow = Carbon::now(self::SHOP_TIMEZONE);
        $windowStart = match ($normalizedRange) {
            'month' => $manilaNow->copy()->startOfMonth()->utc(),
            '30d' => $manilaNow->copy()->subDays(30)->startOfDay()->utc(),
            'year' => $manilaNow->copy()->startOfYear()->utc(),
            default => null,
        };

        $searchTerm = $search !== null && trim($search) !== '' ? trim($search) : null;

        // 1. Payments (all entries for ledger visibility + KPI sums from status=paid)
        $paymentsQuery = ArbiterPassPayment::with(['arbiterPass', 'user', 'receivedBy', 'voidedBy'])
            ->orderByDesc('paid_at')
            ->orderByDesc('id');
        if ($windowStart) {
            $paymentsQuery->where('paid_at', '>=', $windowStart);
        }
        if ($paymentMethod && $paymentMethod !== 'all') {
            $paymentsQuery->where('payment_method', $paymentMethod);
        }
        if ($entryType && $entryType !== 'all') {
            $paymentsQuery->where('entry_type', $entryType);
        }
        if ($searchTerm) {
            $paymentsQuery->where(function ($q) use ($searchTerm): void {
                $q->where('reference_number', 'like', "%{$searchTerm}%")
                    ->orWhere('notes', 'like', "%{$searchTerm}%")
                    ->orWhereHas('arbiterPass', function ($pq) use ($searchTerm): void {
                        $pq->where('pass_number', 'like', "%{$searchTerm}%")
                            ->orWhere('card_number', 'like', "%{$searchTerm}%");
                    })
                    ->orWhereHas('user', function ($uq) use ($searchTerm): void {
                        $uq->where('name', 'like', "%{$searchTerm}%")
                            ->orWhere('email', 'like', "%{$searchTerm}%");
                    });
            });
        }

        // KPI payments always respect only the date window (not table sub-filters)
        $kpiPaymentsBase = ArbiterPassPayment::query();
        if ($windowStart) {
            $kpiPaymentsBase->where('paid_at', '>=', $windowStart);
        }
        $paidKpiPayments = (clone $kpiPaymentsBase)->where('status', ArbiterPassPayment::STATUS_PAID);
        $feesCollected = round((float) (clone $paidKpiPayments)->sum('amount'), 2);
        $feesPaidCount = (clone $paidKpiPayments)->where('amount', '>', 0)->count();
        $waivedCount = (clone $paidKpiPayments)
            ->where('payment_method', ArbiterPassPayment::METHOD_WAIVED)
            ->where('is_legacy', false)
            ->count();
        $legacyCount = (clone $paidKpiPayments)->where('is_legacy', true)->count();
        $voidedCount = (clone $kpiPaymentsBase)
            ->whereIn('status', [ArbiterPassPayment::STATUS_VOIDED, ArbiterPassPayment::STATUS_REFUNDED])
            ->count();

        $feesByMethod = [
            'cash' => round((float) (clone $paidKpiPayments)->where('payment_method', ArbiterPassPayment::METHOD_CASH)->sum('amount'), 2),
            'gcash' => round((float) (clone $paidKpiPayments)->where('payment_method', ArbiterPassPayment::METHOD_GCASH)->sum('amount'), 2),
            'bank_transfer' => round((float) (clone $paidKpiPayments)->where('payment_method', ArbiterPassPayment::METHOD_BANK_TRANSFER)->sum('amount'), 2),
        ];

        // 2. Settled VIP orders & discounts
        $vipOrdersKpiBase = Order::query()
            ->settledSales()
            ->where(function ($q): void {
                $q->whereNotNull('arbiter_pass_id')
                    ->orWhereNotNull('arbiter_pass_number')
                    ->orWhere('discount_type', 'arbiter_pass');
            });
        if ($windowStart) {
            $vipOrdersKpiBase->where('created_at', '>=', $windowStart);
        }
        $vipOrderRevenue = round((float) (clone $vipOrdersKpiBase)->sum('total_amount'), 2);

        $discountsKpiBase = Order::query()
            ->settledSales()
            ->where('discount_type', 'arbiter_pass')
            ->where('discount_amount', '>', 0);
        if ($windowStart) {
            $discountsKpiBase->where('created_at', '>=', $windowStart);
        }
        $discountsGranted = round((float) (clone $discountsKpiBase)->sum('discount_amount'), 2);
        $discountedOrdersCount = (clone $discountsKpiBase)->count();

        $discountsListQuery = (clone $discountsKpiBase)
            ->with(['user:id,name,email', 'arbiterPass:id,pass_number,card_number'])
            ->orderByDesc('created_at')
            ->orderByDesc('id');
        if ($searchTerm) {
            $discountsListQuery->where(function ($q) use ($searchTerm): void {
                $q->where('order_number', 'like', "%{$searchTerm}%")
                    ->orWhere('arbiter_pass_number', 'like', "%{$searchTerm}%")
                    ->orWhereHas('user', function ($uq) use ($searchTerm): void {
                        $uq->where('name', 'like', "%{$searchTerm}%")
                            ->orWhere('email', 'like', "%{$searchTerm}%");
                    })
                    ->orWhereHas('arbiterPass', function ($pq) use ($searchTerm): void {
                        $pq->where('pass_number', 'like', "%{$searchTerm}%")
                            ->orWhere('card_number', 'like', "%{$searchTerm}%");
                    });
            });
        }

        // 3. Perk redemptions (KPI counts exclude voided; full list keeps voided rows for auditability)
        $perksKpiBase = ArbiterPassPerkRedemption::query()
            ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED);
        if ($windowStart) {
            $perksKpiBase->where('redeemed_at', '>=', $windowStart);
        }
        $perksRedeemedCount = (clone $perksKpiBase)->count();
        $perksEstimatedValue = round((float) (clone $perksKpiBase)->sum('estimated_value'), 2);

        $perksListQuery = ArbiterPassPerkRedemption::with(['arbiterPass', 'user', 'redeemedBy', 'voidedBy'])
            ->orderByDesc('redeemed_at')
            ->orderByDesc('id');
        if ($windowStart) {
            $perksListQuery->where('redeemed_at', '>=', $windowStart);
        }
        if ($searchTerm) {
            $perksListQuery->where(function ($q) use ($searchTerm): void {
                $q->where('claim_code', 'like', "%{$searchTerm}%")
                    ->orWhere('title', 'like', "%{$searchTerm}%")
                    ->orWhereHas('user', function ($uq) use ($searchTerm): void {
                        $uq->where('name', 'like', "%{$searchTerm}%")
                            ->orWhere('email', 'like', "%{$searchTerm}%");
                    })
                    ->orWhereHas('arbiterPass', function ($pq) use ($searchTerm): void {
                        $pq->where('pass_number', 'like', "%{$searchTerm}%")
                            ->orWhere('card_number', 'like', "%{$searchTerm}%");
                    });
            });
        }

        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPayment> $paymentRows */
        $paymentRows = $paymentsQuery->limit(200)->get();
        /** @var \Illuminate\Database\Eloquent\Collection<int, Order> $discountRows */
        $discountRows = $discountsListQuery->limit(200)->get();
        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPerkRedemption> $perkRows */
        $perkRows = $perksListQuery->limit(200)->get();

        return [
            'range' => $normalizedRange,
            'kpis' => [
                'fees_collected' => $feesCollected,
                'fees_paid_count' => $feesPaidCount,
                'waived_count' => $waivedCount,
                'legacy_count' => $legacyCount,
                'voided_count' => $voidedCount,
                'fees_by_method' => $feesByMethod,
                'discounts_granted' => $discountsGranted,
                'discounted_orders_count' => $discountedOrdersCount,
                'vip_order_revenue' => $vipOrderRevenue,
                'net_program_balance' => round($feesCollected - $discountsGranted, 2),
                'perks_redeemed_count' => $perksRedeemedCount,
                'perks_estimated_value' => $perksEstimatedValue,
            ],
            'payments' => $paymentRows->map(fn (ArbiterPassPayment $p) => $this->formatPayment($p))->values()->all(),
            'discounts' => $discountRows->map(fn (Order $o): array => [
                'order_id' => $o->id,
                'order_number' => $o->order_number,
                'channel' => ($o->barista_id !== null || str_starts_with((string) $o->order_number, 'POS-')) ? 'pos' : 'online',
                'order_type' => $o->order_type,
                'member_name' => $o->user?->name ?? 'VIP Member',
                'member_email' => $o->user?->email ?? '',
                'pass_number' => $o->arbiter_pass_number ?? $o->arbiterPass?->pass_number,
                'card_number' => $o->arbiterPass?->card_number,
                'subtotal' => round((float) $o->subtotal, 2),
                'discount_amount' => round((float) $o->discount_amount, 2),
                'perk_discount_amount' => round((float) ($o->perk_discount_amount ?? 0), 2),
                'total_amount' => round((float) $o->total_amount, 2),
                'payment_method' => $o->payment_method,
                'date' => ($o->completed_at ?? $o->created_at)?->toIso8601String(),
            ])->values()->all(),
            'perks' => $perkRows->map(fn (ArbiterPassPerkRedemption $perk) => $this->formatPerkRedemption($perk))->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatCustomerOverview(User $user): array
    {
        $user->loadMissing('customerProfile');
        $cfg = $this->getConfig();
        $spend = $this->lifetimeSettledSpend($user);
        /** @var ArbiterPass|null $pass */
        $pass = ArbiterPass::with(['user.customerProfile', 'approvedBy'])
            ->where('user_id', $user->id)
            ->first();

        if ($pass) {
            $pass = $this->syncExpiration($pass);
        }

        $isActive = $pass !== null && $pass->isActive();
        $remaining = max(0.0, round($cfg['spend_threshold'] - $spend, 2));
        $progressPercent = $cfg['spend_threshold'] > 0
            ? min(100, (int) round(($spend / $cfg['spend_threshold']) * 100))
            : 100;

        $vipAnnouncements = [];
        if ($isActive) {
            $vipAnnouncements = Announcement::active()
                ->where('audience', 'vip_only')
                ->orderedForFeed()
                ->limit(12)
                ->get(['id', 'title', 'content', 'category', 'audience', 'featured_image', 'images', 'layout', 'is_pinned', 'expires_at', 'published_at', 'created_at'])
                ->toArray();
        }

        return [
            'pass' => $pass ? $this->formatPass($pass) : null,
            'spend' => [
                'total_settled_spend' => $spend,
                'threshold' => $cfg['spend_threshold'],
                'remaining' => $remaining,
                'progress_percent' => $progressPercent,
                'qualified' => $spend >= $cfg['spend_threshold'],
            ],
            'config' => $cfg,
            'birthday_drink' => $this->birthdayDrinkStatus($user, $pass),
            'vip_announcements' => $vipAnnouncements,
            'perks_history' => $this->getCustomerPerksHistory($user, $pass),
            'monthly_perks' => $this->getPerksForPass($pass),
        ];
    }

    /**
     * Lightweight VIP summary safe for attaching to auth/user API responses.
     *
     * @return array{
     *   is_active: bool,
     *   pass_number: string,
     *   card_number: string|null,
     *   expires_at: string|null,
     *   discount_percent: float,
     *   birth_month_eligible: bool,
     *   birth_month_claimed: bool
     * }|null
     */
    public function vipSummaryForUser(?User $user): ?array
    {
        if (!$user) {
            return null;
        }

        /** @var ArbiterPass|null $pass */
        $pass = $user->relationLoaded('arbiterPass')
            ? $user->arbiterPass
            : ArbiterPass::where('user_id', $user->id)->first();

        if (!$pass || !$pass->isActive()) {
            return null;
        }

        $pass = $this->ensureCardNumber($pass);
        $cfg = $this->getConfig();
        $bday = $this->birthdayDrinkStatus($user, $pass);

        return [
            'is_active' => true,
            'pass_number' => $pass->pass_number,
            'card_number' => $pass->card_number,
            'expires_at' => $pass->expires_at?->toIso8601String(),
            'discount_percent' => (float) $cfg['discount_percent'],
            'birth_month_eligible' => $bday['eligible_now'],
            'birth_month_claimed' => $bday['claimed_this_year'],
        ];
    }

    /**
     * Evaluate whether a catalog perk's campaign month and time window are active right now in Asia/Manila.
     *
     * @return array{active: bool, reason: string|null}
     */
    public function isPerkWindowActiveNow(ArbiterPassPerk $perk, ?Carbon $now = null): array
    {
        $manila = ($now ?? Carbon::now())->copy()->timezone(self::SHOP_TIMEZONE);

        if (!empty($perk->campaign_month) && $perk->campaign_month !== $manila->format('Y-m')) {
            return [
                'active' => false,
                'reason' => "Valid only for {$perk->campaign_month}",
            ];
        }

        if ($perk->perk_kind === ArbiterPassPerk::KIND_TIME_WINDOW || (!empty($perk->start_time) && !empty($perk->end_time))) {
            if ($perk->weekdays_only && !$manila->isWeekday()) {
                return [
                    'active' => false,
                    'reason' => 'Weekdays only (Mon–Fri)',
                ];
            }

            if (!empty($perk->start_time) && !empty($perk->end_time)) {
                $currentHm = $manila->format('H:i');
                if ($currentHm < $perk->start_time || $currentHm >= $perk->end_time) {
                    $startLabel = Carbon::createFromFormat('H:i', $perk->start_time, self::SHOP_TIMEZONE)->format('g:i A');
                    $endLabel = Carbon::createFromFormat('H:i', $perk->end_time, self::SHOP_TIMEZONE)->format('g:i A');
                    $prefix = $perk->weekdays_only ? 'Mon–Fri ' : '';
                    return [
                        'active' => false,
                        'reason' => "Available {$prefix}{$startLabel} – {$endLabel}",
                    ];
                }
            }
        }

        return ['active' => true, 'reason' => null];
    }

    /**
     * Generates a single-use 4-digit Counter OTP valid for 2 minutes (anti-screenshot guard).
     *
     * @return array{otp: string, expires_at: string, ttl_seconds: int}
     */
    public function generateCounterOtp(User $user): array
    {
        $pass = $this->getActivePassForUser($user);
        if (!$pass) {
            throw ValidationException::withMessages([
                'pass' => ['You need an active Arbiter Pass to generate a Counter Code.'],
            ]);
        }

        $otp = str_pad((string) random_int(0, 9999), 4, '0', STR_PAD_LEFT);
        $expiresAt = now()->addMinutes(2);

        $pass->update([
            'counter_otp_hash' => Hash::make($otp),
            'counter_otp_expires_at' => $expiresAt,
        ]);

        return [
            'otp' => $otp,
            'expires_at' => $expiresAt->toIso8601String(),
            'ttl_seconds' => 120,
        ];
    }

    /**
     * @return array<int, string>
     */
    public function resolveCategoryNamesMap(): array
    {
        return Category::query()
            ->pluck('name', 'id')
            ->mapWithKeys(fn ($name, $id) => [(int) $id => (string) $name])
            ->all();
    }

    /**
     * @return array<int, int>
     */
    public function normalizeCategoryIds(mixed $raw): array
    {
        if (!is_array($raw)) {
            return [];
        }

        $ids = [];
        foreach ($raw as $v) {
            if (is_numeric($v) && (int) $v > 0) {
                $ids[] = (int) $v;
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * @param  array<int, string>|null  $categoryNameMap
     * @return array<string, mixed>
     */
    public function formatCatalogPerk(
        ArbiterPassPerk $perk,
        ?ArbiterPass $pass = null,
        ?Carbon $now = null,
        ?int $redemptionsCount = null,
        ?ArbiterPassPerkProgress $progress = null,
        ?int $todayRedemptionsCount = null,
        ?array $categoryNameMap = null
    ): array {
        $window = $this->isPerkWindowActiveNow($perk, $now);
        $usesCount = $redemptionsCount ?? 0;
        $todayUsesCount = $todayRedemptionsCount ?? 0;
        $isClaimed = $perk->max_uses !== null && $usesCount >= $perk->max_uses;
        $dailyLimitReached = $perk->max_uses_per_day !== null && $todayUsesCount >= $perk->max_uses_per_day;
        $targetCount = max(1, (int) ($perk->target_count ?? 1));
        $currentCount = $progress ? (int) $progress->current_count : 0;
        $completedCycles = $progress ? (int) $progress->completed_cycles : 0;
        $isChallenge = $perk->perk_kind === ArbiterPassPerk::KIND_CHALLENGE;
        $passActive = $pass !== null && $pass->isActive();
        $applicableCategoryIds = $this->normalizeCategoryIds($perk->applicable_category_ids);
        $nameMap = $categoryNameMap ?? (count($applicableCategoryIds) > 0 ? $this->resolveCategoryNamesMap() : []);
        $applicableCategoryNames = array_values(array_filter(array_map(
            fn (int $id) => $nameMap[$id] ?? null,
            $applicableCategoryIds
        )));
        $rewardProduct = $perk->relationLoaded('rewardProduct')
            ? $perk->rewardProduct
            : ($perk->reward_product_id ? Product::find($perk->reward_product_id, ['id', 'name', 'price']) : null);

        $canIncrement = $passActive
            && $perk->is_active
            && $isChallenge
            && !$isClaimed
            && !$dailyLimitReached
            && $window['active']
            && $currentCount < $targetCount;
        $canRedeemNow = $passActive
            && $perk->is_active
            && !$isClaimed
            && !$dailyLimitReached
            && $window['active']
            && (!$isChallenge || $currentCount >= $targetCount);

        return [
            'id' => $perk->id,
            'code' => $perk->code,
            'title' => $perk->title,
            'reward_text' => $perk->reward_text,
            'description' => $perk->description,
            'perk_kind' => $perk->perk_kind,
            'campaign_month' => $perk->campaign_month,
            'campaign_label' => $perk->campaign_label,
            'max_uses' => $perk->max_uses,
            'max_uses_per_day' => $perk->max_uses_per_day,
            'target_count' => $targetCount,
            'estimated_value' => round((float) $perk->estimated_value, 2),
            'discount_amount' => round((float) ($perk->discount_amount ?? 0), 2),
            'is_free_item' => (bool) ($perk->is_free_item ?? false),
            'reward_product_id' => $perk->reward_product_id ? (int) $perk->reward_product_id : null,
            'reward_product_name' => $rewardProduct?->name,
            'reward_product_price' => $rewardProduct ? round((float) $rewardProduct->price, 2) : null,
            'reward_quantity' => max(1, (int) ($perk->reward_quantity ?? 1)),
            'min_order_amount' => round((float) ($perk->min_order_amount ?? 0), 2),
            'applicable_category_ids' => $applicableCategoryIds,
            'applicable_category_names' => $applicableCategoryNames,
            'start_time' => $perk->start_time,
            'end_time' => $perk->end_time,
            'weekdays_only' => (bool) $perk->weekdays_only,
            'dine_in_takeout_only' => (bool) $perk->dine_in_takeout_only,
            'verification_mode' => $perk->verification_mode ?: ArbiterPassPerk::VERIFY_NONE,
            'require_proof_note' => (bool) $perk->require_proof_note,
            'is_active' => (bool) $perk->is_active,
            'sort_order' => (int) $perk->sort_order,
            'uses_count' => $usesCount,
            'today_uses_count' => $todayUsesCount,
            'is_claimed' => $isClaimed,
            'daily_limit_reached' => $dailyLimitReached,
            'is_window_active' => $window['active'],
            'window_reason' => $window['reason'],
            'current_count' => $currentCount,
            'completed_cycles' => $completedCycles,
            'can_increment' => $canIncrement,
            'can_redeem_now' => $canRedeemNow,
            'total_redemptions_count' => isset($perk->redemptions_count) ? (int) $perk->redemptions_count : null,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getPerksForPass(?ArbiterPass $pass, ?Carbon $now = null): array
    {
        $manila = ($now ?? Carbon::now())->copy()->timezone(self::SHOP_TIMEZONE);
        $monthKey = $manila->format('Y-m');
        $todayStartUtc = $manila->copy()->startOfDay()->utc();
        $todayEndUtc = $manila->copy()->endOfDay()->utc();

        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPerk> $perks */
        $perks = ArbiterPassPerk::query()
            ->with('rewardProduct:id,name,price')
            ->where('is_active', true)
            ->where(function ($q) use ($monthKey): void {
                $q->whereNull('campaign_month')
                    ->orWhere('campaign_month', $monthKey);
            })
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        if ($perks->isEmpty()) {
            return [];
        }

        $redemptionCounts = [];
        $todayRedemptionCounts = [];
        $progressMap = [];
        if ($pass !== null) {
            $perkIds = $perks->pluck('id')->all();
            $redemptionCounts = ArbiterPassPerkRedemption::where('arbiter_pass_id', $pass->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->whereIn('perk_id', $perkIds)
                ->selectRaw('perk_id, COUNT(*) as cnt')
                ->groupBy('perk_id')
                ->pluck('cnt', 'perk_id')
                ->map(fn ($v) => (int) $v)
                ->all();

            $todayRedemptionCounts = ArbiterPassPerkRedemption::where('arbiter_pass_id', $pass->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->whereIn('perk_id', $perkIds)
                ->whereBetween('redeemed_at', [$todayStartUtc, $todayEndUtc])
                ->selectRaw('perk_id, COUNT(*) as cnt')
                ->groupBy('perk_id')
                ->pluck('cnt', 'perk_id')
                ->map(fn ($v) => (int) $v)
                ->all();

            /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPerkProgress> $progressRows */
            $progressRows = ArbiterPassPerkProgress::where('arbiter_pass_id', $pass->id)
                ->whereIn('perk_id', $perkIds)
                ->get();
            foreach ($progressRows as $row) {
                $progressMap[$row->perk_id] = $row;
            }
        }

        $categoryNameMap = $this->resolveCategoryNamesMap();

        return $perks->map(fn (ArbiterPassPerk $perk): array => $this->formatCatalogPerk(
            $perk,
            $pass,
            $manila,
            $redemptionCounts[$perk->id] ?? 0,
            $progressMap[$perk->id] ?? null,
            $todayRedemptionCounts[$perk->id] ?? 0,
            $categoryNameMap
        ))->values()->all();
    }

    /**
     * @return array{message: string, perk: array<string, mixed>}
     */
    public function incrementChallengePerk(ArbiterPass $pass, ArbiterPassPerk $perk, User $staff, int $delta = 1): array
    {
        return DB::transaction(function () use ($pass, $perk, $staff, $delta): array {
            /** @var ArbiterPass $locked */
            $locked = ArbiterPass::where('id', $pass->id)->lockForUpdate()->firstOrFail();
            $locked = $this->syncExpiration($locked);

            if (!$locked->isActive()) {
                throw ValidationException::withMessages(['pass' => ['This Arbiter Pass is not active.']]);
            }
            if (!$perk->is_active) {
                throw ValidationException::withMessages(['perk' => ['This perk is currently paused.']]);
            }
            if ($perk->perk_kind !== ArbiterPassPerk::KIND_CHALLENGE) {
                throw ValidationException::withMessages(['perk' => ['Only progress challenge perks can be incremented.']]);
            }

            $window = $this->isPerkWindowActiveNow($perk);
            if (!$window['active']) {
                throw ValidationException::withMessages(['perk' => [$window['reason'] ?? 'This perk is not currently active.']]);
            }

            $usesCount = ArbiterPassPerkRedemption::where('arbiter_pass_id', $locked->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->where('perk_id', $perk->id)
                ->count();
            if ($perk->max_uses !== null && $usesCount >= $perk->max_uses) {
                throw ValidationException::withMessages(['perk' => ['This perk has already reached its maximum claims.']]);
            }

            $target = max(1, (int) $perk->target_count);
            /** @var ArbiterPassPerkProgress|null $progress */
            $progress = ArbiterPassPerkProgress::where('arbiter_pass_id', $locked->id)
                ->where('perk_id', $perk->id)
                ->lockForUpdate()
                ->first();

            if ($progress && $progress->last_incremented_at && $progress->last_incremented_at->gt(now()->subSeconds(60))) {
                throw ValidationException::withMessages([
                    'perk' => ['Progress was just updated moments ago. Please wait a minute to avoid double-taps.'],
                ]);
            }

            if (!$progress) {
                $progress = ArbiterPassPerkProgress::create([
                    'arbiter_pass_id' => $locked->id,
                    'perk_id' => $perk->id,
                    'current_count' => 0,
                    'completed_cycles' => 0,
                ]);
            }

            $newCount = min($target, (int) $progress->current_count + max(1, $delta));
            $progress->update([
                'current_count' => $newCount,
                'last_incremented_by' => $staff->id,
                'last_incremented_at' => now(),
            ]);

            $manila = Carbon::now(self::SHOP_TIMEZONE);
            $todayUsesCount = ArbiterPassPerkRedemption::where('arbiter_pass_id', $locked->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->where('perk_id', $perk->id)
                ->whereBetween('redeemed_at', [$manila->copy()->startOfDay()->utc(), $manila->copy()->endOfDay()->utc()])
                ->count();

            $readyText = $newCount >= $target ? ' — Ready to redeem reward!' : '';

            return [
                'message' => "{$perk->title}: {$newCount}/{$target}{$readyText}",
                'perk' => $this->formatCatalogPerk($perk, $locked, $manila, $usesCount, $progress, $todayUsesCount),
            ];
        });
    }

    /**
     * @param  array<string, mixed>  $security
     * @return array{claim_code: string, redeemed_at: string, redemption: array<string, mixed>, perk: array<string, mixed>}
     */
    public function redeemCatalogPerk(
        ArbiterPass $pass,
        ArbiterPassPerk $perk,
        User $staff,
        ?float $overrideValue = null,
        ?string $notes = null,
        array $security = []
    ): array {
        $result = DB::transaction(function () use ($pass, $perk, $staff, $overrideValue, $notes, $security): array {
            /** @var ArbiterPass $locked */
            $locked = ArbiterPass::where('id', $pass->id)->with('user')->lockForUpdate()->firstOrFail();
            $locked = $this->syncExpiration($locked);

            if (!$locked->isActive()) {
                throw ValidationException::withMessages(['pass' => ['This Arbiter Pass is not active.']]);
            }
            if (!$perk->is_active) {
                throw ValidationException::withMessages(['perk' => ['This perk is currently paused.']]);
            }

            $window = $this->isPerkWindowActiveNow($perk);
            if (!$window['active']) {
                throw ValidationException::withMessages(['perk' => [$window['reason'] ?? 'This perk is not currently available.']]);
            }

            // 1. 60-second accidental double-tap guard
            $recentClaim = ArbiterPassPerkRedemption::where('arbiter_pass_id', $locked->id)
                ->where('perk_id', $perk->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->where('redeemed_at', '>', now()->subSeconds(60))
                ->exists();
            if ($recentClaim) {
                throw ValidationException::withMessages([
                    'perk' => ['This perk was just redeemed moments ago. Please wait a minute to prevent duplicate claims.'],
                ]);
            }

            // 2. Lifetime max_uses check (non-voided only)
            $usesCount = ArbiterPassPerkRedemption::where('arbiter_pass_id', $locked->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->where('perk_id', $perk->id)
                ->count();
            if ($perk->max_uses !== null && $usesCount >= $perk->max_uses) {
                throw ValidationException::withMessages(['perk' => ['This perk has already been claimed on this pass.']]);
            }

            // 3. Daily max_uses_per_day check (Asia/Manila day boundaries)
            $manila = Carbon::now(self::SHOP_TIMEZONE);
            $todayUsesCount = ArbiterPassPerkRedemption::where('arbiter_pass_id', $locked->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->where('perk_id', $perk->id)
                ->whereBetween('redeemed_at', [$manila->copy()->startOfDay()->utc(), $manila->copy()->endOfDay()->utc()])
                ->count();
            if ($perk->max_uses_per_day !== null && $todayUsesCount >= $perk->max_uses_per_day) {
                throw ValidationException::withMessages([
                    'perk' => ["Daily limit reached ({$perk->max_uses_per_day}/day) for this perk."],
                ]);
            }

            // 4. Minimum order amount check (via linked order_id or current POS ticket_subtotal)
            $linkedOrderId = null;
            $minOrder = (float) ($perk->min_order_amount ?? 0);
            if ($minOrder > 0) {
                $qualifyingAmount = 0.0;
                if (!empty($security['order_id'])) {
                    $order = Order::find((int) $security['order_id']);
                    if ($order) {
                        $linkedOrderId = $order->id;
                        $qualifyingAmount = max((float) $order->subtotal, (float) $order->total_amount);
                    }
                } elseif (isset($security['ticket_subtotal']) && is_numeric($security['ticket_subtotal'])) {
                    $qualifyingAmount = (float) $security['ticket_subtotal'];
                }

                if ($qualifyingAmount < $minOrder) {
                    $minFormatted = number_format($minOrder, 2);
                    $curFormatted = number_format($qualifyingAmount, 2);
                    throw ValidationException::withMessages([
                        'ticket_subtotal' => ["Minimum order of ₱{$minFormatted} required (current ticket: ₱{$curFormatted})."],
                    ]);
                }
            } elseif (!empty($security['order_id'])) {
                $linkedOrderId = (int) $security['order_id'];
            }

            // 4b. Applicable category restriction check
            $requiredCategoryIds = $this->normalizeCategoryIds($perk->applicable_category_ids);
            if (count($requiredCategoryIds) > 0) {
                $ticketCategoryIds = [];
                if (isset($security['ticket_category_ids']) && is_array($security['ticket_category_ids'])) {
                    $ticketCategoryIds = $this->normalizeCategoryIds($security['ticket_category_ids']);
                } elseif ($linkedOrderId !== null) {
                    $ticketCategoryIds = Order::where('id', $linkedOrderId)
                        ->with('orderItems.product:id,category_id')
                        ->first()
                        ?->orderItems
                        ->pluck('product.category_id')
                        ->filter()
                        ->map(fn ($id) => (int) $id)
                        ->unique()
                        ->values()
                        ->all() ?? [];
                }

                if (count(array_intersect($requiredCategoryIds, $ticketCategoryIds)) === 0) {
                    $catMap = $this->resolveCategoryNamesMap();
                    $catNames = array_values(array_filter(array_map(
                        fn (int $id) => $catMap[$id] ?? null,
                        $requiredCategoryIds
                    )));
                    $label = count($catNames) > 0 ? implode(', ', $catNames) : 'qualifying category';
                    throw ValidationException::withMessages([
                        'ticket_category_ids' => ["Requires at least one item from: {$label}."],
                    ]);
                }
            }

            // 5. Dual-path Counter Verification (2-min single-use OTP or Valid ID)
            $verificationMethod = (string) ($security['verification_method'] ?? 'none');
            if ($perk->verification_mode === ArbiterPassPerk::VERIFY_OTP_OR_ID) {
                if ($verificationMethod === 'otp') {
                    $otp = trim((string) ($security['counter_otp'] ?? ''));
                    if (
                        $otp === ''
                        || empty($locked->counter_otp_hash)
                        || !$locked->counter_otp_expires_at
                        || $locked->counter_otp_expires_at->isPast()
                        || !Hash::check($otp, $locked->counter_otp_hash)
                    ) {
                        throw ValidationException::withMessages([
                            'counter_otp' => ['Invalid or expired 4-digit Counter Code. Ask the member to generate a fresh code or verify their valid ID.'],
                        ]);
                    }
                    // Consume OTP immediately (single-use)
                    $locked->update([
                        'counter_otp_hash' => null,
                        'counter_otp_expires_at' => null,
                    ]);
                } elseif ($verificationMethod === 'valid_id') {
                    // Accepted physical cardholder fallback
                } else {
                    throw ValidationException::withMessages([
                        'verification_method' => ['Verification required: enter the member\'s 4-digit Counter Code or confirm Valid ID.'],
                    ]);
                }
            } else {
                $verificationMethod = in_array($verificationMethod, ['otp', 'valid_id'], true) ? $verificationMethod : 'none';
            }

            // 6. Proof note enforcement
            $trimmedNotes = ($notes !== null && trim($notes) !== '') ? trim($notes) : null;
            if ($perk->require_proof_note && ($trimmedNotes === null || strlen($trimmedNotes) < 3)) {
                throw ValidationException::withMessages([
                    'notes' => ['Please enter a short proof note (e.g., review username or ID check) before redeeming.'],
                ]);
            }

            // 7. Challenge progress enforcement & cycle reset
            $progress = null;
            if ($perk->perk_kind === ArbiterPassPerk::KIND_CHALLENGE) {
                /** @var ArbiterPassPerkProgress|null $progress */
                $progress = ArbiterPassPerkProgress::where('arbiter_pass_id', $locked->id)
                    ->where('perk_id', $perk->id)
                    ->lockForUpdate()
                    ->first();
                $target = max(1, (int) $perk->target_count);
                $current = $progress ? (int) $progress->current_count : 0;
                if ($current < $target) {
                    throw ValidationException::withMessages([
                        'perk' => ["Progress is {$current}/{$target}. Collect {$target} before redeeming this reward."],
                    ]);
                }
                $progress->update([
                    'current_count' => 0,
                    'completed_cycles' => (int) $progress->completed_cycles + 1,
                    'last_incremented_by' => $staff->id,
                    'last_incremented_at' => now(),
                ]);
            }

            $claimCode = 'PERK-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
            $redeemedAt = now();
            $estimatedValue = $overrideValue !== null
                ? max(0.0, round($overrideValue, 2))
                : round((float) $perk->estimated_value, 2);

            $redemption = ArbiterPassPerkRedemption::create([
                'arbiter_pass_id' => $locked->id,
                'user_id' => $locked->user_id,
                'perk_id' => $perk->id,
                'perk_type' => $perk->perk_kind,
                'title' => trim("{$perk->title} — {$perk->reward_text}"),
                'claim_code' => $claimCode,
                'estimated_value' => $estimatedValue,
                'order_id' => $linkedOrderId,
                'verification_method' => $verificationMethod,
                'status' => ArbiterPassPerkRedemption::STATUS_REDEEMED,
                'redeemed_by' => $staff->id,
                'redeemed_at' => $redeemedAt,
                'notes' => $trimmedNotes,
            ]);

            $deferSideEffects = (bool) ($security['defer_side_effects'] ?? false);
            $memberNotificationPayload = [
                'user' => $locked->user,
                'title' => 'VIP Perk Redeemed!',
                'message' => "{$perk->title} ({$perk->reward_text}) redeemed · Code: {$claimCode}.",
                'action_url' => '/account/arbiter-pass',
                'action_label' => 'View Perks',
            ];

            if (!$deferSideEffects) {
                $this->notifyMember(
                    $memberNotificationPayload['user'],
                    $memberNotificationPayload['title'],
                    $memberNotificationPayload['message'],
                    $memberNotificationPayload['action_url'],
                    $memberNotificationPayload['action_label']
                );
            }

            return [
                'claim_code' => $claimCode,
                'redeemed_at' => $redeemedAt->toIso8601String(),
                'estimated_value' => $estimatedValue,
                'pass_number' => $locked->pass_number,
                'member_name' => $locked->user?->name ?? 'Member',
                'pending_member_notification' => $deferSideEffects ? $memberNotificationPayload : null,
                'pending_alert' => $deferSideEffects ? [
                    'perk' => $perk,
                    'staff' => $staff,
                    'member_name' => $locked->user?->name ?? 'Member',
                    'pass_number' => $locked->pass_number,
                    'claim_code' => $claimCode,
                    'estimated_value' => $estimatedValue,
                ] : null,
                'redemption' => $this->formatPerkRedemption($redemption),
                'perk' => $this->formatCatalogPerk($perk, $locked, $manila, $usesCount + 1, $progress, $todayUsesCount + 1),
            ];
        });

        $deferSideEffects = (bool) ($security['defer_side_effects'] ?? false);
        if (!$deferSideEffects) {
            // 8. Post-commit non-blocking Admin Alert on high-value (≥ ₱100) or rapid burst (≥ 4/hr by same staff)
            $this->maybeAlertAdminsForPerkSecurity(
                $perk,
                $staff,
                (string) $result['member_name'],
                (string) $result['pass_number'],
                (string) $result['claim_code'],
                (float) $result['estimated_value']
            );
            unset($result['pending_member_notification'], $result['pending_alert']);
        }

        unset($result['estimated_value'], $result['pass_number'], $result['member_name']);

        return $result;
    }

    /**
     * Dispatch member notifications and Admin security alerts collected while inside an outer DB transaction.
     *
     * @param  array<int, array{pending_member_notification?: array<string, mixed>|null, pending_alert?: array<string, mixed>|null}>  $effectsList
     */
    public function dispatchDeferredPerkSideEffects(array $effectsList): void
    {
        foreach ($effectsList as $effects) {
            $member = $effects['pending_member_notification'] ?? null;
            if (is_array($member) && ($member['user'] ?? null) instanceof User) {
                $this->notifyMember(
                    $member['user'],
                    (string) $member['title'],
                    (string) $member['message'],
                    (string) $member['action_url'],
                    (string) $member['action_label']
                );
            }

            $alert = $effects['pending_alert'] ?? null;
            if (
                is_array($alert)
                && ($alert['perk'] ?? null) instanceof ArbiterPassPerk
                && ($alert['staff'] ?? null) instanceof User
            ) {
                $this->maybeAlertAdminsForPerkSecurity(
                    $alert['perk'],
                    $alert['staff'],
                    (string) $alert['member_name'],
                    (string) $alert['pass_number'],
                    (string) $alert['claim_code'],
                    (float) $alert['estimated_value']
                );
            }
        }
    }

    public function voidPerkRedemption(ArbiterPassPerkRedemption $redemption, User $admin, string $reason): ArbiterPassPerkRedemption
    {
        return DB::transaction(function () use ($redemption, $admin, $reason): ArbiterPassPerkRedemption {
            /** @var ArbiterPassPerkRedemption $locked */
            $locked = ArbiterPassPerkRedemption::where('id', $redemption->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === ArbiterPassPerkRedemption::STATUS_VOIDED) {
                throw ValidationException::withMessages([
                    'redemption' => ['This perk redemption is already voided.'],
                ]);
            }

            $locked->update([
                'status' => ArbiterPassPerkRedemption::STATUS_VOIDED,
                'voided_at' => now(),
                'voided_by' => $admin->id,
                'void_reason' => trim($reason),
            ]);

            if ($locked->perk_type === ArbiterPassPerkRedemption::TYPE_BIRTHDAY_DRINK) {
                $pass = ArbiterPass::find($locked->arbiter_pass_id);
                if ($pass && $pass->birthday_drink_claim_code === $locked->claim_code) {
                    $pass->update([
                        'birthday_drink_claimed_year' => null,
                        'birthday_drink_claimed_at' => null,
                        'birthday_drink_claimed_by' => null,
                        'birthday_drink_claim_code' => null,
                    ]);
                }
            }

            if ($locked->perk_id !== null) {
                $perk = ArbiterPassPerk::find($locked->perk_id);
                if ($perk && $perk->perk_kind === ArbiterPassPerk::KIND_CHALLENGE) {
                    $progress = ArbiterPassPerkProgress::where('arbiter_pass_id', $locked->arbiter_pass_id)
                        ->where('perk_id', $perk->id)
                        ->lockForUpdate()
                        ->first();
                    if ($progress) {
                        $progress->update([
                            'current_count' => max(1, (int) $perk->target_count),
                            'completed_cycles' => max(0, (int) $progress->completed_cycles - 1),
                        ]);
                    }
                }
            }

            return $locked->fresh(['arbiterPass', 'user', 'redeemedBy', 'voidedBy']);
        });
    }

    private function maybeAlertAdminsForPerkSecurity(
        ArbiterPassPerk $perk,
        User $staff,
        string $memberName,
        string $passNumber,
        string $claimCode,
        float $estimatedValue
    ): void {
        try {
            $recentByStaff = ArbiterPassPerkRedemption::where('redeemed_by', $staff->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->where('redeemed_at', '>=', now()->subHour())
                ->count();

            $isHighValue = $estimatedValue >= 100.0;
            $isBurst = $recentByStaff >= 4;

            if (!$isHighValue && !$isBurst) {
                return;
            }

            $flag = $isHighValue
                ? 'High-value perk (₱' . number_format($estimatedValue, 2) . ')'
                : "Rapid redemptions ({$recentByStaff} in 1 hr)";

            $admins = User::whereHas('roles', fn ($q) => $q->whereIn('name', ['admin', 'super-admin']))->get();
            $alert = new AppAlertNotification(
                title: "VIP Perk Alert: {$flag}",
                message: "{$staff->name} redeemed '{$perk->title}' for {$memberName} ({$passNumber} · {$claimCode}).",
                type: 'arbiter_pass_security',
                actionUrl: '/manage/admin/arbiter-pass',
                actionLabel: 'Review Perks Log',
                tag: 'arbiter-perk-sec-' . $claimCode,
                data: [
                    'claim_code' => $claimCode,
                    'staff_id' => $staff->id,
                    'estimated_value' => $estimatedValue,
                    'staff_redemptions_last_hour' => $recentByStaff,
                ],
            );

            foreach ($admins as $admin) {
                $admin->notifyNow($alert);
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to dispatch Arbiter Pass security alert', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Consistent POS lookup payload shared between ArbiterPassController and LoyaltyCardService.
     *
     * @return array{
     *   pass: array<string, mixed>,
     *   discount_percent: float,
     *   birthday_drink: array<string, mixed>|null,
     *   taste_profile: array<string, mixed>|null,
     *   monthly_perks: array<int, array<string, mixed>>
     * }
     */
    public function formatPosLookupPayload(ArbiterPass $pass): array
    {
        $cfg = $this->getConfig();
        $pass = $this->syncExpiration($pass);

        $pass->user?->loadMissing('customerProfile');

        return [
            'pass' => $this->formatPass($pass),
            'discount_percent' => $pass->isActive() ? (float) $cfg['discount_percent'] : 0.0,
            'birthday_drink' => $pass->user ? $this->birthdayDrinkStatus($pass->user, $pass) : null,
            'taste_profile' => $pass->user ? app(TasteProfileService::class)->formatPosSummary($pass->user) : null,
            'monthly_perks' => $pass->isActive() ? $this->getPerksForPass($pass) : [],
        ];
    }

    private function notifyMember(?User $user, string $title, string $message, string $actionUrl, string $actionLabel): void
    {
        if (!$user) {
            return;
        }

        try {
            $user->notifyNow(new AppAlertNotification(
                title: $title,
                message: $message,
                type: 'arbiter_pass',
                actionUrl: $actionUrl,
                actionLabel: $actionLabel,
                tag: 'arbiter-pass-' . $user->id,
            ));
        } catch (\Throwable $e) {
            Log::warning('Failed to notify Arbiter Pass member', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
