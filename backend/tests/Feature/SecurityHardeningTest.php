<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\BaseController;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;
use Tests\TestHelpers;

class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_public_health_is_minimal_and_detailed_health_and_metrics_require_admin(): void
    {
        $publicHealth = $this->getJson('/api/v1/health');
        $publicHealth->assertOk()
            ->assertJsonStructure(['status', 'timestamp'])
            ->assertJsonPath('status', 'ok')
            ->assertJsonMissingPath('environment')
            ->assertJsonMissingPath('services')
            ->assertJsonMissingPath('metrics');

        // Guest blocked
        $this->getJson('/api/v1/health/database')->assertStatus(401);
        $this->get('/api/v1/metrics', ['Accept' => 'application/json'])->assertStatus(401);

        // Customer blocked
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/health/database')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->get('/api/v1/metrics', ['Accept' => 'application/json'])->assertStatus(403);

        // Admin allowed
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/health/database')->assertOk()->assertJsonStructure(['services', 'metrics']);
        $this->actingAs($admin, 'sanctum')->get('/api/v1/metrics')->assertOk();
    }

    public function test_admin_cannot_escalate_or_modify_super_admin_and_weak_password_rejected(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $other = User::factory()->create();
        $other->assignRole('customer');

        // Weak password rejected
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/users', [
                'name' => 'Weak Pw',
                'email' => 'weak@example.com',
                'password' => 'password123',
                'role' => 'customer',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['password']);

        // Admin cannot create super-admin
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/users', [
                'name' => 'Escalate',
                'email' => 'escalate@example.com',
                'password' => 'StrongPass123!',
                'role' => 'super-admin',
            ])->assertStatus(403);

        // Admin cannot promote existing user to super-admin
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/users/{$other->id}", ['role' => 'super-admin'])
            ->assertStatus(403);

        // Admin cannot modify or deactivate super-admin
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/users/{$superAdmin->id}", ['name' => 'Hijacked'])
            ->assertStatus(403);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$superAdmin->id}")
            ->assertStatus(403);

        // Super-admin CAN assign super-admin
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/admin/users', [
                'name' => 'Legit Super',
                'email' => 'legit-super@example.com',
                'password' => 'StrongPass123!',
                'role' => 'super-admin',
            ])->assertStatus(201);
    }

    public function test_deactivating_user_revokes_existing_tokens(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $customer->createToken('auth_token', ['*'], now()->addDays(7));
        $this->assertSame(1, $customer->tokens()->count());

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$customer->id}")
            ->assertOk();

        $this->assertSame(0, $customer->tokens()->count());
        $this->assertSoftDeleted('users', ['id' => $customer->id]);
    }

    public function test_token_refresh_bounds_expiry_window_and_blocks_locked_accounts(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        // Expired 10 days ago (> 7-day grace window) -> 401 and deleted
        $stale = $user->createToken('auth_token', ['*'], now()->subDays(10));
        $this->withHeaders(['Authorization' => 'Bearer ' . $stale->plainTextToken])
            ->postJson('/api/v1/auth/refresh-token')
            ->assertStatus(401);
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $stale->accessToken->id]);

        // Expired 1 day ago (within 7-day grace window) -> 200
        $recent = $user->createToken('auth_token', ['*'], now()->subDay());
        $this->withHeaders(['Authorization' => 'Bearer ' . $recent->plainTextToken])
            ->postJson('/api/v1/auth/refresh-token')
            ->assertOk()
            ->assertJsonStructure(['data' => ['token', 'expires_in']]);

        // Locked account -> 423
        $user->forceFill(['locked_until' => now()->addMinutes(15)])->save();
        $active = $user->createToken('auth_token', ['*'], now()->addDays(3));
        $this->withHeaders(['Authorization' => 'Bearer ' . $active->plainTextToken])
            ->postJson('/api/v1/auth/refresh-token')
            ->assertStatus(423);
    }

    public function test_base_controller_strips_errors_on_500_when_debug_is_false(): void
    {
        $controller = new class extends BaseController {
            public function boom()
            {
                return $this->sendError('Internal failure', 500, ['error' => 'SQLSTATE secret schema']);
            }
        };

        config(['app.debug' => false]);
        $prod = $controller->boom()->getData(true);
        $this->assertFalse($prod['success']);
        $this->assertArrayNotHasKey('errors', $prod);

        config(['app.debug' => true]);
        $debug = $controller->boom()->getData(true);
        $this->assertSame('SQLSTATE secret schema', $debug['errors']['error']);
    }

    public function test_public_and_2fa_endpoints_are_rate_limited(): void
    {
        Notification::fake();

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/verify-2fa', [
                'temp_token' => 'invalid-token',
                'code' => '123456',
            ])->assertStatus(401);
        }
        $this->postJson('/api/v1/auth/verify-2fa', [
            'temp_token' => 'invalid-token',
            'code' => '123456',
        ])->assertStatus(429);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/feedback', [
                'type' => 'general',
                'rating' => 5,
                'message' => 'Testing rate limit ' . $i,
            ])->assertStatus(201);
        }
        $this->postJson('/api/v1/feedback', [
            'type' => 'general',
            'rating' => 5,
            'message' => 'Rate limited attempt',
        ])->assertStatus(429);
    }

    public function test_customer_cannot_trigger_staff_only_order_notifications(): void
    {
        Notification::fake();

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $order = Order::factory()->create(['user_id' => $customer->id]);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/notifications", ['type' => 'order_ready'])
            ->assertStatus(403);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/notifications", ['type' => 'order_created'])
            ->assertOk();
    }

    public function test_cache_response_hides_cache_key_when_debug_is_false(): void
    {
        config(['app.debug' => false]);

        $res = $this->getJson('/api/v1/settings/operating-hours');
        $res->assertOk();
        $this->assertNull($res->headers->get('X-Cache-Key'));
    }

    public function test_register_accepts_8_character_strong_password_and_rejects_7_character(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Too Short',
            'email' => 'short7@example.com',
            'password' => 'Pass12!',
            'password_confirmation' => 'Pass12!',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['password']);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Valid Eight',
            'email' => 'valid8@example.com',
            'password' => 'Pass123!',
            'password_confirmation' => 'Pass123!',
        ])->assertStatus(201)
            ->assertJsonPath('success', true);
    }

    public function test_admin_can_update_user_role_and_revokes_tokens(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $customer->createToken('web');
        $this->assertSame(1, $customer->tokens()->count());

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/users/{$customer->id}", ['role' => 'barista'])
            ->assertOk();

        $fresh = $customer->fresh();
        $this->assertTrue($fresh->hasRole('barista'));
        $this->assertFalse($fresh->hasRole('customer'));
        $this->assertSame(0, $fresh->tokens()->count());
    }

    public function test_admin_cannot_change_own_role(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/users/{$admin->id}", ['role' => 'customer'])
            ->assertStatus(403);

        $this->assertTrue($admin->fresh()->hasRole('admin'));
    }

    public function test_admin_role_update_and_create_work_with_real_sanctum_token_and_web_guard_roles_only(): void
    {
        // Mirror production: RoleSeeder creates roles for the 'web' guard only.
        Role::where('guard_name', '!=', 'web')->delete();
        Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => 'web']);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $token = $admin->createToken('web')->plainTextToken;

        $this->withToken($token)
            ->patchJson("/api/v1/admin/users/{$customer->id}", ['role' => 'barista'])
            ->assertOk();

        $fresh = $customer->fresh();
        $this->assertTrue($fresh->hasRole('barista'));
        $this->assertFalse($fresh->hasRole('customer'));

        $this->withToken($token)
            ->postJson('/api/v1/admin/users', [
                'name' => 'Staff Member',
                'email' => 'staff.guard@example.com',
                'password' => 'StrongPass123!',
                'role' => 'kitchen-staff',
            ])
            ->assertStatus(201);
    }
}
