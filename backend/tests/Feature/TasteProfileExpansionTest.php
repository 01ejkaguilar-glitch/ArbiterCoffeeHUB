<?php

namespace Tests\Feature;

use App\Models\ArbiterPass;
use App\Models\CoffeeBean;
use App\Models\CustomerProfile;
use App\Models\DailyFeaturedOrigin;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Services\ArbiterPassService;
use App\Services\LoyaltyCardService;
use App\Services\ReminderService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TasteProfileExpansionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
    }

    public function test_saving_taste_profile_invalidates_suffixed_rec_cache_and_updates_personalization_level(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $floralBean = CoffeeBean::create([
            'name' => 'Ethiopia Guji',
            'origin_country' => 'Ethiopia',
            'processing_method' => 'Washed',
            'elevation' => '1950 M',
            'tasting_notes' => 'Jasmine, Bergamot, Lemon',
            'price_per_kg' => 1500,
            'stock_quantity' => 10,
            'is_featured' => false,
        ]);

        CoffeeBean::create([
            'name' => 'Sumatra Mandheling',
            'origin_country' => 'Indonesia',
            'processing_method' => 'Natural',
            'elevation' => '1200 M',
            'tasting_notes' => 'Earthy, Smoky, Dark Cocoa',
            'price_per_kg' => 1400,
            'stock_quantity' => 10,
            'is_featured' => false,
        ]);

        Sanctum::actingAs($customer);

        // Prime cache with no taste profile
        $before = $this->getJson('/api/v1/recommendations/homepage')
            ->assertOk()
            ->assertJsonPath('data.personalization_level', 'None - General Recommendations');
        $this->assertTrue(Cache::has("coffee_bean_recommendations_{$customer->id}_3"));

        // Save specialty Taste Profile
        $this->putJson('/api/v1/customer/profile', [
            'taste_preferences' => [
                'flavor_families' => ['floral', 'fruity'],
                'flavor_notes' => ['Jasmine', 'Lemon'],
                'favorite_roast' => 'washed',
                'brew_style' => 'pour_over',
                'serving_temp' => 'hot',
                'acidity_level' => 'bright',
                'milk_preference' => 'black',
            ],
        ])->assertOk();

        // Suffixed cache must be cleared
        $this->assertFalse(Cache::has("coffee_bean_recommendations_{$customer->id}_3"));

        // Personalization upgrades to Medium and Ethiopia Guji ranks #1
        $after = $this->getJson('/api/v1/recommendations/homepage')
            ->assertOk()
            ->assertJsonPath('data.personalization_level', 'Medium - Partially Personalized');

        $this->assertSame($floralBean->id, $after->json('data.recommended_coffee_beans.0.id'));
    }

    public function test_featured_origin_reminder_personalizes_for_matching_palate(): void
    {
        Notification::fake();
        $now = Carbon::create(2027, 1, 2, 8, 30, 0, 'Asia/Manila');
        Carbon::setTestNow($now);

        $bean = CoffeeBean::create([
            'name' => 'Java Arabica',
            'origin_country' => 'Indonesia',
            'processing_method' => 'Washed',
            'elevation' => '1500 M',
            'tasting_notes' => 'Dark Cocoa, Brown Spice, Sweet',
            'price_per_kg' => 1400,
            'stock_quantity' => 5,
            'is_featured' => true,
        ]);

        $creator = User::factory()->create();
        DailyFeaturedOrigin::create([
            'coffee_bean_id' => $bean->id,
            'feature_date' => $now->toDateString(),
            'is_active' => true,
            'created_by' => $creator->id,
        ]);

        $matchedUser = User::factory()->create();
        $matchedUser->assignRole('customer');
        CustomerProfile::create([
            'user_id' => $matchedUser->id,
            'taste_preferences' => [
                'flavor_families' => ['nutty-cocoa'],
                'flavor_notes' => ['Dark Cocoa'],
                'order_alert_preferences' => ['featured_origins' => true],
            ],
        ]);

        $plainUser = User::factory()->create();
        $plainUser->assignRole('customer');
        CustomerProfile::create([
            'user_id' => $plainUser->id,
            'taste_preferences' => [
                'order_alert_preferences' => ['featured_origins' => true],
            ],
        ]);

        app(ReminderService::class)->dispatchScheduledReminders('daily', $now);

        Notification::assertSentTo($matchedUser, AppAlertNotification::class, function (AppAlertNotification $n) {
            return str_contains($n->title, 'Palate Match') && str_contains($n->title, 'Java Arabica');
        });

        Notification::assertSentTo($plainUser, AppAlertNotification::class, function (AppAlertNotification $n) {
            return str_contains($n->title, "Today's Featured Origin:") && !str_contains($n->title, 'Palate Match');
        });

        Carbon::setTestNow();
    }

    public function test_pos_lookups_include_barista_palate_summary(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $customer = User::factory()->create(['name' => 'Maria Santos']);
        $customer->assignRole('customer');
        CustomerProfile::create([
            'user_id' => $customer->id,
            'taste_preferences' => [
                'flavor_families' => ['floral', 'fruity'],
                'flavor_notes' => ['Jasmine'],
                'favorite_roast' => 'washed',
                'brew_style' => 'pour_over',
                'serving_temp' => 'iced',
                'milk_preference' => 'black',
            ],
        ]);

        $card = app(LoyaltyCardService::class)->getOrCreateActiveCard($customer);
        $pass = ArbiterPass::create([
            'user_id' => $customer->id,
            'pass_number' => 'ARB-PASS-TESTPAL1',
            'card_number' => 'ARB 2027 0102 0001',
            'status' => 'active',
            'spend_at_qualification' => 5000,
            'issued_at' => now(),
            'expires_at' => now()->addYear(),
            'approved_by' => $barista->id,
        ]);

        Sanctum::actingAs($barista);

        $this->getJson('/api/v1/barista/pos/loyalty/lookup?q=' . $card->card_number)
            ->assertOk()
            ->assertJsonPath('data.taste_profile.has_profile', true)
            ->assertJsonPath('data.taste_profile.process', 'Washed')
            ->assertJsonPath('data.taste_profile.brew_style', 'Pour-Over / Filter');

        $this->getJson('/api/v1/barista/pos/arbiter-pass/lookup?code=' . $pass->pass_number)
            ->assertOk()
            ->assertJsonPath('data.taste_profile.has_profile', true)
            ->assertJsonPath('data.taste_profile.serving_temp', 'Iced');
    }

    public function test_admin_palate_insights_aggregates_shop_demand(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $u1 = User::factory()->create();
        CustomerProfile::create([
            'user_id' => $u1->id,
            'taste_preferences' => [
                'flavor_families' => ['floral', 'sweet'],
                'flavor_notes' => ['Jasmine', 'Caramel'],
                'favorite_roast' => 'washed',
                'brew_style' => 'pour_over',
                'serving_temp' => 'hot',
                'acidity_level' => 'bright',
                'milk_preference' => 'black',
            ],
        ]);

        $u2 = User::factory()->create();
        CustomerProfile::create([
            'user_id' => $u2->id,
            'taste_preferences' => [
                'flavor_families' => ['nutty-cocoa', 'sweet'],
                'flavor_notes' => ['Dark Cocoa', 'Caramel'],
                'favorite_roast' => 'natural',
                'brew_style' => 'milk_craft',
                'serving_temp' => 'iced',
                'acidity_level' => 'low',
                'milk_preference' => 'oat',
            ],
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/analytics/palate-insights')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_profiles', 2)
            ->assertJsonPath('data.flavor_families.0.id', 'sweet')
            ->assertJsonPath('data.flavor_families.0.count', 2)
            ->assertJsonPath('data.top_notes.0.note', 'Caramel')
            ->assertJsonPath('data.top_notes.0.count', 2);
    }
}
