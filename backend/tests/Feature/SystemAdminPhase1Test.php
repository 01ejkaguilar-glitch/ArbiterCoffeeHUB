<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\AuditLog;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Services\LoyaltyCardService;
use App\Services\PlatformStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;
use Tests\TestHelpers;

class SystemAdminPhase1Test extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_system_admin_endpoints_enforce_super_admin_role(): void
    {
        // Guest blocked
        $this->getJson('/api/v1/system/overview')->assertStatus(401);
        $this->getJson('/api/v1/system/audit-logs')->assertStatus(401);
        $this->getJson('/api/v1/system/sessions')->assertStatus(401);
        $this->getJson('/api/v1/system/feature-flags')->assertStatus(401);

        // Customer blocked
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/overview')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/audit-logs')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/sessions')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/feature-flags')->assertStatus(403);

        // Regular admin blocked from /system/*
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/overview')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/audit-logs')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/sessions')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/feature-flags')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->putJson('/api/v1/system/feature-flags/online_ordering_enabled', ['enabled' => false])->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/system/cache/clear')->assertStatus(403);

        // Super admin allowed
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');
        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/overview')
            ->assertOk()
            ->assertJsonStructure([
                'success',
                'data' => [
                    'status',
                    'timestamp',
                    'services' => ['database', 'cache', 'storage', 'queue'],
                    'runtime' => ['php_version', 'laravel_version', 'environment', 'memory_peak_mb', 'cache_hit_rate'],
                    'governance' => ['total_users', 'active_users', 'super_admins_count', 'locked_accounts_count', 'active_sessions_count', 'audit_events_24h', 'audit_warnings_24h', 'paused_switches_count', 'maintenance_banner_enabled'],
                ],
            ]);

        // Public status endpoint accessible without auth
        $this->getJson('/api/v1/system/status')
            ->assertOk()
            ->assertJsonPath('data.maintenance_banner.enabled', false)
            ->assertJsonPath('data.switches.online_ordering_enabled', true);
    }

    public function test_session_management_never_leaks_tokens_and_supports_revocation(): void
    {
        $superAdmin = User::factory()->create(['email' => 'root@arbiter.com']);
        $superAdmin->assignRole('super-admin');
        $superToken = $superAdmin->createToken('root-device', ['*'], now()->addDays(7));

        $barista = User::factory()->create(['email' => 'barista-pos@arbiter.com']);
        $barista->assignRole('barista');
        $baristaToken1 = $barista->createToken('pos-tablet-1', ['*'], now()->addDays(7));
        $baristaToken2 = $barista->createToken('pos-tablet-2', ['*'], now()->addDays(7));

        $customer = User::factory()->create(['email' => 'cust@arbiter.com']);
        $customer->assignRole('customer');
        $customerToken = $customer->createToken('cust-phone', ['*'], now()->addDays(7));

        $headers = ['Authorization' => 'Bearer ' . $superToken->plainTextToken];

        // Listing excludes raw token hashes
        $listRes = $this->withHeaders($headers)->getJson('/api/v1/system/sessions')->assertOk();
        $items = $listRes->json('data.data');
        $this->assertNotEmpty($items);
        foreach ($items as $row) {
            $this->assertArrayNotHasKey('token', $row);
        }

        // Cannot revoke current session
        $this->withHeaders($headers)
            ->deleteJson('/api/v1/system/sessions/' . $superToken->accessToken->id)
            ->assertStatus(422);

        // Revoke single barista session
        $this->withHeaders($headers)
            ->deleteJson('/api/v1/system/sessions/' . $baristaToken1->accessToken->id)
            ->assertOk();
        $this->assertNull(PersonalAccessToken::find($baristaToken1->accessToken->id));

        // Revoke all staff sessions terminates remaining barista token, preserves customer + super-admin
        $this->withHeaders($headers)
            ->postJson('/api/v1/system/sessions/revoke-staff')
            ->assertOk()
            ->assertJsonPath('data.revoked_count', 1);

        $this->assertNull(PersonalAccessToken::find($baristaToken2->accessToken->id));
        $this->assertNotNull(PersonalAccessToken::find($customerToken->accessToken->id));
        $this->assertNotNull(PersonalAccessToken::find($superToken->accessToken->id));

        // Audit logs recorded revocation actions
        $this->assertTrue(AuditLog::where('action', 'session_revoked')->exists());
        $this->assertTrue(AuditLog::where('action', 'staff_sessions_revoked')->exists());

        // Revoke user sessions for customer
        $this->withHeaders($headers)
            ->postJson('/api/v1/system/sessions/revoke-user/' . $customer->id)
            ->assertOk()
            ->assertJsonPath('data.revoked_count', 1);
        $this->assertNull(PersonalAccessToken::find($customerToken->accessToken->id));
    }

    public function test_feature_flags_and_kill_switches_enforce_behavior_and_log_audit(): void
    {
        config(['services.google.client_id' => 'test-google-client-id']);

        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $category = Category::create([
            'name' => 'Espresso',
            'slug' => 'espresso',
            'is_active' => true,
        ]);
        $product = Product::create([
            'category_id' => $category->id,
            'name' => 'Americano',
            'slug' => 'americano',
            'description' => 'Hot americano',
            'price' => 700.00,
            'is_available' => true,
        ]);

        // Maintenance banner update
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/maintenance_banner', [
                'enabled' => true,
                'conditions' => [
                    'message' => 'Scheduled maintenance tonight at 11 PM.',
                    'tone' => 'red',
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.conditions.tone', 'red');

        $this->getJson('/api/v1/system/status')
            ->assertOk()
            ->assertJsonPath('data.maintenance_banner.enabled', true)
            ->assertJsonPath('data.maintenance_banner.message', 'Scheduled maintenance tonight at 11 PM.')
            ->assertJsonPath('data.maintenance_banner.tone', 'red');

        // Disable delivery only
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/delivery_enabled', ['enabled' => false])
            ->assertOk();

        $address = Address::create([
            'user_id' => $customer->id,
            'type' => 'home',
            'street' => '123 Test St',
            'city' => 'Bongabong',
            'province' => 'Oriental Mindoro',
            'postal_code' => '5211',
            'is_default' => true,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'order_type' => 'delivery',
                'delivery_address_id' => $address->id,
                'payment_method' => 'cash',
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
            ])
            ->assertStatus(503);

        // Disable online ordering
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/online_ordering_enabled', ['enabled' => false])
            ->assertOk();

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'order_type' => 'take-out',
                'payment_method' => 'cash',
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
            ])
            ->assertStatus(503);

        // Disable public registration
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/public_registration_enabled', ['enabled' => false])
            ->assertOk();

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Blocked User',
            'email' => 'blocked@example.com',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
        ])->assertStatus(503);

        // Disable Google OAuth
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/google_oauth_enabled', ['enabled' => false])
            ->assertOk();

        $this->getJson('/api/v1/auth/providers')
            ->assertOk()
            ->assertJsonPath('data.google.enabled', false);

        // Disable loyalty auto-stamping skips awarding stamps
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/loyalty_auto_stamp_enabled', ['enabled' => false])
            ->assertOk();

        $order = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-TEST-LOY-001',
            'status' => 'completed',
            'order_type' => 'dine-in',
            'subtotal' => 700,
            'delivery_fee' => 0,
            'total_amount' => 700,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);
        $stamp = app(LoyaltyCardService::class)->awardStampForOrder($order, $superAdmin->id);
        $this->assertNull($stamp);

        // Audit logs captured feature flag changes and support filtering
        $auditRes = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/audit-logs?event_type=system&severity=warning')
            ->assertOk();
        $this->assertGreaterThanOrEqual(5, $auditRes->json('data.total'));

        // Unknown flag returns 404
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/not_a_real_flag', ['enabled' => false])
            ->assertStatus(404);
    }

    public function test_coffee_belt_3d_globe_flag_defaults_disabled_and_toggles_live(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        // Default is disabled (Option 3 2.5D animated SVG map is active)
        $this->getJson('/api/v1/system/status')
            ->assertOk()
            ->assertJsonPath('data.switches.coffee_belt_3d_globe_enabled', false);

        // Enable Option 1 3D WebGL globe via System Admin controls
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/coffee_belt_3d_globe_enabled', ['enabled' => true])
            ->assertOk()
            ->assertJsonPath('data.enabled', true);

        $this->getJson('/api/v1/system/status')
            ->assertOk()
            ->assertJsonPath('data.switches.coffee_belt_3d_globe_enabled', true);

        // Disable again
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/coffee_belt_3d_globe_enabled', ['enabled' => false])
            ->assertOk();

        $this->getJson('/api/v1/system/status')
            ->assertOk()
            ->assertJsonPath('data.switches.coffee_belt_3d_globe_enabled', false);
    }

    public function test_last_active_super_admin_cannot_be_demoted_or_deactivated(): void
    {
        $onlySuper = User::factory()->create();
        $onlySuper->assignRole('super-admin');

        $this->actingAs($onlySuper, 'sanctum')
            ->putJson("/api/v1/admin/users/{$onlySuper->id}", ['role' => 'admin'])
            ->assertStatus(403);

        // Even with a second actor attempting demotion/deactivation on a single super-admin via service state
        $superA = User::factory()->create();
        $superA->assignRole('super-admin');
        $superB = User::factory()->create();
        $superB->assignRole('super-admin');

        // Delete $onlySuper first so 2 remain, then demote $superA (allowed because 1 remains after)
        $this->actingAs($superB, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$onlySuper->id}")
            ->assertOk();

        $this->actingAs($superB, 'sanctum')
            ->putJson("/api/v1/admin/users/{$superA->id}", ['role' => 'admin'])
            ->assertOk();

        // Now $superB is the last active super-admin; role change is blocked (self-guard or last-super-admin guard)
        $this->actingAs($superB, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$superB->id}")
            ->assertStatus(403);

        // Cache clear endpoint works and writes audit log
        $this->actingAs($superB, 'sanctum')
            ->postJson('/api/v1/system/cache/clear')
            ->assertOk()
            ->assertJsonStructure(['data' => ['cleared', 'timestamp']]);

        $this->assertTrue(AuditLog::where('action', 'cache_cleared')->exists());
    }

    public function test_new_feature_kill_switches_enforce_behavior(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        // 1. Arbiter Pass kill switch pauses applications & reflects publicly
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/arbiter_pass_enabled', ['enabled' => false])
            ->assertOk();
        $this->getJson('/api/v1/system/status')
            ->assertOk()
            ->assertJsonPath('data.switches.arbiter_pass_enabled', false);
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/customer/arbiter-pass/apply')
            ->assertStatus(503);

        // 2. Delivery Map Pin kill switch relaxes required coordinates on address save
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/customer/addresses', [
                'type' => 'home',
                'street' => '123 Test St',
                'city' => 'Bongabong',
                'province' => 'Oriental Mindoro',
                'postal_code' => '5211',
            ])->assertStatus(422);

        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/delivery_map_pin_required', ['enabled' => false])
            ->assertOk();

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/customer/addresses', [
                'type' => 'home',
                'street' => '123 Test St',
                'city' => 'Bongabong',
                'province' => 'Oriental Mindoro',
                'postal_code' => '5211',
            ])->assertStatus(201);

        // 3. Attendance geofence kill switch overrides stored enabled flag
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/attendance_geofence_enabled', ['enabled' => false])
            ->assertOk();
        $geofenceEval = app(\App\Services\AttendanceGeofenceService::class)->evaluate(14.5995, 120.9842);
        $this->assertFalse($geofenceEval['enforced']);
        $this->assertTrue($geofenceEval['allowed']);

        // 4. Order push alerts kill switch suppresses staff alert dispatch
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson('/api/v1/system/feature-flags/order_push_notifications_enabled', ['enabled' => false])
            ->assertOk();
        $order = Order::factory()->create(['user_id' => $customer->id, 'order_number' => 'ORD-ALERT-OFF-1']);
        $sentCount = app(\App\Services\OrderAlertService::class)->notifyStaffAndAdminsOfNewOrder($order, 'online', $customer->id);
        $this->assertSame(0, $sentCount);
    }

    public function test_contact_info_includes_live_delivery_fee_and_gcash_and_protects_core_keys(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $admin->givePermissionTo(\Spatie\Permission\Models\Permission::firstOrCreate(['name' => 'manage settings', 'guard_name' => 'web']));

        $this->seed(\Database\Seeders\SystemConfigSeeder::class);

        $this->getJson('/api/v1/settings/contact-info')
            ->assertOk()
            ->assertJsonPath('data.delivery_fee', 50)
            ->assertJsonPath('data.gcash_number', '0977 278 8903')
            ->assertJsonPath('data.gcash_account_name', 'Cyril Fregian Eson');

        // Core setting cannot be deleted
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/system/config/delivery_fee')
            ->assertStatus(422);
        $this->actingAs($admin, 'sanctum')
            ->deleteJson('/api/v1/admin/system/config/gcash_payment')
            ->assertStatus(422);
    }
}
