<?php

namespace App\Services;

use App\Http\Middleware\CacheResponse;
use App\Models\FeatureFlag;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class PlatformStatusService
{
    public const CACHE_KEY = 'platform_status_flags_v1';

    /**
     * Canonical feature flags & kill switches managed from the System Admin console.
     *
     * @var array<string, array<string, mixed>>
     */
    public const DEFINITIONS = [
        'maintenance_banner' => [
            'label' => 'Maintenance Notice Banner',
            'category' => 'maintenance',
            'default_enabled' => false,
            'description' => 'Display a site-wide maintenance banner across the storefront.',
            'default_conditions' => [
                'message' => 'Scheduled maintenance is in progress. Some services may be briefly unavailable.',
                'tone' => 'amber',
            ],
        ],
        'online_ordering_enabled' => [
            'label' => 'Online Ordering',
            'category' => 'commerce',
            'default_enabled' => true,
            'description' => 'Allow customers to submit new orders through online Checkout.',
            'default_conditions' => null,
        ],
        'delivery_enabled' => [
            'label' => 'Delivery Checkout',
            'category' => 'commerce',
            'default_enabled' => true,
            'description' => 'Allow customers to select Delivery as an order type at Checkout.',
            'default_conditions' => null,
        ],
        'google_oauth_enabled' => [
            'label' => 'Google Sign-In',
            'category' => 'auth',
            'default_enabled' => true,
            'description' => 'Allow customers and staff to sign in or register using Google.',
            'default_conditions' => null,
        ],
        'facebook_oauth_enabled' => [
            'label' => 'Facebook Sign-In & Linking',
            'category' => 'auth',
            'default_enabled' => true,
            'description' => 'Allow customers and staff to sign in, register, or link accounts using Facebook.',
            'default_conditions' => null,
        ],
        'loyalty_auto_stamp_enabled' => [
            'label' => 'Loyalty Auto-Stamping',
            'category' => 'loyalty',
            'default_enabled' => true,
            'description' => 'Automatically award 1 stamp for qualifying dine-in/take-out orders of ₱600 or more.',
            'default_conditions' => null,
        ],
        'public_registration_enabled' => [
            'label' => 'Public Registration',
            'category' => 'auth',
            'default_enabled' => true,
            'description' => 'Allow new visitors to create customer accounts.',
            'default_conditions' => null,
        ],
        'coffee_belt_3d_globe_enabled' => [
            'label' => '3D Coffee Belt Globe (WebGL)',
            'category' => 'experience',
            'default_enabled' => false,
            'description' => 'Enable the interactive Three.js 3D WebGL globe on Home & Our Beans. When paused, visitors see the lightweight 2.5D animated SVG Coffee Belt map.',
            'default_conditions' => null,
        ],
        'arbiter_pass_enabled' => [
            'label' => 'Arbiter Pass VIP Program',
            'category' => 'loyalty',
            'default_enabled' => true,
            'description' => 'Allow VIP applications and apply the Arbiter Pass discount on Online Checkout and POS.',
            'default_conditions' => null,
        ],
        'attendance_geofence_enabled' => [
            'label' => 'Clock-In GPS Geofence',
            'category' => 'workforce',
            'default_enabled' => true,
            'description' => 'Enforce the shop radius limit when staff clock in. Pause temporarily for off-site pop-ups or catering events.',
            'default_conditions' => null,
        ],
        'station_duty_gate_enabled' => [
            'label' => 'On-Duty Station Gate (POS / Barista / Kitchen)',
            'category' => 'workforce',
            'default_enabled' => true,
            'description' => 'Require staff to be clocked in (and within shift hours when configured) before accessing POS, Barista Queue, or Kitchen KDS. Pause temporarily during off-site events or emergencies.',
            'default_conditions' => null,
        ],
        'delivery_map_pin_required' => [
            'label' => 'Require Delivery Map Pin',
            'category' => 'commerce',
            'default_enabled' => true,
            'description' => 'Require customers to drop a map pin when adding or editing delivery addresses.',
            'default_conditions' => null,
        ],
        'order_push_notifications_enabled' => [
            'label' => 'Operational Order Alerts & Push',
            'category' => 'operations',
            'default_enabled' => true,
            'description' => 'Send live in-app and Web Push new-order alerts to baristas, kitchen staff, and admins.',
            'default_conditions' => null,
        ],
    ];

    /**
     * Load all canonical flags merged with database state.
     *
     * @return array<int, array<string, mixed>>
     */
    public function allFlags(): array
    {
        $rows = $this->loadCachedRows();
        $result = [];

        foreach (self::DEFINITIONS as $name => $meta) {
            $row = $rows[$name] ?? null;
            $conditions = $row['conditions'] ?? $meta['default_conditions'];

            if ($name === 'maintenance_banner') {
                $defaults = $meta['default_conditions'];
                $conditions = [
                    'message' => isset($conditions['message']) && is_string($conditions['message']) && trim($conditions['message']) !== ''
                        ? trim($conditions['message'])
                        : $defaults['message'],
                    'tone' => isset($conditions['tone']) && in_array($conditions['tone'], ['amber', 'red', 'green'], true)
                        ? $conditions['tone']
                        : $defaults['tone'],
                ];
            }

            $result[] = [
                'name' => $name,
                'label' => $meta['label'],
                'category' => $meta['category'],
                'description' => $meta['description'],
                'enabled' => $row !== null ? (bool) $row['enabled'] : (bool) $meta['default_enabled'],
                'conditions' => $conditions,
                'updated_at' => $row['updated_at'] ?? null,
            ];
        }

        return $result;
    }

    public function isValidFlag(string $name): bool
    {
        return array_key_exists($name, self::DEFINITIONS);
    }

    public function isEnabled(string $name, bool $default = true): bool
    {
        $rows = $this->loadCachedRows();
        if (array_key_exists($name, $rows)) {
            return (bool) $rows[$name]['enabled'];
        }

        if (isset(self::DEFINITIONS[$name])) {
            return (bool) self::DEFINITIONS[$name]['default_enabled'];
        }

        return $default;
    }

    /**
     * Public-safe status payload consumed by the storefront layout and Checkout.
     *
     * @return array<string, mixed>
     */
    public function publicStatus(): array
    {
        $flags = collect($this->allFlags())->keyBy('name');
        $banner = $flags->get('maintenance_banner');
        $bannerConditions = $banner['conditions'] ?? self::DEFINITIONS['maintenance_banner']['default_conditions'];

        return [
            'maintenance_banner' => [
                'enabled' => (bool) ($banner['enabled'] ?? false),
                'message' => (string) ($bannerConditions['message'] ?? self::DEFINITIONS['maintenance_banner']['default_conditions']['message']),
                'tone' => (string) ($bannerConditions['tone'] ?? 'amber'),
            ],
            'switches' => [
                'online_ordering_enabled' => (bool) ($flags->get('online_ordering_enabled')['enabled'] ?? true),
                'delivery_enabled' => (bool) ($flags->get('delivery_enabled')['enabled'] ?? true),
                'google_oauth_enabled' => (bool) ($flags->get('google_oauth_enabled')['enabled'] ?? true),
                'loyalty_auto_stamp_enabled' => (bool) ($flags->get('loyalty_auto_stamp_enabled')['enabled'] ?? true),
                'public_registration_enabled' => (bool) ($flags->get('public_registration_enabled')['enabled'] ?? true),
                'coffee_belt_3d_globe_enabled' => (bool) ($flags->get('coffee_belt_3d_globe_enabled')['enabled'] ?? false),
                'arbiter_pass_enabled' => (bool) ($flags->get('arbiter_pass_enabled')['enabled'] ?? true),
                'attendance_geofence_enabled' => (bool) ($flags->get('attendance_geofence_enabled')['enabled'] ?? true),
                'station_duty_gate_enabled' => (bool) ($flags->get('station_duty_gate_enabled')['enabled'] ?? true),
                'delivery_map_pin_required' => (bool) ($flags->get('delivery_map_pin_required')['enabled'] ?? true),
                'order_push_notifications_enabled' => (bool) ($flags->get('order_push_notifications_enabled')['enabled'] ?? true),
            ],
        ];
    }

    /**
     * Persist flag state and invalidate caches.
     *
     * @param array<string, mixed>|null $conditions
     * @return array<string, mixed>
     */
    public function updateFlag(string $name, bool $enabled, ?array $conditions = null): array
    {
        $meta = self::DEFINITIONS[$name];
        $existing = FeatureFlag::where('name', $name)->first();

        $nextConditions = $conditions !== null
            ? array_merge(is_array($existing?->conditions) ? $existing->conditions : (is_array($meta['default_conditions']) ? $meta['default_conditions'] : []), $conditions)
            : ($existing?->conditions ?? $meta['default_conditions']);

        FeatureFlag::updateOrCreate(
            ['name' => $name],
            [
                'description' => $meta['description'],
                'enabled' => $enabled,
                'conditions' => $nextConditions,
            ]
        );

        Cache::forget(self::CACHE_KEY);
        CacheResponse::invalidate();

        $updated = collect($this->allFlags())->firstWhere('name', $name);
        return $updated ?? [
            'name' => $name,
            'label' => $meta['label'],
            'category' => $meta['category'],
            'description' => $meta['description'],
            'enabled' => $enabled,
            'conditions' => $nextConditions,
            'updated_at' => now()->toISOString(),
        ];
    }

    /**
     * @return array<string, array{enabled: bool, conditions: array<string, mixed>|null, updated_at: string|null}>
     */
    private function loadCachedRows(): array
    {
        try {
            return Cache::remember(self::CACHE_KEY, 30, function (): array {
                $rows = FeatureFlag::whereIn('name', array_keys(self::DEFINITIONS))->get();
                $map = [];
                foreach ($rows as $row) {
                    $map[$row->name] = [
                        'enabled' => (bool) $row->enabled,
                        'conditions' => is_array($row->conditions) ? $row->conditions : null,
                        'updated_at' => $row->updated_at?->toISOString(),
                    ];
                }
                return $map;
            });
        } catch (\Throwable $e) {
            Log::warning('Failed to read feature flags; using defaults.', ['error' => $e->getMessage()]);
            return [];
        }
    }
}
