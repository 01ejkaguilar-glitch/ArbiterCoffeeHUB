<?php

namespace App\Services;

use App\Models\Announcement;
use App\Models\ArbiterPass;
use App\Models\Order;
use App\Models\SystemConfig;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ArbiterPassService
{
    public const CONFIG_KEY = 'arbiter_pass_config';

    public const SHOP_TIMEZONE = 'Asia/Manila';

    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    /**
     * @return array{spend_threshold: float, discount_percent: float, validity_months: int, birthday_window: string}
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
            'discount_percent' => isset($cfg['discount_percent']) && is_numeric($cfg['discount_percent'])
                ? max(0.0, min(50.0, (float) $cfg['discount_percent']))
                : ArbiterPass::DEFAULT_DISCOUNT_PERCENT,
            'validity_months' => isset($cfg['validity_months']) && is_numeric($cfg['validity_months'])
                ? max(1, (int) round((float) $cfg['validity_months']))
                : ArbiterPass::DEFAULT_VALIDITY_MONTHS,
            'birthday_window' => 'birth_month',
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

    public function applyForUser(User $user, ?string $birthday = null): ArbiterPass
    {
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

        if ($existing) {
            $existing->update([
                'status' => ArbiterPass::STATUS_PENDING,
                'qualification_basis' => 'spend',
                'qualifying_spend' => $spend,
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
            'applied_at' => now(),
        ]);

        return $pass->load(['user.customerProfile', 'approvedBy']);
    }

    public function approvePass(ArbiterPass $pass, User $admin, ?string $notes = null): ArbiterPass
    {
        $cfg = $this->getConfig();
        $spend = $this->lifetimeSettledSpend($pass->user);
        $approvedAt = now();
        $cardNumber = $pass->card_number ?: $this->generateUniqueCardNumber($approvedAt);

        $pass->update([
            'status' => ArbiterPass::STATUS_ACTIVE,
            'card_number' => $cardNumber,
            'qualifying_spend' => max((float) $pass->qualifying_spend, $spend),
            'approved_by' => $admin->id,
            'approved_at' => $approvedAt,
            'expires_at' => $approvedAt->copy()->addMonths($cfg['validity_months']),
            'revoked_at' => null,
            'notes' => $notes !== null ? $notes : $pass->notes,
        ]);

        $this->notifyMember(
            $pass->user,
            'Arbiter Pass Approved!',
            "Welcome to the Arbiter Pass VIP Club! Enjoy {$cfg['discount_percent']}% off all orders and a complimentary drink during your birth month.",
            '/account/arbiter-pass',
            'View Arbiter Pass'
        );

        return $pass->fresh(['user.customerProfile', 'approvedBy']);
    }

    public function grantManualPass(User $targetUser, User $admin, ?string $notes = null): ArbiterPass
    {
        $cfg = $this->getConfig();
        $spend = $this->lifetimeSettledSpend($targetUser);
        $existing = ArbiterPass::where('user_id', $targetUser->id)->first();
        $approvedAt = now();

        if ($existing) {
            $cardNumber = $existing->card_number ?: $this->generateUniqueCardNumber($approvedAt);
            $existing->update([
                'status' => ArbiterPass::STATUS_ACTIVE,
                'card_number' => $cardNumber,
                'qualification_basis' => 'manual',
                'qualifying_spend' => $spend,
                'approved_by' => $admin->id,
                'approved_at' => $approvedAt,
                'expires_at' => $approvedAt->copy()->addMonths($cfg['validity_months']),
                'revoked_at' => null,
                'notes' => $notes !== null ? $notes : $existing->notes,
            ]);
            $pass = $existing;
        } else {
            $pass = ArbiterPass::create([
                'user_id' => $targetUser->id,
                'pass_number' => $this->generateUniquePassNumber(),
                'card_number' => $this->generateUniqueCardNumber($approvedAt),
                'status' => ArbiterPass::STATUS_ACTIVE,
                'qualification_basis' => 'manual',
                'qualifying_spend' => $spend,
                'applied_at' => $approvedAt,
                'approved_by' => $admin->id,
                'approved_at' => $approvedAt,
                'expires_at' => $approvedAt->copy()->addMonths($cfg['validity_months']),
                'notes' => $notes,
            ]);
        }

        $this->notifyMember(
            $targetUser,
            'Arbiter Pass Activated!',
            "You've been granted an Arbiter Pass VIP Membership. Enjoy {$cfg['discount_percent']}% off all orders for 1 year!",
            '/account/arbiter-pass',
            'View Arbiter Pass'
        );

        return $pass->fresh(['user.customerProfile', 'approvedBy']);
    }

    public function renewPass(ArbiterPass $pass, User $admin): ArbiterPass
    {
        $cfg = $this->getConfig();
        $base = ($pass->expires_at && $pass->expires_at->isFuture()) ? $pass->expires_at->copy() : now();

        $pass->update([
            'status' => ArbiterPass::STATUS_ACTIVE,
            'approved_by' => $admin->id,
            'expires_at' => $base->addMonths($cfg['validity_months']),
            'revoked_at' => null,
        ]);

        $this->notifyMember(
            $pass->user,
            'Arbiter Pass Renewed',
            'Your Arbiter Pass VIP Membership has been renewed for another 12 months.',
            '/account/arbiter-pass',
            'View Pass'
        );

        return $pass->fresh(['user.customerProfile', 'approvedBy']);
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
     * @return array{claim_code: string, claimed_at: string, pass: array<string, mixed>}
     */
    public function redeemBirthdayDrink(ArbiterPass $pass, ?User $staffUser = null): array
    {
        return DB::transaction(function () use ($pass, $staffUser): array {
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
            $locked->update([
                'birthday_drink_claimed_year' => (int) $manilaNow->year,
                'birthday_drink_claimed_at' => now(),
                'birthday_drink_claimed_by' => $staffUser?->id,
                'birthday_drink_claim_code' => $claimCode,
            ]);

            $this->notifyMember(
                $user,
                'Happy Birthday from Arbiter!',
                "Your complimentary birthday drink has been redeemed (Code: {$claimCode}). Enjoy!",
                '/account/arbiter-pass',
                'View Pass'
            );

            return [
                'claim_code' => $claimCode,
                'claimed_at' => $locked->birthday_drink_claimed_at->toIso8601String(),
                'pass' => $this->formatPass($locked->fresh(['user.customerProfile', 'approvedBy'])),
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
    public function formatPass(ArbiterPass $pass): array
    {
        $pass->loadMissing(['user.customerProfile', 'approvedBy']);
        $pass = $this->syncExpiration($pass);
        $pass = $this->ensureCardNumber($pass);
        $user = $pass->user;

        return [
            'id' => $pass->id,
            'user_id' => $pass->user_id,
            'pass_number' => $pass->pass_number,
            'card_number' => $pass->card_number,
            'status' => $pass->status,
            'is_active' => $pass->isActive(),
            'qualification_basis' => $pass->qualification_basis,
            'qualifying_spend' => (float) $pass->qualifying_spend,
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
     *   birthday_drink: array<string, mixed>|null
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
