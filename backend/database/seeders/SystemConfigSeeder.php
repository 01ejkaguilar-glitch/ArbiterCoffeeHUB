<?php

namespace Database\Seeders;

use App\Models\SystemConfig;
use Illuminate\Database\Seeder;

class SystemConfigSeeder extends Seeder
{
    /**
     * Seed canonical store business information into system_configs.
     */
    public function run(): void
    {
        SystemConfig::firstOrCreate(
            ['key' => 'operating_hours'],
            [
                'value' => [
                    'monday' => ['open' => '00:00', 'close' => '00:00', 'is_open' => false],
                    'tuesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
                    'wednesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
                    'thursday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
                    'friday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
                    'saturday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
                    'sunday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
                ],
                'type' => 'json',
                'description' => 'Store operating hours (Asia/Manila)',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'contact_info'],
            [
                'value' => [
                    'phone' => '0977 278 8903',
                    'email' => 'arbitercoffee.ph@gmail.com',
                    'address' => [
                        'street' => 'Behind House, 146 Bagong Bayan 2',
                        'city' => 'Bongabong',
                        'province' => 'Oriental Mindoro',
                        'postal_code' => '5211',
                        'country' => 'Philippines',
                    ],
                    'social_media' => [
                        'facebook' => 'https://www.facebook.com/profile.php?id=100085413528378',
                        'instagram' => 'https://instagram.com/arbitercoffee.ph',
                        'tiktok' => 'https://tiktok.com/@arbitercoffee.ph',
                        'twitter' => '',
                    ],
                    'map_coordinates' => [
                        'latitude' => 12.751724280270828,
                        'longitude' => 121.48253475276138,
                    ],
                ],
                'type' => 'json',
                'description' => 'Store contact details, address, socials, and map coordinates',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'delivery_fee'],
            ['value' => 50, 'type' => 'number', 'description' => 'Standard delivery fee (PHP)']
        );

        SystemConfig::firstOrCreate(
            ['key' => 'gcash_payment'],
            [
                'value' => [
                    'number' => '0977 278 8903',
                    'account_name' => 'Cyril Fregian Eson',
                ],
                'type' => 'json',
                'description' => 'GCash recipient number and account holder name shown at Checkout',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'arbiter_pass_config'],
            [
                'value' => [
                    'spend_threshold' => 5000,
                    'discount_percent' => 5,
                    'validity_months' => 12,
                    'birthday_window' => 'birth_month',
                ],
                'type' => 'json',
                'description' => 'Arbiter Pass VIP spend threshold, discount rate, validity, and birthday perk rules',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'attendance_geofence'],
            [
                'value' => [
                    'enabled' => true,
                    'shop_name' => 'Arbiter Coffee Shop',
                    'shop_latitude' => 12.7515873,
                    'shop_longitude' => 121.4825682,
                    'radius_meters' => 1000,
                ],
                'type' => 'json',
                'description' => 'Staff Clock-In GPS geofence anchor coordinates and radius (meters)',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'reminder_automation'],
            [
                'value' => [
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
                ],
                'type' => 'json',
                'description' => 'Automated customer & operations notification and reminder rules',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'combo_set_config'],
            [
                'value' => [
                    'enabled' => true,
                    'addon_price' => 145,
                    'included_soup' => 'Miso Soup',
                    'drink_size_label' => '12oz',
                    'eligible_category_names' => ['Japanese Rice Bowls', 'Japanese Noodles'],
                    'drink_category_names' => ['Global Signature Beverages', 'Signature Beverages'],
                ],
                'type' => 'json',
                'description' => 'Inline Combo Set upgrade price, included soup, eligible main categories, and drink categories',
            ]
        );

        SystemConfig::firstOrCreate(
            ['key' => 'company_timeline'],
            [
                'value' => [
                    [
                        'id' => 1,
                        'year' => 2022,
                        'title' => 'July 2022 — The Spark (Café Molecules)',
                        'description' => 'Born after the pandemic with a mission to bring third-wave specialty coffee to Bongabong, Oriental Mindoro.',
                        'image_url' => '',
                        'order' => 1,
                    ],
                    [
                        'id' => 2,
                        'year' => 2022,
                        'title' => 'August 2022 — The Hexagon Concept',
                        'description' => 'Chosen during a return to Dubai to symbolize the intricate complexity of specialty coffee beans.',
                        'image_url' => '',
                        'order' => 2,
                    ],
                    [
                        'id' => 3,
                        'year' => 2022,
                        'title' => 'September 2022 — All In on the Dream',
                        'description' => 'Business plan finalized; founder left a five-year Dubai-based career to pursue specialty coffee full-time.',
                        'image_url' => '',
                        'order' => 3,
                    ],
                    [
                        'id' => 4,
                        'year' => 2022,
                        'title' => 'October 2022 — 7-Hour Flask Drip & Workshops',
                        'description' => 'Launched home-based Japanese Cold Drip Flask bottles brewed 7+ hours alongside Barista Workshops and Seminars.',
                        'image_url' => '',
                        'order' => 4,
                    ],
                    [
                        'id' => 5,
                        'year' => 2022,
                        'title' => 'December 2022 — The Pivot Beyond Café Molecules',
                        'description' => 'A trademark hurdle retired “Café Molecules,” inspiring the family to build a physical coffee shop.',
                        'image_url' => '',
                        'order' => 5,
                    ],
                    [
                        'id' => 6,
                        'year' => 2023,
                        'title' => 'January 2023 — Trial Run & Becoming Arbiter',
                        'description' => 'Opened for a trial run with expanded seating and adopted the name “Arbiter.”',
                        'image_url' => '',
                        'order' => 6,
                    ],
                    [
                        'id' => 7,
                        'year' => 2023,
                        'title' => 'April 2023 — Grand Opening in BB2, Bongabong',
                        'description' => 'Officially opened in Bagong Bayan 2, Bongabong, Oriental Mindoro — no artificial syrups, homemade pastries, and Japanese-inspired fare.',
                        'image_url' => '',
                        'order' => 7,
                    ],
                ],
                'type' => 'json',
                'description' => 'Company journey milestones displayed on About page',
            ]
        );
    }
}
