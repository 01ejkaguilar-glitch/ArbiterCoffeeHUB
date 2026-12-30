<?php

use App\Models\SystemConfig;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public const OFFICIAL_TIMELINE = [
        [
            'id' => 1,
            'year' => 2022,
            'title' => 'July 2022 — The Spark (Café Molecules)',
            'description' => 'Born after the pandemic with a mission to bring third-wave specialty coffee to Bongabong, Oriental Mindoro — moving beyond commercial coffee to showcase natural origin flavors.',
            'image_url' => '',
            'order' => 1,
        ],
        [
            'id' => 2,
            'year' => 2022,
            'title' => 'August 2022 — The Hexagon Concept',
            'description' => 'Taking shape during a return to Dubai, the hexagon was chosen to symbolize the intricate complexity of specialty coffee beans under the original “Molecules” concept.',
            'image_url' => '',
            'order' => 2,
        ],
        [
            'id' => 3,
            'year' => 2022,
            'title' => 'September 2022 — All In on the Dream',
            'description' => 'The business plan was finalized and the founder left a five-year Dubai-based career to pursue specialty coffee full-time in Mindoro.',
            'image_url' => '',
            'order' => 3,
        ],
        [
            'id' => 4,
            'year' => 2022,
            'title' => 'October 2022 — 7-Hour Flask Drip & Workshops',
            'description' => 'Launched home-based Japanese Cold Drip Flask bottles brewed 7+ hours with single-origin beans, alongside Barista Workshops and Seminars to educate the local community.',
            'image_url' => '',
            'order' => 4,
        ],
        [
            'id' => 5,
            'year' => 2022,
            'title' => 'December 2022 — The Pivot Beyond Café Molecules',
            'description' => 'A trademark registration hurdle retired the name “Café Molecules.” Rising demand inspired the family to construct a physical coffee shop.',
            'image_url' => '',
            'order' => 5,
        ],
        [
            'id' => 6,
            'year' => 2023,
            'title' => 'January 2023 — Trial Run & Becoming Arbiter',
            'description' => 'Opened for a trial run with expanded drinks and seating. Adopted the name “Arbiter” to embody mediating and delivering exceptional coffee experiences.',
            'image_url' => '',
            'order' => 6,
        ],
        [
            'id' => 7,
            'year' => 2023,
            'title' => 'April 2023 — Grand Opening in BB2, Bongabong',
            'description' => 'Officially opened in Bagong Bayan 2, Bongabong, Oriental Mindoro — serving single-origin brews with zero artificial syrups, homemade pastries, and Japanese-inspired fare.',
            'image_url' => '',
            'order' => 7,
        ],
    ];

    public function up(): void
    {
        $existing = SystemConfig::where('key', 'company_timeline')->first();
        if ($existing && is_array($existing->value) && count($existing->value) > 0) {
            return;
        }

        SystemConfig::updateOrCreate(
            ['key' => 'company_timeline'],
            [
                'value' => self::OFFICIAL_TIMELINE,
                'type' => 'json',
                'description' => 'Company journey milestones displayed on About page',
            ]
        );
    }

    public function down(): void
    {
        // Only remove if it still exactly matches our seeded default
        $existing = SystemConfig::where('key', 'company_timeline')->first();
        if ($existing && is_array($existing->value) && $existing->value === self::OFFICIAL_TIMELINE) {
            $existing->delete();
        }
    }
};
