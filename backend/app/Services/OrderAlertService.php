<?php

namespace App\Services;

use App\Models\Order;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Illuminate\Support\Facades\Log;

class OrderAlertService
{
    public const STAFF_ROLES = ['barista', 'kitchen-staff'];

    public const ADMIN_ROLES = ['admin', 'super-admin', 'workforce-manager'];

    public const ALL_ALERT_ROLES = [
        'barista',
        'kitchen-staff',
        'workforce-manager',
        'admin',
        'super-admin',
    ];

    public const PREFERENCE_KEY = 'order_alert_preferences';

    /**
     * @return array{enabled: bool, online_orders: bool, pos_orders: bool, station_filter: string}
     */
    public function defaultPreferencesForUser(User $user): array
    {
        $isFloorStaff = $user->hasAnyRole(self::STAFF_ROLES);
        $isManager = $user->hasAnyRole(self::ADMIN_ROLES);

        return [
            'enabled' => true,
            'online_orders' => true,
            'pos_orders' => $isFloorStaff,
            'station_filter' => ($isFloorStaff && !$isManager) ? 'smart' : 'all',
        ];
    }

    /**
     * @return array{enabled: bool, online_orders: bool, pos_orders: bool, station_filter: string}
     */
    public function getPreferencesForUser(User $user): array
    {
        $defaults = $this->defaultPreferencesForUser($user);
        $tastePrefs = $this->decodeTastePreferences($user);
        $stored = $tastePrefs[self::PREFERENCE_KEY] ?? [];

        if (!is_array($stored)) {
            return $defaults;
        }

        $stationFilter = $stored['station_filter'] ?? $defaults['station_filter'];
        if (!in_array($stationFilter, ['smart', 'all'], true)) {
            $stationFilter = $defaults['station_filter'];
        }

        return [
            'enabled' => array_key_exists('enabled', $stored) ? (bool) $stored['enabled'] : $defaults['enabled'],
            'online_orders' => array_key_exists('online_orders', $stored) ? (bool) $stored['online_orders'] : $defaults['online_orders'],
            'pos_orders' => array_key_exists('pos_orders', $stored) ? (bool) $stored['pos_orders'] : $defaults['pos_orders'],
            'station_filter' => $stationFilter,
        ];
    }

    /**
     * @return array{enabled: bool, online_orders: bool, pos_orders: bool, station_filter: string, is_staff_or_admin: bool, show_station_filter: bool}
     */
    public function getPreferencesPayloadForUser(User $user): array
    {
        return array_merge($this->getPreferencesForUser($user), [
            'is_staff_or_admin' => $user->hasAnyRole(self::ALL_ALERT_ROLES),
            'show_station_filter' => $user->hasAnyRole(self::STAFF_ROLES),
        ]);
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{enabled: bool, online_orders: bool, pos_orders: bool, station_filter: string, is_staff_or_admin: bool, show_station_filter: bool}
     */
    public function updatePreferencesForUser(User $user, array $input): array
    {
        $tastePrefs = $this->decodeTastePreferences($user);
        $current = $this->getPreferencesForUser($user);

        $updated = [
            'enabled' => array_key_exists('enabled', $input) ? (bool) $input['enabled'] : $current['enabled'],
            'online_orders' => array_key_exists('online_orders', $input) ? (bool) $input['online_orders'] : $current['online_orders'],
            'pos_orders' => array_key_exists('pos_orders', $input) ? (bool) $input['pos_orders'] : $current['pos_orders'],
            'station_filter' => isset($input['station_filter']) && in_array($input['station_filter'], ['smart', 'all'], true)
                ? $input['station_filter']
                : $current['station_filter'],
        ];

        $tastePrefs[self::PREFERENCE_KEY] = $updated;

        $user->customerProfile()->updateOrCreate(
            ['user_id' => $user->id],
            ['taste_preferences' => $tastePrefs]
        );

        return $this->getPreferencesPayloadForUser($user->fresh(['customerProfile', 'roles']));
    }

    /**
     * Classify which prep stations an order involves based on product categories.
     *
     * @return array{has_beverage: bool, has_food: bool}
     */
    public function classifyOrderStations(Order $order): array
    {
        $order->loadMissing(['orderItems.product.category']);

        if ($order->orderItems->isEmpty()) {
            return ['has_beverage' => true, 'has_food' => true];
        }

        $hasBeverage = false;
        $hasFood = false;

        foreach ($order->orderItems as $item) {
            $categoryName = strtolower(trim((string) ($item->product?->category?->name ?? '')));

            if ($categoryName === '') {
                $hasBeverage = true;
                $hasFood = true;
                continue;
            }

            if (str_contains($categoryName, 'combo')) {
                $hasBeverage = true;
                $hasFood = true;
            } elseif (
                str_contains($categoryName, 'coffee')
                || str_contains($categoryName, 'tea')
                || str_contains($categoryName, 'beverage')
                || str_contains($categoryName, 'drink')
            ) {
                $hasBeverage = true;
            } else {
                $hasFood = true;
            }
        }

        if (!$hasBeverage && !$hasFood) {
            return ['has_beverage' => true, 'has_food' => true];
        }

        return ['has_beverage' => $hasBeverage, 'has_food' => $hasFood];
    }

    /**
     * Resolve the role-aware console URL and button label for an order alert.
     *
     * @return array{url: string, label: string}
     */
    public function resolveActionForUser(User $user, bool $hasBeverage, bool $hasFood): array
    {
        if (
            $user->hasAnyRole(['admin', 'super-admin'])
            || ($user->hasRole('workforce-manager') && $user->can('view orders'))
        ) {
            return ['url' => '/manage/orders', 'label' => 'View Orders'];
        }

        if ($user->hasRole('kitchen-staff') && (!$user->hasRole('barista') || ($hasFood && !$hasBeverage))) {
            return ['url' => '/staff/kitchen', 'label' => 'Open Kitchen'];
        }

        if ($user->hasRole('workforce-manager')) {
            return ['url' => '/manage/orders', 'label' => 'View Orders'];
        }

        return ['url' => '/staff/barista', 'label' => 'Open Queue'];
    }

    /**
     * Dispatch immediate database + Web Push alerts to matching staff & admins.
     */
    public function notifyStaffAndAdminsOfNewOrder(Order $order, string $source = 'online', ?int $actorUserId = null): int
    {
        if (str_starts_with((string) $order->order_number, 'HOLD-')) {
            return 0;
        }

        try {
            if (!app(PlatformStatusService::class)->isEnabled('order_push_notifications_enabled', true)) {
                return 0;
            }
        } catch (\Throwable) {
            // Fall through and alert if flags table is unavailable
        }

        $order->loadMissing(['orderItems.product.category', 'user']);

        $stations = $this->classifyOrderStations($order);
        $hasBeverage = $stations['has_beverage'];
        $hasFood = $stations['has_food'];

        $itemCount = (int) $order->orderItems->sum('quantity');
        if ($itemCount <= 0) {
            $itemCount = max(1, $order->orderItems->count());
        }

        $typeLabel = match ((string) $order->order_type) {
            'delivery' => 'Delivery',
            'take-out', 'takeout' => 'Take-Out',
            'dine-in', 'dine_in' => 'Dine-In',
            default => ucfirst((string) $order->order_type),
        };

        $title = $source === 'pos'
            ? "New POS Order · {$order->order_number}"
            : "New {$typeLabel} Order · {$order->order_number}";

        $stationSummary = ($hasBeverage && $hasFood)
            ? 'Drinks + Food'
            : ($hasFood ? 'Food' : 'Drinks');

        $itemLabel = "{$itemCount} " . ($itemCount === 1 ? 'item' : 'items');
        $message = "{$typeLabel} · {$itemLabel} ({$stationSummary}) · ₱" . number_format((float) $order->total_amount, 2);

        $recipients = User::whereHas('roles', function ($query) {
            $query->whereIn('name', self::ALL_ALERT_ROLES);
        })->with(['roles', 'permissions', 'customerProfile'])->get();

        $sent = 0;

        foreach ($recipients as $member) {
            if ($actorUserId !== null && (int) $member->id === (int) $actorUserId) {
                continue;
            }

            if ($source === 'online' && (int) $member->id === (int) $order->user_id) {
                continue;
            }

            $prefs = $this->getPreferencesForUser($member);
            if (!$prefs['enabled']) {
                continue;
            }

            if ($source === 'online' && !$prefs['online_orders']) {
                continue;
            }

            if ($source === 'pos' && !$prefs['pos_orders']) {
                continue;
            }

            if ($prefs['station_filter'] === 'smart' && !$member->hasAnyRole(self::ADMIN_ROLES)) {
                $wantsBarista = $member->hasRole('barista') && $hasBeverage;
                $wantsKitchen = $member->hasRole('kitchen-staff') && $hasFood;

                if (!$wantsBarista && !$wantsKitchen) {
                    continue;
                }
            }

            $action = $this->resolveActionForUser($member, $hasBeverage, $hasFood);

            $alert = new AppAlertNotification(
                title: $title,
                message: $message,
                type: 'new_order',
                actionUrl: $action['url'],
                actionLabel: $action['label'],
                tag: 'new-order-' . $order->id,
                data: [
                    'order_id' => $order->id,
                    'order_number' => $order->order_number,
                    'order_type' => $order->order_type,
                    'source' => $source,
                    'total_amount' => (float) $order->total_amount,
                    'item_count' => $itemCount,
                    'has_beverage' => $hasBeverage,
                    'has_food' => $hasFood,
                ],
            );

            try {
                $member->notifyNow($alert);
                $sent++;
            } catch (\Throwable $e) {
                Log::warning('Failed to deliver order alert to recipient', [
                    'order_id' => $order->id,
                    'user_id' => $member->id,
                    'source' => $source,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return $sent;
    }

    /**
     * @return array<string, mixed>
     */
    private function decodeTastePreferences(User $user): array
    {
        $raw = $user->customerProfile?->taste_preferences;

        if (is_array($raw)) {
            return $raw;
        }

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            return is_array($decoded) ? $decoded : [];
        }

        return [];
    }
}
