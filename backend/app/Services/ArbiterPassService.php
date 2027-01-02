<?php

namespace App\Services;

use App\Models\Announcement;
use App\Models\ArbiterPass;
use App\Models\ArbiterPassPayment;
use App\Models\ArbiterPassPerk;
use App\Models\ArbiterPassPerkProgress;
use App\Models\ArbiterPassPerkRedemption;
use App\Models\Order;
use App\Models\SystemConfig;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ArbiterPassService
{
    public const CONFIG_KEY = 'arbiter_pass_config';

    public const SHOP_TIMEZONE = 'Asia/Manila';

    public const EARLY_RENEWAL_WINDOW_DAYS = 30;

    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    private ArbiterPassLedgerService $ledger;

    private ArbiterPassPerkService $perks;

    public function __construct(
        ?ArbiterPassLedgerService $ledger = null,
        ?ArbiterPassPerkService $perks = null
    ) {
        $this->ledger = $ledger ?? app(ArbiterPassLedgerService::class);
        $this->perks = $perks ?? app(ArbiterPassPerkService::class);
    }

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
     * Allows active members within 30 days of expiry (or expired members) to submit a renewal request
     * without interrupting active VIP benefits.
     */
    public function requestRenewalForUser(
        User $user,
        ?string $paymentMethod = null,
        ?string $paymentReference = null
    ): ArbiterPass {
        $pass = ArbiterPass::where('user_id', $user->id)->first();
        if (!$pass) {
            throw ValidationException::withMessages([
                'pass' => ['No Arbiter Pass found for your account.'],
            ]);
        }

        $pass = $this->syncExpiration($pass);
        if (!in_array($pass->status, [ArbiterPass::STATUS_ACTIVE, ArbiterPass::STATUS_EXPIRED], true)) {
            throw ValidationException::withMessages([
                'pass' => ['Only active or expired Arbiter Passes are eligible for renewal.'],
            ]);
        }

        if ($pass->isActive() && $pass->expires_at !== null && $pass->expires_at->gt(now()->addDays(self::EARLY_RENEWAL_WINDOW_DAYS))) {
            $daysLeft = (int) now()->diffInDays($pass->expires_at);
            throw ValidationException::withMessages([
                'pass' => ["Early renewal opens within 30 days of expiry ({$daysLeft} days remaining)."],
            ]);
        }

        $cfg = $this->getConfig();
        $normalizedMethod = in_array($paymentMethod, ['counter', 'gcash'], true) ? $paymentMethod : 'counter';
        $normalizedRef = ($paymentReference !== null && trim($paymentReference) !== '')
            ? trim($paymentReference)
            : null;

        $pass->update([
            'renewal_requested_at' => now(),
            'renewal_payment_method' => $normalizedMethod,
            'renewal_payment_reference' => $normalizedRef,
            'renewal_fee_amount' => $cfg['renewal_fee'],
        ]);

        return $pass->fresh(['user.customerProfile', 'approvedBy']);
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

            $isWaived = (bool) ($paymentInput['waive_fee'] ?? false)
                || ($paymentInput['payment_method'] ?? null) === ArbiterPassPayment::METHOD_WAIVED;

            if ($isWaived) {
                $amount = 0.0;
                $method = ArbiterPassPayment::METHOD_WAIVED;
                $reference = null;
            } else {
                $rawAmount = $paymentInput['fee_amount'] ?? ($locked->renewal_fee_amount ?? $cfg['renewal_fee']);
                $amount = is_numeric($rawAmount) ? max(0.0, round((float) $rawAmount, 2)) : (float) $cfg['renewal_fee'];
                $defaultMethod = $locked->renewal_payment_method === 'gcash'
                    ? ArbiterPassPayment::METHOD_GCASH
                    : ArbiterPassPayment::METHOD_CASH;
                $rawMethod = $paymentInput['payment_method'] ?? $defaultMethod;
                $method = in_array($rawMethod, [
                    ArbiterPassPayment::METHOD_CASH,
                    ArbiterPassPayment::METHOD_GCASH,
                    ArbiterPassPayment::METHOD_BANK_TRANSFER,
                    ArbiterPassPayment::METHOD_WAIVED,
                ], true) ? $rawMethod : ArbiterPassPayment::METHOD_CASH;
                $rawRef = $paymentInput['payment_reference'] ?? $locked->renewal_payment_reference;
                $reference = ($rawRef !== null && trim((string) $rawRef) !== '') ? trim((string) $rawRef) : null;
            }

            $locked->update([
                'status' => ArbiterPass::STATUS_ACTIVE,
                'approved_by' => $admin->id,
                'expires_at' => $newExpiresAt,
                'revoked_at' => null,
                'renewal_requested_at' => null,
                'renewal_payment_method' => null,
                'renewal_payment_reference' => null,
                'renewal_fee_amount' => null,
            ]);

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
     * @param  array<string, mixed>|null  $preloadedStats
     * @return array<string, mixed>
     */
    public function formatPass(ArbiterPass $pass, ?array $preloadedStats = null): array
    {
        $pass->loadMissing(['user.customerProfile', 'approvedBy']);
        $pass = $this->syncExpiration($pass);
        $pass = $this->ensureCardNumber($pass);
        $user = $pass->user;

        if ($preloadedStats !== null) {
            $totalFeesPaid = (float) ($preloadedStats['total_fees_paid'] ?? 0.0);
            $hasLegacy = (bool) ($preloadedStats['has_legacy'] ?? false);
            $hasWaived = (bool) ($preloadedStats['has_waived'] ?? false);
            $totalDiscountsGranted = (float) ($preloadedStats['total_discounts_granted'] ?? 0.0);
            $discountedOrdersCount = (int) ($preloadedStats['discounted_orders_count'] ?? 0);
            $perksRedeemedCount = (int) ($preloadedStats['perks_redeemed_count'] ?? 0);
        } else {
            $paidPayments = ArbiterPassPayment::where('arbiter_pass_id', $pass->id)
                ->where('status', ArbiterPassPayment::STATUS_PAID)
                ->orderByDesc('paid_at')
                ->get(['amount', 'payment_method', 'is_legacy']);

            $totalFeesPaid = round((float) $paidPayments->sum('amount'), 2);
            $hasLegacy = $paidPayments->contains(fn (ArbiterPassPayment $p) => (bool) $p->is_legacy);
            $hasWaived = $paidPayments->contains(fn (ArbiterPassPayment $p) => $p->payment_method === ArbiterPassPayment::METHOD_WAIVED);

            $discountQuery = Order::query()
                ->settledSales()
                ->where('discount_type', 'arbiter_pass')
                ->where('arbiter_pass_id', $pass->id);
            $totalDiscountsGranted = round((float) (clone $discountQuery)->sum('discount_amount'), 2);
            $discountedOrdersCount = (clone $discountQuery)->count();
            $perksRedeemedCount = ArbiterPassPerkRedemption::where('arbiter_pass_id', $pass->id)
                ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
                ->count();
        }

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

        $daysUntilExpiry = $pass->expires_at !== null
            ? (int) floor((float) now()->diffInSeconds($pass->expires_at, false) / 86400)
            : null;
        $renewalEligible = $pass->status === ArbiterPass::STATUS_EXPIRED
            || ($pass->isActive() && $pass->expires_at !== null && $pass->expires_at->lte(now()->addDays(self::EARLY_RENEWAL_WINDOW_DAYS)));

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
            'renewal_requested_at' => $pass->renewal_requested_at?->toIso8601String(),
            'renewal_payment_method' => $pass->renewal_payment_method,
            'renewal_payment_reference' => $pass->renewal_payment_reference,
            'renewal_fee_amount' => $pass->renewal_fee_amount !== null ? (float) $pass->renewal_fee_amount : null,
            'days_until_expiry' => $daysUntilExpiry,
            'renewal_eligible' => $renewalEligible,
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

    // -------------------------------------------------------------------------
    // Delegated Ledger & Reporting methods (ArbiterPassLedgerService)
    // -------------------------------------------------------------------------

    /**
     * @param  Collection<int, ArbiterPass>  $passes
     * @return array<int, array<string, mixed>>
     */
    public function batchLoadPassStats(Collection $passes): array
    {
        return $this->ledger->batchLoadPassStats($passes);
    }

    /**
     * @return array<string, mixed>
     */
    public function formatPayment(ArbiterPassPayment $payment): array
    {
        return $this->ledger->formatPayment($payment);
    }

    /**
     * @return array<string, mixed>
     */
    public function formatPerkRedemption(ArbiterPassPerkRedemption $perk): array
    {
        return $this->ledger->formatPerkRedemption($perk);
    }

    /**
     * @return array<string, mixed>
     */
    public function getCustomerPerksHistory(User $user, ?ArbiterPass $pass): array
    {
        return $this->ledger->getCustomerPerksHistory($user, $pass);
    }

    /**
     * @return array<string, mixed>
     */
    public function getAdminFinancialReport(
        ?string $range = 'all',
        ?string $search = null,
        ?string $paymentMethod = null,
        ?string $entryType = null
    ): array {
        return $this->ledger->getAdminFinancialReport($range, $search, $paymentMethod, $entryType);
    }

    // -------------------------------------------------------------------------
    // Delegated Catalog Perk & Security methods (ArbiterPassPerkService)
    // -------------------------------------------------------------------------

    /**
     * @return array<int, string>
     */
    public function resolveCategoryNamesMap(): array
    {
        return $this->perks->resolveCategoryNamesMap();
    }

    /**
     * @return array<int, int>
     */
    public function normalizeCategoryIds(mixed $raw): array
    {
        return $this->perks->normalizeCategoryIds($raw);
    }

    /**
     * @return array{active: bool, reason: string|null}
     */
    public function isPerkWindowActiveNow(ArbiterPassPerk $perk, ?Carbon $now = null): array
    {
        return $this->perks->isPerkWindowActiveNow($perk, $now);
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
        return $this->perks->formatCatalogPerk(
            $perk,
            $pass,
            $now,
            $redemptionsCount,
            $progress,
            $todayRedemptionsCount,
            $categoryNameMap
        );
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getPerksForPass(?ArbiterPass $pass, ?Carbon $now = null): array
    {
        return $this->perks->getPerksForPass($pass, $now);
    }

    /**
     * @return array{message: string, perk: array<string, mixed>}
     */
    public function incrementChallengePerk(ArbiterPass $pass, ArbiterPassPerk $perk, User $staff, int $delta = 1): array
    {
        return $this->perks->incrementChallengePerk($pass, $perk, $staff, $delta);
    }

    /**
     * @param  array<string, mixed>  $security
     * @return array<string, mixed>
     */
    public function redeemCatalogPerk(
        ArbiterPass $pass,
        ArbiterPassPerk $perk,
        User $staff,
        ?float $overrideValue = null,
        ?string $notes = null,
        array $security = []
    ): array {
        return $this->perks->redeemCatalogPerk($pass, $perk, $staff, $overrideValue, $notes, $security);
    }

    /**
     * @param  array<int, array{pending_member_notification?: array<string, mixed>|null, pending_alert?: array<string, mixed>|null}>  $effectsList
     */
    public function dispatchDeferredPerkSideEffects(array $effectsList): void
    {
        $this->perks->dispatchDeferredPerkSideEffects($effectsList);
    }

    public function voidPerkRedemption(ArbiterPassPerkRedemption $redemption, User $admin, string $reason): ArbiterPassPerkRedemption
    {
        return $this->perks->voidPerkRedemption($redemption, $admin, $reason);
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
