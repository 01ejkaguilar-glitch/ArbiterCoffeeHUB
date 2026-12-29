<?php

namespace Tests\Feature;

use App\Models\CoffeeBean;
use App\Models\DailyFeaturedOrigin;
use App\Models\SystemConfig;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;
use Tests\TestHelpers;

class DailyFeaturedOriginTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_public_endpoint_returns_only_active_origins_for_today_in_manila(): void
    {
        // Freeze time to Tuesday 10:30 AM Asia/Manila (open 09:00-21:00)
        Carbon::setTestNow(Carbon::create(2026, 12, 29, 10, 30, 0, 'Asia/Manila'));

        SystemConfig::updateOrCreate(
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
            ]
        );

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $brazil = CoffeeBean::create([
            'name' => 'Brazil',
            'origin_country' => 'Brazil',
            'stock_quantity' => 9999,
            'is_featured' => false,
        ]);

        $ethiopia = CoffeeBean::create([
            'name' => 'Ethiopia',
            'origin_country' => 'Ethiopia',
            'stock_quantity' => 9999,
            'is_featured' => false,
        ]);

        $colombia = CoffeeBean::create([
            'name' => 'Colombia',
            'origin_country' => 'Colombia',
            'stock_quantity' => 9999,
            'is_featured' => false,
        ]);

        // Active today during operating hours
        DailyFeaturedOrigin::create([
            'coffee_bean_id' => $brazil->id,
            'feature_date' => '2026-12-29',
            'start_time' => '09:00:00',
            'end_time' => '21:00:00',
            'promotion_text' => 'Dialed in for espresso & pour-over',
            'is_active' => true,
            'created_by' => $barista->id,
        ]);

        // Inactive today (should not appear)
        DailyFeaturedOrigin::create([
            'coffee_bean_id' => $ethiopia->id,
            'feature_date' => '2026-12-29',
            'start_time' => '09:00:00',
            'end_time' => '21:00:00',
            'is_active' => false,
            'created_by' => $barista->id,
        ]);

        // Tomorrow's bean (should not appear)
        DailyFeaturedOrigin::create([
            'coffee_bean_id' => $colombia->id,
            'feature_date' => '2026-12-30',
            'start_time' => '09:00:00',
            'end_time' => '21:00:00',
            'is_active' => true,
            'created_by' => $barista->id,
        ]);

        $res = $this->getJson('/api/v1/featured-origins/today');
        $res->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.date', '2026-12-29')
            ->assertJsonPath('data.timezone', 'Asia/Manila')
            ->assertJsonPath('data.operating_hours.day', 'tuesday')
            ->assertJsonPath('data.operating_hours.is_open', true)
            ->assertJsonCount(1, 'data.origins')
            ->assertJsonPath('data.origins.0.coffee_bean.name', 'Brazil')
            ->assertJsonPath('data.origins.0.effective_start_time', '09:00')
            ->assertJsonPath('data.origins.0.effective_end_time', '21:00')
            ->assertJsonPath('data.origins.0.is_serving_now', true);
    }

    public function test_staff_can_schedule_update_and_delete_daily_origin_with_non_featured_bean(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 29, 8, 0, 0, 'Asia/Manila'));

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $bean = CoffeeBean::create([
            'name' => 'Sagada Washed',
            'origin_country' => 'Philippines',
            'region' => 'Mountain Province',
            'stock_quantity' => 9999,
            'is_featured' => false,
        ]);

        // Available beans should include non-featured beans
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/barista/featured-origins/available-beans')
            ->assertOk()
            ->assertJsonFragment(['name' => 'Sagada Washed']);

        // Create without times -> defaults to Tuesday operating hours (09:00 - 21:00)
        $createRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/barista/featured-origins', [
                'coffee_bean_id' => $bean->id,
                'feature_date' => '2026-12-29',
                'promotion_text' => 'Morning harvest lot',
                'is_active' => true,
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.start_time', '09:00:00')
            ->assertJsonPath('data.end_time', '21:00:00');

        $originId = $createRes->json('data.id');

        // Duplicate same bean + date should return 422
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/barista/featured-origins', [
                'coffee_bean_id' => $bean->id,
                'feature_date' => '2026-12-29',
            ])
            ->assertStatus(422);

        // Public endpoint immediately sees the created entry (cache invalidated)
        $this->getJson('/api/v1/featured-origins/today')
            ->assertOk()
            ->assertJsonCount(1, 'data.origins')
            ->assertJsonPath('data.origins.0.is_serving_now', false)
            ->assertJsonPath('data.origins.0.coffee_bean.name', 'Sagada Washed');

        // Update time window
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/barista/featured-origins/{$originId}", [
                'start_time' => '07:30',
                'end_time' => '18:00',
                'special_notes' => 'Best for V60',
            ])
            ->assertOk()
            ->assertJsonPath('data.start_time', '07:30:00')
            ->assertJsonPath('data.end_time', '18:00:00')
            ->assertJsonPath('data.special_notes', 'Best for V60');

        // Public endpoint now sees is_serving_now = true at 08:00
        $this->getJson('/api/v1/featured-origins/today')
            ->assertOk()
            ->assertJsonPath('data.origins.0.is_serving_now', true);

        // Delete removes it cleanly and invalidates cache
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/barista/featured-origins/{$originId}")
            ->assertOk();

        $this->getJson('/api/v1/featured-origins/today')
            ->assertOk()
            ->assertJsonCount(0, 'data.origins');
    }
}
