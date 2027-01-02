<?php

namespace Tests\Feature;

use App\Models\DeviceToken;
use App\Models\ReminderDispatch;
use App\Models\User;
use App\Services\FcmService;
use App\Services\OrderAlertService;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class NotificationOperationsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Role::firstOrCreate(['name' => 'super-admin', 'guard_name' => 'web']);
        Role::firstOrCreate(['name' => 'customer', 'guard_name' => 'web']);
    }

    public function test_notifications_prune_deletes_old_read_rows_and_preserves_unread_and_recent(): void
    {
        $user = User::factory()->create();

        $oldReadId = (string) Str::uuid();
        $recentReadId = (string) Str::uuid();
        $oldUnreadId = (string) Str::uuid();

        DB::table('notifications')->insert([
            [
                'id' => $oldReadId,
                'type' => 'App\\Notifications\\AppAlertNotification',
                'notifiable_type' => User::class,
                'notifiable_id' => $user->id,
                'data' => json_encode(['title' => 'Old Read', 'message' => 'Old']),
                'read_at' => now()->subDays(100),
                'created_at' => now()->subDays(105),
                'updated_at' => now()->subDays(100),
            ],
            [
                'id' => $recentReadId,
                'type' => 'App\\Notifications\\AppAlertNotification',
                'notifiable_type' => User::class,
                'notifiable_id' => $user->id,
                'data' => json_encode(['title' => 'Recent Read', 'message' => 'Recent']),
                'read_at' => now()->subDays(10),
                'created_at' => now()->subDays(12),
                'updated_at' => now()->subDays(10),
            ],
            [
                'id' => $oldUnreadId,
                'type' => 'App\\Notifications\\AppAlertNotification',
                'notifiable_type' => User::class,
                'notifiable_id' => $user->id,
                'data' => json_encode(['title' => 'Old Unread', 'message' => 'Keep me']),
                'read_at' => null,
                'created_at' => now()->subDays(120),
                'updated_at' => now()->subDays(120),
            ],
        ]);

        $oldDispatch = ReminderDispatch::create([
            'reminder_key' => 'old-key',
            'category' => 'vip_expiry',
            'user_id' => $user->id,
            'sent_at' => now()->subDays(200),
        ]);
        $recentDispatch = ReminderDispatch::create([
            'reminder_key' => 'recent-key',
            'category' => 'vip_expiry',
            'user_id' => $user->id,
            'sent_at' => now()->subDays(30),
        ]);

        $this->artisan('notifications:prune', ['--days' => 90, '--dispatch-days' => 180])
            ->assertExitCode(0);

        $this->assertDatabaseMissing('notifications', ['id' => $oldReadId]);
        $this->assertDatabaseHas('notifications', ['id' => $recentReadId]);
        $this->assertDatabaseHas('notifications', ['id' => $oldUnreadId]);
        $this->assertDatabaseMissing('reminder_dispatches', ['id' => $oldDispatch->id]);
        $this->assertDatabaseHas('reminder_dispatches', ['id' => $recentDispatch->id]);
    }

    public function test_scheduler_registers_reminders_and_notification_pruning(): void
    {
        $this->artisan('schedule:list')->assertExitCode(0);
        $schedule = app(Schedule::class);
        $commands = collect($schedule->events())->map(
            fn ($event) => str_replace(['"', "'"], '', (string) $event->command)
        );

        $this->assertTrue(
            $commands->contains(fn (string $cmd) => str_contains($cmd, 'reminders:dispatch --scope=frequent')),
            'Expected frequent reminder dispatch command to be scheduled. Found: ' . $commands->implode(' | ')
        );
        $this->assertTrue(
            $commands->contains(fn (string $cmd) => str_contains($cmd, 'reminders:dispatch --scope=daily')),
            'Expected daily reminder dispatch command to be scheduled. Found: ' . $commands->implode(' | ')
        );
        $this->assertTrue(
            $commands->contains(fn (string $cmd) => str_contains($cmd, 'notifications:prune')),
            'Expected notifications:prune command to be scheduled. Found: ' . $commands->implode(' | ')
        );
    }

    public function test_sysadmin_test_push_supports_native_fcm_channel(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('super-admin');
        Sanctum::actingAs($admin);

        $this->mock(FcmService::class, function ($mock) {
            $mock->shouldReceive('isConfigured')->andReturn(true);
            $mock->shouldReceive('sendToUser')->once()->andReturn([
                'sent' => 1,
                'failed' => 0,
                'expired' => 0,
            ]);
        });

        // Without any registered device token -> 422
        $this->postJson('/api/v1/system/integrations/test-push', ['channel' => 'native'])
            ->assertStatus(422);

        // Register a native Android device token -> 200
        $token = 'fcm-test-token-' . Str::random(24);
        DeviceToken::create([
            'user_id' => $admin->id,
            'platform' => 'android',
            'token' => $token,
            'token_hash' => hash('sha256', $token),
            'device_name' => 'Pixel Test',
            'app_version' => '1.0.4',
            'last_used_at' => now(),
        ]);

        $this->postJson('/api/v1/system/integrations/test-push', ['channel' => 'native'])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sent', 1)
            ->assertJsonPath('data.failed', 0)
            ->assertJsonPath('data.expired', 0)
            ->assertJsonPath('data.removed', 0)
            ->assertJsonPath('data.channel', 'native');
    }

    public function test_legacy_customer_notification_preferences_sync_with_order_alert_service(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');
        Sanctum::actingAs($user);

        $this->putJson('/api/v1/customer/notifications', [
            'email_notifications' => true,
            'sms_notifications' => false,
            'order_updates' => false,
            'promotional_offers' => false,
        ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.order_updates', false)
            ->assertJsonPath('data.promotional_offers', false);

        $fresh = $user->fresh('customerProfile');
        $tastePrefs = $fresh->customerProfile->taste_preferences;

        $this->assertFalse($tastePrefs['notification_preferences']['order_updates']);
        $this->assertFalse($tastePrefs['notification_preferences']['promotional_offers']);

        $alertPrefs = app(OrderAlertService::class)->getPreferencesForUser($fresh);
        $this->assertFalse($alertPrefs['enabled']);
        $this->assertFalse($alertPrefs['announcements_and_promos']);
    }
}
