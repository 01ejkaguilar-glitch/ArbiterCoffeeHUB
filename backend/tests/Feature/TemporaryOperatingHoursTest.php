<?php

namespace Tests\Feature;

use App\Models\CoffeeBean;
use App\Models\CustomerProfile;
use App\Models\DailyFeaturedOrigin;
use App\Models\SystemConfig;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Services\OperatingHoursService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TemporaryOperatingHoursTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_admin_can_save_temporary_schedules_and_key_is_protected(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/admin/operating-hours/overrides', [
            'overrides' => [
                [
                    'id' => 'fiesta-2027',
                    'label' => 'Fiesta Extended Hours',
                    'start_date' => '2027-03-19',
                    'end_date' => '2027-03-19',
                    'is_open' => true,
                    'open' => '10:00',
                    'close' => '23:00',
                    'note' => 'Late acoustic session!',
                ],
                [
                    'id' => 'holy-week-2027',
                    'label' => 'Holy Week Closure',
                    'start_date' => '2027-03-25',
                    'end_date' => '2027-03-27',
                    'is_open' => false,
                ],
            ],
        ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(2, 'data.overrides')
            ->assertJsonPath('data.overrides.0.id', 'fiesta-2027');

        // Backward-compatible public endpoint keeps weekly keys + temporary_schedules
        $this->getJson('/api/v1/settings/operating-hours')
            ->assertOk()
            ->assertJsonPath('data.tuesday.is_open', true)
            ->assertJsonCount(2, 'data.temporary_schedules')
            ->assertJsonPath('data.temporary_schedules.1.label', 'Holy Week Closure');

        // Key cannot be accidentally deleted
        $this->deleteJson('/api/v1/admin/system/config/' . OperatingHoursService::OVERRIDES_KEY)
            ->assertStatus(422);
    }

    public function test_featured_origins_endpoint_respects_temporary_closure_and_auto_reverts(): void
    {
        $now = Carbon::create(2027, 4, 2, 12, 0, 0, 'Asia/Manila'); // Friday
        Carbon::setTestNow($now);

        $admin = User::factory()->create();
        $bean = CoffeeBean::create([
            'name' => 'Java Arabica',
            'origin_country' => 'Indonesia',
            'processing_method' => 'Washed',
            'elevation' => '1500 M',
            'tasting_notes' => 'Dark Cocoa',
            'price_per_kg' => 1400,
            'stock_quantity' => 5,
            'is_featured' => true,
        ]);

        DailyFeaturedOrigin::create([
            'coffee_bean_id' => $bean->id,
            'feature_date' => $now->toDateString(),
            'is_active' => true,
            'created_by' => $admin->id,
        ]);

        SystemConfig::setValue(OperatingHoursService::OVERRIDES_KEY, [
            [
                'id' => 'closed-apr-2',
                'label' => 'Good Friday Closure',
                'start_date' => '2027-04-02',
                'end_date' => '2027-04-02',
                'is_open' => false,
                'open' => '00:00',
                'close' => '00:00',
            ],
        ], 'json');

        $this->getJson('/api/v1/featured-origins/today')
            ->assertOk()
            ->assertJsonPath('data.operating_hours.is_open', false)
            ->assertJsonPath('data.origins.0.is_serving_now', false);

        // Next day (Saturday 2027-04-03) automatically reverts to normal weekly hours
        $saturday = Carbon::create(2027, 4, 3, 12, 0, 0, 'Asia/Manila');
        Carbon::setTestNow($saturday);
        $this->getJson('/api/v1/featured-origins/today')
            ->assertOk()
            ->assertJsonPath('data.operating_hours.is_open', true);
    }

    public function test_saving_with_announce_override_id_publishes_announcement_and_notifies_customers(): void
    {
        Notification::fake();

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        CustomerProfile::create([
            'user_id' => $customer->id,
            'taste_preferences' => [
                'order_alert_preferences' => ['announcements_and_promos' => true],
            ],
        ]);

        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/admin/operating-hours/overrides', [
            'overrides' => [
                [
                    'id' => 'renovation-day',
                    'label' => 'Bar Maintenance Day',
                    'start_date' => '2027-05-10',
                    'end_date' => '2027-05-10',
                    'is_open' => false,
                    'note' => 'Deep espresso machine calibration.',
                ],
            ],
            'announce_override_id' => 'renovation-day',
        ])
            ->assertOk()
            ->assertJsonPath('data.announcement.title', 'Schedule Update: Bar Maintenance Day')
            ->assertJsonPath('data.announcement.is_published', true);

        $this->assertDatabaseHas('announcements', [
            'title' => 'Schedule Update: Bar Maintenance Day',
            'category' => 'update',
            'is_published' => true,
        ]);

        Notification::assertSentTo($customer, AppAlertNotification::class, function (AppAlertNotification $n) {
            return str_contains($n->title, 'Bar Maintenance Day');
        });
    }

    public function test_non_admin_cannot_update_temporary_schedules(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');
        Sanctum::actingAs($barista);

        $this->putJson('/api/v1/admin/operating-hours/overrides', [
            'overrides' => [],
        ])->assertStatus(403);
    }
}
