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
                        'description' => 'Officially opened in Bagong Bayan 2, Bongabong, Oriental Mindoro — zero artificial syrups, homemade pastries, and Japanese-inspired fare.',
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
