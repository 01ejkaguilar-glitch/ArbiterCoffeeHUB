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
        SystemConfig::setValue('operating_hours', [
            'monday' => ['open' => '00:00', 'close' => '00:00', 'is_open' => false],
            'tuesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'wednesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'thursday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'friday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'saturday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'sunday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
        ], 'json', 'Store operating hours (Asia/Manila)');

        SystemConfig::setValue('contact_info', [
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
        ], 'json', 'Store contact details, address, socials, and map coordinates');
    }
}
