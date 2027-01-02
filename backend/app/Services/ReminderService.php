<?php

namespace App\Services;

use App\Models\ArbiterPass;
use App\Models\Attendance;
use App\Models\DailyFeaturedOrigin;
use App\Models\InventoryItem;
use App\Models\LoyaltyCard;
use App\Models\LoyaltyStamp;
use App\Models\Order;
use App\Models\ReminderDispatch;
use App\Models\Shift;
use App\Models\SystemConfig;
use App\Models\Task;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ReminderService
{
    public const CONFIG_KEY = 'reminder_automation';

    public const SHOP_TIMEZONE = 'Asia/Manila';

    /**
     * @return array<string, mixed>
     */
    public function getDefaultConfig(): array
    {
        return [
            'enabled' => true,
            'loyalty_stamp_alerts' => true,
            'loyalty_expiry_reminders' => true,
            'vip_qualification_alerts' => true,
            'vip_birth_month_reminders' => true,
            'vip_expiry_reminders' => true,
            'featured_origin_alerts' => true,
            'profile_birthday_nudges' => true,
            'low_stock_alerts' => true,
            'shift_reminders' => true,
            'task_reminders' => true,
            'unattended_order_escalations' => true,
            'unattended_order_minutes' => 10,
            'quiet_hours_default_start' => '21:00',
            'quiet_hours_default_end' => '08:00',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getConfig(): array
    {
        $defaults = $this->getDefaultConfig();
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

        $cfg = is_array($raw) ? array_merge($defaults, $raw) : $defaults;

        return [
            'enabled' => (bool) $cfg['enabled'],
            'loyalty_stamp_alerts' => (bool) $cfg['loyalty_stamp_alerts'],
            'loyalty_expiry_reminders' => (bool) $cfg['loyalty_expiry_reminders'],
            'vip_qualification_alerts' => (bool) $cfg['vip_qualification_alerts'],
            'vip_birth_month_reminders' => (bool) $cfg['vip_birth_month_reminders'],
            'vip_expiry_reminders' => (bool) $cfg['vip_expiry_reminders'],
            'featured_origin_alerts' => (bool) $cfg['featured_origin_alerts'],
            'profile_birthday_nudges' => (bool) $cfg['profile_birthday_nudges'],
            'low_stock_alerts' => (bool) $cfg['low_stock_alerts'],
            'shift_reminders' => (bool) $cfg['shift_reminders'],
            'task_reminders' => (bool) $cfg['task_reminders'],
            'unattended_order_escalations' => (bool) $cfg['unattended_order_escalations'],
            'unattended_order_minutes' => max(5, min(60, (int) $cfg['unattended_order_minutes'])),
            'quiet_hours_default_start' => $this->normalizeTimeString($cfg['quiet_hours_default_start'] ?? '21:00', '21:00'),
            'quiet_hours_default_end' => $this->normalizeTimeString($cfg['quiet_hours_default_end'] ?? '08:00', '08:00'),
        ];
    }

    public function isRuleEnabled(string $ruleKey): bool
    {
        $cfg = $this->getConfig();
        if (!$cfg['enabled']) {
            return false;
        }

        return (bool) ($cfg[$ruleKey] ?? true);
    }

    public function isWithinQuietHours(User $user, ?Carbon $now = null): bool
    {
        $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
        if (!$prefs['quiet_hours_enabled']) {
            return false;
        }

        $localNow = ($now ? $now->copy() : Carbon::now(self::SHOP_TIMEZONE))->setTimezone(self::SHOP_TIMEZONE);
        $currentMinutes = ($localNow->hour * 60) + $localNow->minute;
        $startMinutes = $this->toMinutes($prefs['quiet_hours_start']);
        $endMinutes = $this->toMinutes($prefs['quiet_hours_end']);

        if ($startMinutes === $endMinutes) {
            return false;
        }

        if ($startMinutes < $endMinutes) {
            return $currentMinutes >= $startMinutes && $currentMinutes < $endMinutes;
        }

        return $currentMinutes >= $startMinutes || $currentMinutes < $endMinutes;
    }

    /**
     * Dispatch a notification at most once per unique reminder key.
     *
     * @param  array<string, mixed>  $metadata
     */
    public function dispatchOnce(
        string $reminderKey,
        string $category,
        User $user,
        AppAlertNotification $alert,
        bool $respectQuietHours = true,
        array $metadata = [],
        ?Carbon $now = null,
    ): bool {
        if (ReminderDispatch::where('reminder_key', $reminderKey)->exists()) {
            return false;
        }

        if ($respectQuietHours && $this->isWithinQuietHours($user, $now)) {
            return false;
        }

        try {
            ReminderDispatch::create([
                'reminder_key' => $reminderKey,
                'category' => $category,
                'user_id' => $user->id,
                'sent_at' => $now ? $now->copy() : Carbon::now(),
                'metadata' => $metadata ?: null,
            ]);
        } catch (QueryException) {
            // Unique constraint hit by concurrent worker
            return false;
        }

        try {
            $user->notifyNow($alert);
        } catch (\Throwable $e) {
            Log::warning('Failed to dispatch reminder notification', [
                'reminder_key' => $reminderKey,
                'category' => $category,
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);
        }

        return true;
    }

    /* ─── Phase 1: Event-Driven Instant Notifications ──────────────────── */

    public function notifyLoyaltyStampAwarded(LoyaltyCard $card, LoyaltyStamp $stamp, Order $order): bool
    {
        if (!$this->isRuleEnabled('loyalty_stamp_alerts')) {
            return false;
        }

        $user = $card->relationLoaded('user') ? $card->user : User::with('customerProfile')->find($card->user_id);
        if (!$user) {
            return false;
        }

        $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
        if (!$prefs['loyalty_and_vip']) {
            return false;
        }

        if ($stamp->stamp_number === LoyaltyCard::STARTER_MILESTONE) {
            $title = 'Free Japanese Snack Unlocked!';
            $message = "You earned stamp 5/10 on order {$order->order_number} — claim your complimentary Japanese Snack (Starter)!";
            $type = 'loyalty_milestone';
        } elseif ($stamp->stamp_number === LoyaltyCard::MAX_STAMPS) {
            $title = 'Free Coffee Unlocked!';
            $message = "You completed 10/10 stamps on order {$order->order_number} — claim your complimentary Coffee!";
            $type = 'loyalty_milestone';
        } else {
            $title = "Loyalty Stamp Earned ({$stamp->stamp_number}/" . LoyaltyCard::MAX_STAMPS . ')';
            $message = "Order {$order->order_number} earned you stamp #{$stamp->stamp_number} toward free treats.";
            $type = 'loyalty_stamp';
        }

        $alert = new AppAlertNotification(
            title: $title,
            message: $message,
            type: $type,
            actionUrl: '/account/rewards',
            actionLabel: 'View Loyalty Card',
            tag: "loyalty-stamp-{$stamp->id}",
            data: [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'card_id' => $card->id,
                'stamp_number' => $stamp->stamp_number,
            ],
        );

        return $this->dispatchOnce(
            reminderKey: "loyalty_stamp:stamp_{$stamp->id}",
            category: $type,
            user: $user,
            alert: $alert,
            respectQuietHours: false,
            metadata: [
                'order_id' => $order->id,
                'card_id' => $card->id,
                'stamp_number' => $stamp->stamp_number,
            ],
        );
    }

    public function checkAndNotifyVipQualification(User $user): bool
    {
        if (!$this->isRuleEnabled('vip_qualification_alerts')) {
            return false;
        }

        try {
            if (!app(PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
                return false;
            }
        } catch (\Throwable) {
            // Fall through if flags table unavailable
        }

        $user->loadMissing('customerProfile');
        $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
        if (!$prefs['loyalty_and_vip']) {
            return false;
        }

        if (ArbiterPass::where('user_id', $user->id)->exists()) {
            return false;
        }

        $passService = app(ArbiterPassService::class);
        $passCfg = $passService->getConfig();
        $threshold = (float) $passCfg['spend_threshold'];
        $membershipFee = (float) ($passCfg['membership_fee'] ?? 300);
        $discount = (float) $passCfg['discount_percent'];
        $spend = $passService->lifetimeSettledSpend($user);

        if ($spend < $threshold) {
            return false;
        }

        $feeClause = $membershipFee > 0
            ? ' (₱' . number_format($membershipFee, 0) . ' annual fee)'
            : '';

        $alert = new AppAlertNotification(
            title: 'Arbiter Pass VIP Unlocked!',
            message: 'Your completed orders reached ₱' . number_format($threshold, 0) . "! Activate your Arbiter Pass{$feeClause} for {$discount}% off every order and a free birth-month drink.",
            type: 'vip_qualified',
            actionUrl: '/account/arbiter-pass',
            actionLabel: 'Apply for Arbiter Pass',
            tag: "vip-qualified-{$user->id}",
            data: [
                'settled_spend' => $spend,
                'threshold' => $threshold,
                'membership_fee' => $membershipFee,
                'discount_percent' => $discount,
            ],
        );

        return $this->dispatchOnce(
            reminderKey: "vip_qualified:user_{$user->id}",
            category: 'vip_qualified',
            user: $user,
            alert: $alert,
            respectQuietHours: false,
            metadata: ['settled_spend' => $spend, 'threshold' => $threshold],
        );
    }

    public function checkAndNotifyProfileBirthdayNudge(User $user): bool
    {
        if (!$this->isRuleEnabled('profile_birthday_nudges')) {
            return false;
        }

        $user->loadMissing('customerProfile');
        $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
        if (!$prefs['loyalty_and_vip']) {
            return false;
        }

        if ($user->customerProfile?->birthday !== null) {
            return false;
        }

        $completedCount = Order::query()
            ->where('user_id', $user->id)
            ->settledSales()
            ->count();

        if ($completedCount < 2) {
            return false;
        }

        $alert = new AppAlertNotification(
            title: 'Add Your Birthday for Treats',
            message: 'Set your birthday in your profile so you never miss birthday perks and Arbiter Pass VIP rewards.',
            type: 'profile_birthday_nudge',
            actionUrl: '/account/profile',
            actionLabel: 'Update Profile',
            tag: "birthday-nudge-{$user->id}",
            data: ['completed_orders' => $completedCount],
        );

        return $this->dispatchOnce(
            reminderKey: "profile_birthday_nudge:user_{$user->id}",
            category: 'profile_birthday_nudge',
            user: $user,
            alert: $alert,
            respectQuietHours: false,
            metadata: ['completed_orders' => $completedCount],
        );
    }

    public function notifyLowStock(InventoryItem $item, ?Carbon $now = null): int
    {
        if (!$this->isRuleEnabled('low_stock_alerts')) {
            return 0;
        }

        $localNow = ($now ? $now->copy() : Carbon::now(self::SHOP_TIMEZONE))->setTimezone(self::SHOP_TIMEZONE);
        $today = $localNow->toDateString();

        $recipients = User::whereHas('roles', function ($q): void {
            $q->whereIn('name', OrderAlertService::ADMIN_ROLES);
        })->with('customerProfile')->get();

        $sent = 0;
        foreach ($recipients as $member) {
            $prefs = app(OrderAlertService::class)->getPreferencesForUser($member);
            if (!$prefs['staff_reminders']) {
                continue;
            }

            $alert = new AppAlertNotification(
                title: "Low Stock · {$item->name}",
                message: "Remaining: {$item->quantity} {$item->unit} (reorder level: {$item->reorder_level} {$item->unit}).",
                type: 'low_stock',
                actionUrl: '/manage/inventory',
                actionLabel: 'Open Inventory',
                tag: "low-stock-{$item->id}",
                data: [
                    'inventory_item_id' => $item->id,
                    'item_name' => $item->name,
                    'quantity' => (float) $item->quantity,
                    'reorder_level' => (float) $item->reorder_level,
                    'unit' => $item->unit,
                ],
            );

            if ($this->dispatchOnce(
                reminderKey: "low_stock:item_{$item->id}:{$today}:user_{$member->id}",
                category: 'low_stock',
                user: $member,
                alert: $alert,
                respectQuietHours: false,
                metadata: ['inventory_item_id' => $item->id, 'quantity' => (float) $item->quantity],
                now: $localNow,
            )) {
                $sent++;
            }
        }

        return $sent;
    }

    /* ─── Phase 2: Scheduled Reminder Engine ───────────────────────────── */

    /**
     * @return array{
     *     scope: string,
     *     vip_birth_month: int,
     *     vip_expiring: int,
     *     loyalty_expiring: int,
     *     featured_origins: int,
     *     shift_reminders: int,
     *     task_reminders: int,
     *     low_stock_digest: int,
     *     unattended_orders: int,
     *     total_sent: int
     * }
     */
    public function dispatchScheduledReminders(string $scope = 'all', ?Carbon $now = null): array
    {
        $normalizedScope = in_array($scope, ['all', 'daily', 'frequent'], true) ? $scope : 'all';
        $localNow = ($now ? $now->copy() : Carbon::now(self::SHOP_TIMEZONE))->setTimezone(self::SHOP_TIMEZONE);

        $stats = [
            'scope' => $normalizedScope,
            'vip_birth_month' => 0,
            'vip_expiring' => 0,
            'loyalty_expiring' => 0,
            'featured_origins' => 0,
            'shift_reminders' => 0,
            'task_reminders' => 0,
            'low_stock_digest' => 0,
            'unattended_orders' => 0,
            'total_sent' => 0,
        ];

        $cfg = $this->getConfig();
        if (!$cfg['enabled']) {
            return $stats;
        }

        if ($normalizedScope === 'all' || $normalizedScope === 'daily') {
            $stats['vip_birth_month'] = $this->runVipBirthMonthReminders($localNow);
            $stats['vip_expiring'] = $this->runVipExpiryReminders($localNow);
            $stats['loyalty_expiring'] = $this->runLoyaltyExpiryReminders($localNow);
            $stats['featured_origins'] = $this->runFeaturedOriginAlerts($localNow);
            $stats['task_reminders'] = $this->runTaskReminders($localNow);
            $stats['low_stock_digest'] = $this->runLowStockDigest($localNow);
        }

        if ($normalizedScope === 'all' || $normalizedScope === 'frequent') {
            $stats['shift_reminders'] = $this->runShiftReminders($localNow);
            $stats['unattended_orders'] = $this->runUnattendedOrderEscalations($localNow, (int) $cfg['unattended_order_minutes']);
        }

        $stats['total_sent'] =
            $stats['vip_birth_month']
            + $stats['vip_expiring']
            + $stats['loyalty_expiring']
            + $stats['featured_origins']
            + $stats['shift_reminders']
            + $stats['task_reminders']
            + $stats['low_stock_digest']
            + $stats['unattended_orders'];

        return $stats;
    }

    /**
     * @return array<string, mixed>
     */
    public function getRecentSummary(): array
    {
        $since = Carbon::now()->subHours(24);
        $byCategory = ReminderDispatch::query()
            ->select('category', DB::raw('COUNT(*) as count'))
            ->where('sent_at', '>=', $since)
            ->groupBy('category')
            ->pluck('count', 'category')
            ->map(static fn ($count): int => (int) $count)
            ->all();

        $lastSent = ReminderDispatch::max('sent_at');

        return [
            'config' => $this->getConfig(),
            'dispatched_24h' => [
                'total' => array_sum($byCategory),
                'by_category' => $byCategory,
            ],
            'last_dispatched_at' => $lastSent ? Carbon::parse($lastSent)->toIso8601String() : null,
        ];
    }

    private function runVipBirthMonthReminders(Carbon $now): int
    {
        if (!$this->isRuleEnabled('vip_birth_month_reminders')) {
            return 0;
        }

        try {
            if (!app(PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
                return 0;
            }
        } catch (\Throwable) {
            // Continue if flags table unavailable
        }

        $monthKey = $now->format('Y-m');
        $isFinalDays = ($now->daysInMonth - $now->day) <= 5;
        $sent = 0;

        $passes = ArbiterPass::with('user.customerProfile')
            ->where('status', ArbiterPass::STATUS_ACTIVE)
            ->where(function ($q) use ($now): void {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', $now);
            })
            ->get();

        foreach ($passes as $pass) {
            $user = $pass->user;
            if (!$user) {
                continue;
            }

            $birthday = $user->customerProfile?->birthday;
            if (!$birthday) {
                continue;
            }

            if ((int) $birthday->month !== (int) $now->month) {
                continue;
            }

            if ((int) $pass->birthday_drink_claimed_year === (int) $now->year) {
                continue;
            }

            $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
            if (!$prefs['loyalty_and_vip']) {
                continue;
            }

            $key = $isFinalDays
                ? "vip_birth_month_final:pass_{$pass->id}:{$monthKey}"
                : "vip_birth_month:pass_{$pass->id}:{$monthKey}";

            $title = $isFinalDays
                ? 'Last Chance · Free Birth-Month Drink!'
                : 'Happy Birth Month from Arbiter!';

            $message = $isFinalDays
                ? 'Your complimentary VIP birth-month drink expires at the end of ' . $now->format('F') . ' — visit us soon to claim it!'
                : 'Enjoy a complimentary drink this ' . $now->format('F') . ' with your active Arbiter Pass VIP membership.';

            $alert = new AppAlertNotification(
                title: $title,
                message: $message,
                type: 'vip_birth_month',
                actionUrl: '/account/arbiter-pass',
                actionLabel: 'Claim VIP Perk',
                tag: "vip-birthday-{$pass->id}-{$monthKey}",
                data: ['pass_id' => $pass->id, 'month' => $monthKey, 'final_reminder' => $isFinalDays],
            );

            if ($this->dispatchOnce($key, 'vip_birth_month', $user, $alert, true, ['pass_id' => $pass->id], $now)) {
                $sent++;
            }
        }

        return $sent;
    }

    private function runVipExpiryReminders(Carbon $now): int
    {
        if (!$this->isRuleEnabled('vip_expiry_reminders')) {
            return 0;
        }

        try {
            if (!app(PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
                return 0;
            }
        } catch (\Throwable) {
            // Continue if flags table unavailable
        }

        $sent = 0;
        $passes = ArbiterPass::with('user.customerProfile')
            ->where('status', ArbiterPass::STATUS_ACTIVE)
            ->whereNotNull('expires_at')
            ->where('expires_at', '>', $now)
            ->where('expires_at', '<=', $now->copy()->addDays(30)->endOfDay())
            ->get();

        foreach ($passes as $pass) {
            $user = $pass->user;
            if (!$user || !$pass->expires_at) {
                continue;
            }

            $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
            if (!$prefs['loyalty_and_vip']) {
                continue;
            }

            $daysLeft = max(1, (int) ceil($now->diffInSeconds($pass->expires_at, false) / 86400));
            $tier = $daysLeft <= 7 ? '7d' : '30d';
            $key = "vip_expiring_{$tier}:pass_{$pass->id}";

            $alert = new AppAlertNotification(
                title: "Arbiter Pass Expires in {$daysLeft} " . ($daysLeft === 1 ? 'Day' : 'Days'),
                message: "Your VIP pass {$pass->pass_number} expires on {$pass->expires_at->format('M j, Y')}. Visit us soon to enjoy your benefits!",
                type: 'vip_expiring',
                actionUrl: '/account/arbiter-pass',
                actionLabel: 'View Arbiter Pass',
                tag: "vip-expiry-{$pass->id}-{$tier}",
                data: ['pass_id' => $pass->id, 'days_left' => $daysLeft],
            );

            if ($this->dispatchOnce($key, 'vip_expiring', $user, $alert, true, ['pass_id' => $pass->id, 'days_left' => $daysLeft], $now)) {
                $sent++;
            }
        }

        return $sent;
    }

    private function runLoyaltyExpiryReminders(Carbon $now): int
    {
        if (!$this->isRuleEnabled('loyalty_expiry_reminders')) {
            return 0;
        }

        $sent = 0;
        $cards = LoyaltyCard::with('user.customerProfile')
            ->where('status', 'active')
            ->where('stamps_count', '>', 0)
            ->whereNotNull('expires_at')
            ->where('expires_at', '>', $now)
            ->where('expires_at', '<=', $now->copy()->addDays(14)->endOfDay())
            ->get();

        foreach ($cards as $card) {
            $user = $card->user;
            if (!$user || !$card->expires_at) {
                continue;
            }

            $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
            if (!$prefs['loyalty_and_vip']) {
                continue;
            }

            $daysLeft = max(1, (int) ceil($now->diffInSeconds($card->expires_at, false) / 86400));
            $tier = $daysLeft <= 3 ? '3d' : '14d';
            $key = "loyalty_expiring_{$tier}:card_{$card->id}";

            $unclaimed = [];
            if ($card->stamps_count >= LoyaltyCard::STARTER_MILESTONE && $card->starter_claimed_at === null) {
                $unclaimed[] = 'Free Japanese Snack';
            }
            if ($card->stamps_count >= LoyaltyCard::MAX_STAMPS && $card->coffee_claimed_at === null) {
                $unclaimed[] = 'Free Coffee';
            }

            $unclaimedNote = $unclaimed
                ? ' Unclaimed reward(s): ' . implode(' & ', $unclaimed) . '.'
                : '';

            $alert = new AppAlertNotification(
                title: "Loyalty Card Expires in {$daysLeft} " . ($daysLeft === 1 ? 'Day' : 'Days'),
                message: "Your card ({$card->stamps_count}/" . LoyaltyCard::MAX_STAMPS . " stamps) expires on {$card->expires_at->format('M j, Y')}.{$unclaimedNote}",
                type: 'loyalty_expiring',
                actionUrl: '/account/rewards',
                actionLabel: 'View Loyalty Card',
                tag: "loyalty-expiry-{$card->id}-{$tier}",
                data: ['card_id' => $card->id, 'days_left' => $daysLeft, 'stamps_count' => $card->stamps_count],
            );

            if ($this->dispatchOnce($key, 'loyalty_expiring', $user, $alert, true, ['card_id' => $card->id, 'days_left' => $daysLeft], $now)) {
                $sent++;
            }
        }

        return $sent;
    }

    private function runFeaturedOriginAlerts(Carbon $now): int
    {
        if (!$this->isRuleEnabled('featured_origin_alerts')) {
            return 0;
        }

        $today = $now->toDateString();
        $origins = DailyFeaturedOrigin::with('coffeeBean')
            ->whereDate('feature_date', $today)
            ->where('is_active', true)
            ->get();

        $names = $origins
            ->map(static fn (DailyFeaturedOrigin $o): ?string => $o->coffeeBean?->name)
            ->filter()
            ->unique()
            ->values()
            ->all();

        if (empty($names)) {
            return 0;
        }

        $originLabel = count($names) === 1
            ? $names[0]
            : implode(' & ', array_slice($names, 0, 2)) . (count($names) > 2 ? ' + more' : '');

        $originBeans = $origins
            ->map(static fn (DailyFeaturedOrigin $o) => $o->coffeeBean)
            ->filter()
            ->unique('id')
            ->values();

        $tasteService = app(TasteProfileService::class);
        $sent = 0;
        User::with('customerProfile')->chunkById(200, function ($users) use ($today, $originLabel, $names, $originBeans, $tasteService, $now, &$sent): void {
            foreach ($users as $user) {
                $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
                if (!$prefs['featured_origins']) {
                    continue;
                }

                $title = "Today's Featured Origin: {$originLabel}";
                $message = 'Freshly dialed in on bar today — drop by or order ahead to explore today\'s single-origin pour!';
                $data = ['date' => $today, 'origins' => $names];

                $taste = $tasteService->extractForUser($user);
                if ($taste['has_profile']) {
                    $bestBean = null;
                    $bestMatch = ['score' => 0, 'matched_labels' => []];
                    foreach ($originBeans as $bean) {
                        $scored = $tasteService->scoreBean($bean, $taste);
                        if ($scored['score'] > $bestMatch['score']) {
                            $bestMatch = $scored;
                            $bestBean = $bean;
                        }
                    }

                    if ($bestBean && $bestMatch['score'] >= 15 && !empty($bestMatch['matched_labels'])) {
                        $matchedText = implode(', ', array_slice($bestMatch['matched_labels'], 0, 3));
                        $title = "Pouring Today · Palate Match: {$bestBean->name}";
                        $message = "Freshly dialed in on bar today — matches your {$matchedText} preferences. Drop by or order ahead!";
                        $data['matched_labels'] = $bestMatch['matched_labels'];
                        $data['matched_bean_id'] = $bestBean->id;
                    }
                }

                $alert = new AppAlertNotification(
                    title: $title,
                    message: $message,
                    type: 'featured_origin',
                    actionUrl: '/beans',
                    actionLabel: 'Explore Origins',
                    tag: "featured-origin-{$today}",
                    data: $data,
                );

                if ($this->dispatchOnce("featured_origin:{$today}:user_{$user->id}", 'featured_origin', $user, $alert, true, ['date' => $today], $now)) {
                    $sent++;
                }
            }
        });

        return $sent;
    }

    private function runTaskReminders(Carbon $now): int
    {
        if (!$this->isRuleEnabled('task_reminders')) {
            return 0;
        }

        $today = $now->toDateString();
        $startOfToday = $now->copy()->startOfDay();
        $sent = 0;

        $tasks = Task::with('assignedTo.user.customerProfile')
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->whereNotNull('due_date')
            ->whereNotNull('assigned_to')
            ->get();

        foreach ($tasks as $task) {
            $user = $task->assignedTo?->user;
            if (!$user || !$task->due_date) {
                continue;
            }

            $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
            if (!$prefs['staff_reminders']) {
                continue;
            }

            $dueLocal = Carbon::parse($task->due_date->format('Y-m-d H:i:s'), self::SHOP_TIMEZONE);
            if ($dueLocal->toDateString() === $today) {
                $key = "task_due_today:task_{$task->id}:{$today}";
                $title = "Task Due Today · {$task->title}";
                $message = 'This assigned task is scheduled for completion today.';
                $category = 'task_due_today';
            } elseif ($dueLocal->lt($startOfToday)) {
                $key = "task_overdue:task_{$task->id}:{$today}";
                $title = "Overdue Task · {$task->title}";
                $message = "Due {$dueLocal->format('M j, Y')} — please update status once finished.";
                $category = 'task_overdue';
            } else {
                continue;
            }

            $alert = new AppAlertNotification(
                title: $title,
                message: $message,
                type: $category,
                actionUrl: '/staff/self-service',
                actionLabel: 'Open My Tasks',
                tag: "task-reminder-{$task->id}",
                data: ['task_id' => $task->id, 'priority' => $task->priority],
            );

            if ($this->dispatchOnce($key, $category, $user, $alert, true, ['task_id' => $task->id], $now)) {
                $sent++;
            }
        }

        return $sent;
    }

    private function runLowStockDigest(Carbon $now): int
    {
        if (!$this->isRuleEnabled('low_stock_alerts')) {
            return 0;
        }

        $items = InventoryItem::query()
            ->whereColumn('quantity', '<=', 'reorder_level')
            ->orderBy('quantity')
            ->get();

        if ($items->isEmpty()) {
            return 0;
        }

        $today = $now->toDateString();
        $count = $items->count();
        $topNames = $items->take(3)->pluck('name')->implode(', ');
        $suffix = $count > 3 ? ' +' . ($count - 3) . ' more' : '';

        $recipients = User::whereHas('roles', function ($q): void {
            $q->whereIn('name', OrderAlertService::ADMIN_ROLES);
        })->with('customerProfile')->get();

        $sent = 0;
        foreach ($recipients as $member) {
            $prefs = app(OrderAlertService::class)->getPreferencesForUser($member);
            if (!$prefs['staff_reminders']) {
                continue;
            }

            $alert = new AppAlertNotification(
                title: "Pre-Opening Stock Check · {$count} Low Item" . ($count === 1 ? '' : 's'),
                message: "At or below reorder level: {$topNames}{$suffix}.",
                type: 'low_stock_digest',
                actionUrl: '/manage/inventory',
                actionLabel: 'Open Inventory',
                tag: "low-stock-digest-{$today}",
                data: ['low_stock_count' => $count, 'date' => $today],
            );

            if ($this->dispatchOnce("low_stock_digest:{$today}:user_{$member->id}", 'low_stock_digest', $member, $alert, true, ['count' => $count], $now)) {
                $sent++;
            }
        }

        return $sent;
    }

    private function runShiftReminders(Carbon $now): int
    {
        if (!$this->isRuleEnabled('shift_reminders')) {
            return 0;
        }

        $today = $now->toDateString();
        $sent = 0;

        $shifts = Shift::with('employee.user.customerProfile')
            ->whereDate('date', $today)
            ->whereNotIn('status', ['cancelled', 'completed'])
            ->get();

        foreach ($shifts as $shift) {
            $user = $shift->employee?->user;
            if (!$user || !$shift->start_time || !$shift->end_time) {
                continue;
            }

            $prefs = app(OrderAlertService::class)->getPreferencesForUser($user);
            if (!$prefs['staff_reminders']) {
                continue;
            }

            $shiftStart = Carbon::parse($today . ' ' . $shift->start_time->format('H:i:s'), self::SHOP_TIMEZONE);
            $shiftEnd = Carbon::parse($today . ' ' . $shift->end_time->format('H:i:s'), self::SHOP_TIMEZONE);
            if ($shiftEnd->lessThanOrEqualTo($shiftStart)) {
                $shiftEnd->addDay();
            }

            $attendance = Attendance::where('employee_id', $shift->employee_id)
                ->whereDate('date', $today)
                ->first();

            $minsUntilStart = $now->diffInMinutes($shiftStart, false);
            if ($minsUntilStart >= 0 && $minsUntilStart <= 35 && (!$attendance || !$attendance->clock_in)) {
                $alert = new AppAlertNotification(
                    title: "Shift Starts at {$shiftStart->format('g:i A')}",
                    message: 'Friendly reminder to head in and clock in within the shop vicinity.',
                    type: 'shift_reminder',
                    actionUrl: '/staff/self-service',
                    actionLabel: 'Open Attendance',
                    tag: "shift-start-{$shift->id}",
                    data: ['shift_id' => $shift->id],
                );
                if ($this->dispatchOnce("shift_start:shift_{$shift->id}", 'shift_reminder', $user, $alert, false, ['shift_id' => $shift->id], $now)) {
                    $sent++;
                }
            }

            $minsSinceStart = $shiftStart->diffInMinutes($now, false);
            if ($minsSinceStart >= 15 && $minsSinceStart <= 90 && (!$attendance || !$attendance->clock_in)) {
                $alert = new AppAlertNotification(
                    title: 'Did You Forget to Clock In?',
                    message: "Your shift started at {$shiftStart->format('g:i A')}, but no clock-in has been recorded yet.",
                    type: 'shift_reminder',
                    actionUrl: '/staff/self-service',
                    actionLabel: 'Clock In Now',
                    tag: "shift-clock-in-{$shift->id}",
                    data: ['shift_id' => $shift->id],
                );
                if ($this->dispatchOnce("shift_missed_clock_in:shift_{$shift->id}", 'shift_reminder', $user, $alert, false, ['shift_id' => $shift->id], $now)) {
                    $sent++;
                }
            }

            $minsSinceEnd = $shiftEnd->diffInMinutes($now, false);
            if ($attendance && $attendance->clock_in && !$attendance->clock_out && $minsSinceEnd >= 30 && $minsSinceEnd <= 240) {
                $alert = new AppAlertNotification(
                    title: 'Reminder to Clock Out',
                    message: "Your scheduled shift ended at {$shiftEnd->format('g:i A')}. Remember to clock out when you finish!",
                    type: 'shift_reminder',
                    actionUrl: '/staff/self-service',
                    actionLabel: 'Clock Out Now',
                    tag: "shift-clock-out-{$attendance->id}",
                    data: ['attendance_id' => $attendance->id, 'shift_id' => $shift->id],
                );
                if ($this->dispatchOnce("shift_forgot_clock_out:att_{$attendance->id}", 'shift_reminder', $user, $alert, false, ['attendance_id' => $attendance->id], $now)) {
                    $sent++;
                }
            }
        }

        return $sent;
    }

    private function runUnattendedOrderEscalations(Carbon $now, int $thresholdMinutes): int
    {
        if (!$this->isRuleEnabled('unattended_order_escalations')) {
            return 0;
        }

        $minutes = max(5, $thresholdMinutes);
        $cutoff = $now->copy()->subMinutes($minutes);
        $windowStart = $now->copy()->subHours(12);

        $orders = Order::query()
            ->with(['orderItems.product.category'])
            ->where('status', 'pending')
            ->where('order_number', 'not like', 'POS-%')
            ->where('order_number', 'not like', 'HOLD-%')
            ->where('created_at', '<=', $cutoff)
            ->where('created_at', '>=', $windowStart)
            ->get();

        if ($orders->isEmpty()) {
            return 0;
        }

        $orderAlerts = app(OrderAlertService::class);
        $recipients = User::whereHas('roles', function ($q): void {
            $q->whereIn('name', OrderAlertService::ALL_ALERT_ROLES);
        })->with(['roles', 'permissions', 'customerProfile'])->get();

        $sent = 0;
        foreach ($orders as $order) {
            $stations = $orderAlerts->classifyOrderStations($order);
            $waitMins = max($minutes, (int) $order->created_at->diffInMinutes($now));
            $needsGcash = $order->payment_method === 'gcash' && $order->payment_status !== 'paid';
            $gcashNote = $needsGcash ? ' · GCash verification still pending' : '';

            foreach ($recipients as $member) {
                $prefs = $orderAlerts->getPreferencesForUser($member);
                if (!$prefs['enabled'] || !$prefs['online_orders']) {
                    continue;
                }

                $action = $orderAlerts->resolveActionForUser($member, $stations['has_beverage'], $stations['has_food']);
                $alert = new AppAlertNotification(
                    title: "Order Waiting {$waitMins}m · {$order->order_number}",
                    message: ucfirst((string) $order->order_type) . ' · ₱' . number_format((float) $order->total_amount, 2) . " still pending{$gcashNote}.",
                    type: 'pending_order_escalation',
                    actionUrl: $action['url'],
                    actionLabel: $action['label'],
                    tag: "pending-escalation-{$order->id}",
                    data: [
                        'order_id' => $order->id,
                        'order_number' => $order->order_number,
                        'waiting_minutes' => $waitMins,
                        'needs_gcash_verification' => $needsGcash,
                    ],
                );

                if ($this->dispatchOnce("pending_order_escalation:order_{$order->id}:user_{$member->id}", 'pending_order_escalation', $member, $alert, false, ['order_id' => $order->id], $now)) {
                    $sent++;
                }
            }
        }

        return $sent;
    }

    private function normalizeTimeString(mixed $value, string $fallback): string
    {
        if (is_string($value) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value)) {
            return $value;
        }

        return $fallback;
    }

    private function toMinutes(string $hhmm): int
    {
        [$h, $m] = array_pad(explode(':', $hhmm), 2, '0');

        return ((int) $h * 60) + (int) $m;
    }
}
