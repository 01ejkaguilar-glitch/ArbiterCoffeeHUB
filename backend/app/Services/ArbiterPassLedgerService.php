<?php

namespace App\Services;

use App\Models\ArbiterPass;
use App\Models\ArbiterPassPayment;
use App\Models\ArbiterPassPerkRedemption;
use App\Models\Order;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class ArbiterPassLedgerService
{
    public const SHOP_TIMEZONE = 'Asia/Manila';

    /**
     * Batch-load fee, discount, and perk stats for a collection of passes (eliminates N+1 in adminIndex).
     *
     * @param  Collection<int, ArbiterPass>  $passes
     * @return array<int, array{
     *   total_fees_paid: float,
     *   has_legacy: bool,
     *   has_waived: bool,
     *   total_discounts_granted: float,
     *   discounted_orders_count: int,
     *   perks_redeemed_count: int
     * }>
     */
    public function batchLoadPassStats(Collection $passes): array
    {
        $passIds = $passes->pluck('id')->map(fn ($id) => (int) $id)->filter()->values()->all();
        if (count($passIds) === 0) {
            return [];
        }

        $stats = [];
        foreach ($passIds as $id) {
            $stats[$id] = [
                'total_fees_paid' => 0.0,
                'has_legacy' => false,
                'has_waived' => false,
                'total_discounts_granted' => 0.0,
                'discounted_orders_count' => 0,
                'perks_redeemed_count' => 0,
            ];
        }

        // 1. Grouped paid payments (amount sum + legacy / waived flags)
        $paymentRows = ArbiterPassPayment::query()
            ->whereIn('arbiter_pass_id', $passIds)
            ->where('status', ArbiterPassPayment::STATUS_PAID)
            ->selectRaw(
                'arbiter_pass_id, '
                . 'SUM(amount) as total_paid, '
                . 'MAX(CASE WHEN is_legacy = 1 THEN 1 ELSE 0 END) as has_legacy, '
                . 'MAX(CASE WHEN payment_method = ? THEN 1 ELSE 0 END) as has_waived',
                [ArbiterPassPayment::METHOD_WAIVED]
            )
            ->groupBy('arbiter_pass_id')
            ->get();

        foreach ($paymentRows as $row) {
            $pid = (int) $row->arbiter_pass_id;
            if (isset($stats[$pid])) {
                $stats[$pid]['total_fees_paid'] = round((float) $row->total_paid, 2);
                $stats[$pid]['has_legacy'] = (bool) $row->has_legacy;
                $stats[$pid]['has_waived'] = (bool) $row->has_waived;
            }
        }

        // 2. Grouped settled VIP discounted orders
        $orderRows = Order::query()
            ->settledSales()
            ->where('discount_type', 'arbiter_pass')
            ->whereIn('arbiter_pass_id', $passIds)
            ->selectRaw('arbiter_pass_id, SUM(discount_amount) as total_discount, COUNT(*) as orders_cnt')
            ->groupBy('arbiter_pass_id')
            ->get();

        foreach ($orderRows as $row) {
            $pid = (int) $row->arbiter_pass_id;
            if (isset($stats[$pid])) {
                $stats[$pid]['total_discounts_granted'] = round((float) $row->total_discount, 2);
                $stats[$pid]['discounted_orders_count'] = (int) $row->orders_cnt;
            }
        }

        // 3. Grouped non-voided perk redemptions
        $perkRows = ArbiterPassPerkRedemption::query()
            ->whereIn('arbiter_pass_id', $passIds)
            ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED)
            ->selectRaw('arbiter_pass_id, COUNT(*) as perks_cnt')
            ->groupBy('arbiter_pass_id')
            ->get();

        foreach ($perkRows as $row) {
            $pid = (int) $row->arbiter_pass_id;
            if (isset($stats[$pid])) {
                $stats[$pid]['perks_redeemed_count'] = (int) $row->perks_cnt;
            }
        }

        return $stats;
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
     * Customer-facing perks, completed VIP discounts, and membership fee receipts.
     *
     * @return array<string, mixed>
     */
    public function getCustomerPerksHistory(User $user, ?ArbiterPass $pass): array
    {
        $ordersBase = Order::query()
            ->settledSales()
            ->where('user_id', $user->id)
            ->where('discount_type', 'arbiter_pass')
            ->where('discount_amount', '>', 0);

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
        $perkRows = ArbiterPassPerkRedemption::with(['arbiterPass', 'user', 'redeemedBy', 'voidedBy', 'order:id,order_number'])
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
     * Excludes order-linked cash-off perks from `perks_estimated_value` to avoid double-counting against `discounts_granted`.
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

        // 2. Settled VIP orders & discounts (includes stacked fixed-peso perk discounts)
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

        // 3. Perk redemptions (KPI counts exclude voided; comp value excludes cash-off perks already in orders.discount_amount)
        $perksKpiBase = ArbiterPassPerkRedemption::query()
            ->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED);
        if ($windowStart) {
            $perksKpiBase->where('redeemed_at', '>=', $windowStart);
        }
        $perksRedeemedCount = (clone $perksKpiBase)->count();

        $compPerksValue = round((float) (clone $perksKpiBase)
            ->where(function ($q): void {
                $q->whereNull('order_id')
                    ->orWhereNull('perk_id')
                    ->orWhereHas('perk', function ($pq): void {
                        $pq->where('is_free_item', true)
                            ->orWhere('discount_amount', '<=', 0);
                    });
            })
            ->sum('estimated_value'), 2);

        $perksListQuery = ArbiterPassPerkRedemption::with(['arbiterPass', 'user', 'redeemedBy', 'voidedBy', 'order:id,order_number'])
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
                'net_program_balance' => round($feesCollected - $discountsGranted - $compPerksValue, 2),
                'perks_redeemed_count' => $perksRedeemedCount,
                'perks_estimated_value' => $compPerksValue,
                'comp_perks_value' => $compPerksValue,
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
}
