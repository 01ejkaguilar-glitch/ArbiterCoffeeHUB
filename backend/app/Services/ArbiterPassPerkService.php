<?php

namespace App\Services;

use App\Models\ArbiterPass;
use App\Models\ArbiterPassPerk;
use App\Models\ArbiterPassPerkProgress;
use App\Models\ArbiterPassPerkRedemption;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ArbiterPassPerkService
{
    public const SHOP_TIMEZONE = 'Asia/Manila';

    public function __construct(private ArbiterPassLedgerService $ledger)
    {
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
            if ($locked->status === ArbiterPass::STATUS_ACTIVE && $locked->isExpired()) {
                $locked->status = ArbiterPass::STATUS_EXPIRED;
                $locked->save();
            }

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
        $result = DB::transaction(function () use ($pass, $perk, $staff, $overrideValue, $notes, $security): array {
            /** @var ArbiterPass $locked */
            $locked = ArbiterPass::where('id', $pass->id)->with('user')->lockForUpdate()->firstOrFail();
            if ($locked->status === ArbiterPass::STATUS_ACTIVE && $locked->isExpired()) {
                $locked->status = ArbiterPass::STATUS_EXPIRED;
                $locked->save();
            }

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
                'redemption' => $this->ledger->formatPerkRedemption($redemption),
                'perk' => $this->formatCatalogPerk($perk, $locked, $manila, $usesCount + 1, $progress, $todayUsesCount + 1),
            ];
        });

        $deferSideEffects = (bool) ($security['defer_side_effects'] ?? false);
        if (!$deferSideEffects) {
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

            return $locked->fresh(['arbiterPass', 'user', 'redeemedBy', 'voidedBy', 'order:id,order_number']);
        });
    }

    public function maybeAlertAdminsForPerkSecurity(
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
