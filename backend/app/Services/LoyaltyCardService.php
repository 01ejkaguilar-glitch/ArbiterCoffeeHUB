<?php

namespace App\Services;

use App\Models\LoyaltyCard;
use App\Models\LoyaltyStamp;
use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class LoyaltyCardService
{
    private const CARD_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public const REWARD_META = [
        'starter' => [
            'type' => 'starter',
            'stamp_required' => LoyaltyCard::STARTER_MILESTONE,
            'title' => 'Complimentary Selected Starter',
            'description' => 'Enjoy 1 complimentary selected Starter when you reach your 5th stamp.',
            'prefix' => 'STR',
        ],
        'coffee' => [
            'type' => 'coffee',
            'stamp_required' => LoyaltyCard::COFFEE_MILESTONE,
            'title' => 'Complimentary Coffee of Any Choice',
            'description' => 'Enjoy 1 complimentary Coffee of any choice when you complete your 10th stamp.',
            'prefix' => 'COF',
        ],
    ];

    /**
     * Generate a unique human-readable card number (e.g. ARB-00042-K7MP).
     */
    public function generateCardNumber(User $user): string
    {
        $paddedId = str_pad((string) $user->id, 5, '0', STR_PAD_LEFT);

        for ($attempt = 0; $attempt < 20; $attempt++) {
            $suffix = $this->randomCode(4);
            $cardNumber = "ARB-{$paddedId}-{$suffix}";
            if (!LoyaltyCard::where('card_number', $cardNumber)->exists()) {
                return $cardNumber;
            }
        }

        return 'ARB-' . $paddedId . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5));
    }

    /**
     * Resolve the customer's active loyalty card, expiring stale cards and rolling over completed ones.
     */
    public function getOrCreateActiveCard(User $user, bool $rolloverIfFull = false): LoyaltyCard
    {
        $activeCards = LoyaltyCard::where('user_id', $user->id)
            ->where('status', 'active')
            ->orderByDesc('id')
            ->get();

        $usable = null;

        foreach ($activeCards as $card) {
            if ($card->isExpired()) {
                $card->status = 'expired';
                $card->save();
                continue;
            }

            if ($card->stamps_count >= LoyaltyCard::MAX_STAMPS) {
                $bothClaimed = $card->starter_claimed_at !== null && $card->coffee_claimed_at !== null;
                if ($bothClaimed || $rolloverIfFull) {
                    $card->status = 'completed';
                    if ($card->completed_at === null) {
                        $card->completed_at = now();
                    }
                    $card->save();
                    continue;
                }
            }

            if ($usable === null) {
                $usable = $card;
            }
        }

        if ($usable !== null) {
            return $usable;
        }

        return LoyaltyCard::create([
            'user_id' => $user->id,
            'card_number' => $this->generateCardNumber($user),
            'status' => 'active',
            'stamps_count' => 0,
        ]);
    }

    /**
     * Check whether an order qualifies for a loyalty stamp and award at most 1 stamp per order.
     */
    public function awardStampForOrder(Order $order, ?int $stampedByUserId = null): ?LoyaltyStamp
    {
        if (!app(PlatformStatusService::class)->isEnabled('loyalty_auto_stamp_enabled', true)) {
            return null;
        }

        if (!$this->orderQualifies($order)) {
            return null;
        }

        $user = User::find($order->user_id);
        if (!$user) {
            return null;
        }

        /** @var array{card: LoyaltyCard, stamp: LoyaltyStamp}|null $result */
        $result = DB::transaction(function () use ($order, $user, $stampedByUserId): ?array {
            $existing = LoyaltyStamp::where('order_id', $order->id)->first();
            if ($existing) {
                if ($stampedByUserId !== null && $existing->stamped_by === null) {
                    $existing->stamped_by = $stampedByUserId;
                    $existing->save();
                }
                return null;
            }

            $activeCard = $this->getOrCreateActiveCard($user, true);

            /** @var LoyaltyCard $card */
            $card = LoyaltyCard::where('id', $activeCard->id)->lockForUpdate()->firstOrFail();

            if ($card->isExpired() || $card->stamps_count >= LoyaltyCard::MAX_STAMPS) {
                $card = $this->getOrCreateActiveCard($user, true);
                $card = LoyaltyCard::where('id', $card->id)->lockForUpdate()->firstOrFail();
            }

            $nextStamp = $card->stamps_count + 1;
            $now = now();

            if ($card->issued_at === null) {
                $card->issued_at = $now;
                $card->expires_at = $now->copy()->addMonths(LoyaltyCard::VALIDITY_MONTHS);
            }

            $card->stamps_count = $nextStamp;
            if ($nextStamp >= LoyaltyCard::MAX_STAMPS && $card->completed_at === null) {
                $card->completed_at = $now;
            }
            $card->save();

            $source = str_starts_with((string) $order->order_number, 'POS-') ? 'pos_order' : 'online_order';

            $stamp = LoyaltyStamp::create([
                'loyalty_card_id' => $card->id,
                'order_id' => $order->id,
                'stamped_by' => $stampedByUserId ?? $order->barista_id,
                'stamp_number' => $nextStamp,
                'order_amount' => round((float) $order->total_amount, 2),
                'source' => $source,
                'notes' => "Order {$order->order_number} ({$order->order_type})",
                'stamped_at' => $now,
            ]);

            return ['card' => $card, 'stamp' => $stamp];
        });

        if ($result !== null) {
            try {
                app(ReminderService::class)->notifyLoyaltyStampAwarded($result['card'], $result['stamp'], $order);
            } catch (\Throwable) {
                // Never block stamp creation on notification errors
            }

            return $result['stamp'];
        }

        return null;
    }

    /**
     * Revoke any stamp earned by a cancelled or voided order and recalculate card state.
     */
    public function revokeStampForOrder(Order $order): bool
    {
        return DB::transaction(function () use ($order): bool {
            $stamp = LoyaltyStamp::where('order_id', $order->id)->first();
            if (!$stamp) {
                return false;
            }

            /** @var LoyaltyCard|null $card */
            $card = LoyaltyCard::where('id', $stamp->loyalty_card_id)->lockForUpdate()->first();
            $stamp->delete();

            if ($card) {
                $remaining = $card->stamps()->orderBy('stamped_at')->orderBy('id')->get();
                $count = 0;
                foreach ($remaining as $entry) {
                    $count++;
                    if ($entry->stamp_number !== $count) {
                        $entry->stamp_number = $count;
                        $entry->save();
                    }
                }

                $card->stamps_count = $count;
                if ($count === 0) {
                    $card->issued_at = null;
                    $card->expires_at = null;
                    $card->completed_at = null;
                    if ($card->status === 'completed') {
                        $card->status = 'active';
                    }
                } elseif ($count < LoyaltyCard::MAX_STAMPS) {
                    $card->completed_at = null;
                    if ($card->status === 'completed' && !$card->isExpired()) {
                        $card->status = 'active';
                    }
                }
                $card->save();
            }

            return true;
        });
    }

    /**
     * Claim a milestone reward ('starter' on 5th stamp or 'coffee' on 10th stamp).
     *
     * @return array{reward_type: string, title: string, claim_code: string, claimed_at: string, card: array<string, mixed>}
     */
    public function claimReward(LoyaltyCard $card, string $rewardType, ?User $staffUser = null): array
    {
        $normalized = strtolower(trim($rewardType));
        if (!isset(self::REWARD_META[$normalized])) {
            throw new InvalidArgumentException('Invalid reward type. Expected "starter" or "coffee".');
        }

        $meta = self::REWARD_META[$normalized];

        return DB::transaction(function () use ($card, $normalized, $meta, $staffUser): array {
            /** @var LoyaltyCard $locked */
            $locked = LoyaltyCard::where('id', $card->id)->lockForUpdate()->firstOrFail();

            if ($locked->isExpired()) {
                if ($locked->status === 'active') {
                    $locked->status = 'expired';
                    $locked->save();
                }
                throw new InvalidArgumentException('This loyalty card has expired and its rewards can no longer be claimed.');
            }

            if ($locked->stamps_count < $meta['stamp_required']) {
                throw new InvalidArgumentException("You need {$meta['stamp_required']} stamps to unlock this reward.");
            }

            $claimedAtField = "{$normalized}_claimed_at";
            $claimedByField = "{$normalized}_claimed_by";
            $claimCodeField = "{$normalized}_claim_code";

            if ($locked->{$claimedAtField} !== null) {
                throw new InvalidArgumentException("The {$meta['title']} has already been claimed on this card.");
            }

            $now = Carbon::now();
            $claimCode = $meta['prefix'] . '-' . $this->randomCode(4);

            $locked->{$claimedAtField} = $now;
            $locked->{$claimedByField} = $staffUser?->id;
            $locked->{$claimCodeField} = $claimCode;

            if (
                $locked->stamps_count >= LoyaltyCard::MAX_STAMPS
                && $locked->starter_claimed_at !== null
                && $locked->coffee_claimed_at !== null
            ) {
                $locked->status = 'completed';
                if ($locked->completed_at === null) {
                    $locked->completed_at = $now;
                }
            }

            $locked->save();
            $locked->load('stamps.order');

            return [
                'reward_type' => $normalized,
                'title' => $meta['title'],
                'claim_code' => $claimCode,
                'claimed_at' => $now->toIso8601String(),
                'card' => $this->formatCard($locked),
            ];
        });
    }

    /**
     * Find a loyalty card holder by card number or email (used by Staff POS).
     *
     * @return array<string, mixed>|null
     */
    public function lookupByIdentifier(string $query): ?array
    {
        $trimmed = trim($query);
        if ($trimmed === '') {
            return null;
        }

        $card = LoyaltyCard::with('user')
            ->whereRaw('UPPER(card_number) = ?', [strtoupper($trimmed)])
            ->first();

        $user = $card?->user;

        if (!$user) {
            $user = User::whereRaw('LOWER(email) = ?', [strtolower($trimmed)])->first();
        }

        if (!$user) {
            return null;
        }

        $summary = $this->formatCustomerSummary($user);
        $passService = app(ArbiterPassService::class);
        $activePass = $passService->getActivePassForUser($user);

        $user->loadMissing('customerProfile');

        return [
            'customer' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
            'card' => $summary['card'],
            'unclaimed_rewards' => $summary['unclaimed_rewards'],
            'rules' => $summary['rules'],
            'arbiter_pass' => $activePass ? $passService->formatPosLookupPayload($activePass) : null,
            'taste_profile' => app(TasteProfileService::class)->formatPosSummary($user),
        ];
    }

    /**
     * Build the full customer-facing loyalty card summary payload.
     *
     * @return array<string, mixed>
     */
    public function formatCustomerSummary(User $user): array
    {
        $activeCard = $this->getOrCreateActiveCard($user, false);
        $activeCard->load('stamps.order');

        // Refresh expired status on older completed/active cards before querying history.
        LoyaltyCard::where('user_id', $user->id)
            ->where('status', 'active')
            ->where('id', '!=', $activeCard->id)
            ->whereNotNull('expires_at')
            ->where('expires_at', '<', now())
            ->update(['status' => 'expired']);

        /** @var Collection<int, LoyaltyCard> $otherCards */
        $otherCards = LoyaltyCard::where('user_id', $user->id)
            ->where('id', '!=', $activeCard->id)
            ->with('stamps.order')
            ->orderByDesc('id')
            ->limit(10)
            ->get();

        $unclaimedRewards = [];
        foreach ($otherCards as $oldCard) {
            if ($oldCard->isExpired()) {
                continue;
            }
            foreach (['starter', 'coffee'] as $type) {
                $meta = self::REWARD_META[$type];
                $claimedAt = $oldCard->{"{$type}_claimed_at"};
                if ($oldCard->stamps_count >= $meta['stamp_required'] && $claimedAt === null) {
                    $unclaimedRewards[] = [
                        'card_id' => $oldCard->id,
                        'card_number' => $oldCard->card_number,
                        'reward_type' => $type,
                        'title' => $meta['title'],
                        'description' => $meta['description'],
                        'expires_at' => $oldCard->expires_at?->toIso8601String(),
                    ];
                }
            }
        }

        return [
            'card' => $this->formatCard($activeCard),
            'unclaimed_rewards' => $unclaimedRewards,
            'past_cards' => $otherCards->map(fn (LoyaltyCard $c): array => $this->formatCard($c))->values()->all(),
            'rules' => [
                'min_order_amount' => LoyaltyCard::MIN_ORDER_AMOUNT,
                'max_stamps' => LoyaltyCard::MAX_STAMPS,
                'max_stamps_per_order' => 1,
                'validity_months' => LoyaltyCard::VALIDITY_MONTHS,
                'eligible_order_types' => LoyaltyCard::ELIGIBLE_ORDER_TYPES,
                'starter_milestone' => LoyaltyCard::STARTER_MILESTONE,
                'coffee_milestone' => LoyaltyCard::COFFEE_MILESTONE,
                'terms_url' => '/loyalty-terms',
            ],
        ];
    }

    /**
     * Format a single LoyaltyCard model into its API representation.
     *
     * @return array<string, mixed>
     */
    public function formatCard(LoyaltyCard $card): array
    {
        $daysRemaining = null;
        $isExpiringSoon = false;
        if ($card->expires_at !== null) {
            $diff = (int) ceil(now()->diffInRealSeconds($card->expires_at, false) / 86400);
            $daysRemaining = max(0, $diff);
            $isExpiringSoon = $diff >= 0 && $diff <= 30 && !$card->isExpired();
        }

        $milestones = [];
        foreach (['starter', 'coffee'] as $type) {
            $meta = self::REWARD_META[$type];
            $claimedAt = $card->{"{$type}_claimed_at"};
            $milestones[] = [
                'type' => $type,
                'stamp_required' => $meta['stamp_required'],
                'title' => $meta['title'],
                'description' => $meta['description'],
                'unlocked' => $card->stamps_count >= $meta['stamp_required'],
                'claimed' => $claimedAt !== null,
                'claimed_at' => $claimedAt?->toIso8601String(),
                'claim_code' => $card->{"{$type}_claim_code"},
            ];
        }

        $stamps = $card->stamps->map(function (LoyaltyStamp $stamp): array {
            return [
                'id' => $stamp->id,
                'stamp_number' => $stamp->stamp_number,
                'order_id' => $stamp->order_id,
                'order_number' => $stamp->order?->order_number,
                'order_amount' => $stamp->order_amount !== null ? (float) $stamp->order_amount : null,
                'source' => $stamp->source,
                'notes' => $stamp->notes,
                'stamped_at' => $stamp->stamped_at?->toIso8601String(),
            ];
        })->values()->all();

        return [
            'id' => $card->id,
            'card_number' => $card->card_number,
            'status' => $card->isExpired() ? 'expired' : $card->status,
            'stamps_count' => $card->stamps_count,
            'max_stamps' => LoyaltyCard::MAX_STAMPS,
            'stamps_remaining' => max(0, LoyaltyCard::MAX_STAMPS - $card->stamps_count),
            'issued_at' => $card->issued_at?->toIso8601String(),
            'expires_at' => $card->expires_at?->toIso8601String(),
            'days_remaining' => $daysRemaining,
            'is_expiring_soon' => $isExpiringSoon,
            'completed_at' => $card->completed_at?->toIso8601String(),
            'stamps' => $stamps,
            'milestones' => $milestones,
        ];
    }

    public function orderQualifies(Order $order): bool
    {
        if ($order->user_id === null) {
            return false;
        }

        if ($order->status === 'cancelled') {
            return false;
        }

        if (!in_array($order->order_type, LoyaltyCard::ELIGIBLE_ORDER_TYPES, true)) {
            return false;
        }

        if ($order->payment_status !== 'paid' && $order->status !== 'completed') {
            return false;
        }

        return (float) $order->total_amount >= LoyaltyCard::MIN_ORDER_AMOUNT;
    }

    private function randomCode(int $length): string
    {
        $max = strlen(self::CARD_CODE_ALPHABET) - 1;
        $code = '';
        for ($i = 0; $i < $length; $i++) {
            $code .= self::CARD_CODE_ALPHABET[random_int(0, $max)];
        }

        return $code;
    }
}
