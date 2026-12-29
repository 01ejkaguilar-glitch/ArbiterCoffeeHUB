<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\AuditLog;
use App\Models\CustomerProfile;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tests\TestHelpers;

class SystemAdminPhase3Test extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_phase3_endpoints_require_super_admin(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $target = User::factory()->create();
        $target->assignRole('customer');

        $this->getJson('/api/v1/system/security')->assertStatus(401);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/security')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/privacy/users')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/backups')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/system/impersonate/{$target->id}", ['reason' => 'debug issue'])->assertStatus(403);
    }

    public function test_impersonation_is_audited_blocks_super_admin_and_guards_sensitive_actions(): void
    {
        $superAdmin = User::factory()->create(['email' => 'root@arbiter.com']);
        $superAdmin->assignRole('super-admin');

        $otherSuper = User::factory()->create(['email' => 'root2@arbiter.com']);
        $otherSuper->assignRole('super-admin');

        $customer = User::factory()->create(['email' => 'buyer@arbiter.com', 'password' => bcrypt('StrongPass123!')]);
        $customer->assignRole('customer');

        // Cannot impersonate another super-admin
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/system/impersonate/{$otherSuper->id}", ['reason' => 'testing guard'])
            ->assertStatus(403);

        // Start View As customer
        $impRes = $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/system/impersonate/{$customer->id}", ['reason' => 'Investigating order bug'])
            ->assertOk()
            ->assertJsonPath('data.user.email', 'buyer@arbiter.com')
            ->assertJsonPath('data.user.impersonation.active', true);

        $impToken = $impRes->json('data.token');
        $this->assertNotEmpty($impToken);
        $this->assertTrue(AuditLog::where('action', 'impersonation_started')->exists());

        // Clear cached guard user so subsequent requests authenticate purely via the impersonation Bearer token
        $this->app['auth']->forgetGuards();

        // Sensitive actions blocked while impersonating
        $headers = ['Authorization' => 'Bearer ' . $impToken];
        $this->withHeaders($headers)
            ->getJson('/api/v1/auth/user')
            ->assertOk()
            ->assertJsonPath('data.user.impersonation.active', true);

        $this->withHeaders($headers)
            ->putJson('/api/v1/customer/change-password', [
                'current_password' => 'StrongPass123!',
                'password' => 'AnotherStrong123!',
                'password_confirmation' => 'AnotherStrong123!',
            ])
            ->assertStatus(403);

        $this->withHeaders($headers)
            ->deleteJson('/api/v1/customer/account', ['password' => 'StrongPass123!'])
            ->assertStatus(403);

        // Cannot access /system/* with impersonation token
        $this->withHeaders($headers)
            ->getJson('/api/v1/system/security')
            ->assertStatus(403);

        // Exit View As logs impersonation_ended
        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertTrue(AuditLog::where('action', 'impersonation_ended')->exists());
    }

    public function test_impersonation_token_cannot_be_refreshed(): void
    {
        $superAdmin = User::factory()->create(['email' => 'root-refresh@arbiter.com']);
        $superAdmin->assignRole('super-admin');

        $customer = User::factory()->create(['email' => 'target-refresh@arbiter.com']);
        $customer->assignRole('customer');

        $impRes = $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/system/impersonate/{$customer->id}", ['reason' => 'Checking refresh guard'])
            ->assertOk();

        $impToken = $impRes->json('data.token');
        $this->assertNotEmpty($impToken);

        $this->app['auth']->forgetGuards();

        $this->withHeaders(['Authorization' => 'Bearer ' . $impToken])
            ->postJson('/api/v1/auth/refresh-token')
            ->assertStatus(403)
            ->assertJsonPath('success', false);

        // Customer must have no escalated normal auth_token; only the original impersonation token remains
        $this->assertSame(0, $customer->tokens()->where('name', 'auth_token')->count());
        $this->assertSame(1, $customer->tokens()->where('name', 'like', 'impersonation:%')->count());
    }

    public function test_security_overview_and_account_unlock(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $locked = User::factory()->create([
            'email' => 'locked@arbiter.com',
            'failed_login_attempts' => 5,
            'locked_until' => now()->addMinutes(20),
        ]);
        $locked->assignRole('customer');

        Order::create([
            'user_id' => $locked->id,
            'order_number' => 'ORD-VOID-600',
            'status' => 'cancelled',
            'order_type' => 'dine-in',
            'subtotal' => 650,
            'delivery_fee' => 0,
            'total_amount' => 650,
            'payment_method' => 'cash',
            'payment_status' => 'pending',
        ]);

        $res = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/security')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'auth_heatmap_7d',
                    'top_failed_ips',
                    'top_targeted_emails',
                    'locked_accounts',
                    'fraud_alerts' => [
                        'cancelled_orders_30d',
                        'stamp_threshold_cancellations',
                        'staff_void_leaders',
                        'rapid_stamp_cards',
                    ],
                ],
            ]);

        $this->assertCount(1, $res->json('data.locked_accounts'));
        $this->assertSame(1, $res->json('data.fraud_alerts.cancelled_orders_30d'));
        $this->assertCount(1, $res->json('data.fraud_alerts.stamp_threshold_cancellations'));

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/system/security/users/{$locked->id}/unlock")
            ->assertOk();

        $locked->refresh();
        $this->assertNull($locked->locked_until);
        $this->assertSame(0, $locked->failed_login_attempts);
        $this->assertTrue(AuditLog::where('action', 'account_unlocked')->exists());
    }

    public function test_ra10173_privacy_export_and_anonymization(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $customer = User::factory()->create(['name' => 'Maria Clara', 'email' => 'maria@example.com']);
        $customer->assignRole('customer');
        CustomerProfile::create([
            'user_id' => $customer->id,
            'phone' => '09171234567',
            'address' => '123 Main St',
        ]);
        Address::create([
            'user_id' => $customer->id,
            'type' => 'home',
            'street' => '123 Main St',
            'city' => 'Bongabong',
            'province' => 'Oriental Mindoro',
            'postal_code' => '5211',
            'is_default' => true,
        ]);
        $order = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-DPA-001',
            'status' => 'completed',
            'order_type' => 'take-out',
            'subtotal' => 250,
            'delivery_fee' => 0,
            'total_amount' => 250,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);

        // Export never exposes password hash
        $exportRes = $this->actingAs($superAdmin, 'sanctum')
            ->getJson("/api/v1/system/privacy/users/{$customer->id}/export")
            ->assertOk()
            ->assertJsonPath('data.account.email', 'maria@example.com')
            ->assertJsonPath('data.profile.phone', '09171234567')
            ->assertJsonCount(1, 'data.orders');
        $this->assertArrayNotHasKey('password', $exportRes->json('data.account'));
        $this->assertTrue(AuditLog::where('action', 'dpa_data_exported')->exists());

        // Anonymize requires ANONYMIZE confirmation
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/system/privacy/users/{$customer->id}/anonymize", [
                'confirmation' => 'WRONG',
                'reason' => 'Customer request',
            ])
            ->assertStatus(422);

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson("/api/v1/system/privacy/users/{$customer->id}/anonymize", [
                'confirmation' => 'ANONYMIZE',
                'reason' => 'Customer RA 10173 erasure request',
            ])
            ->assertOk();

        $fresh = User::withTrashed()->find($customer->id);
        $this->assertTrue($fresh->trashed());
        $this->assertStringEndsWith('@anonymized.local', $fresh->email);
        $this->assertNull($fresh->customerProfile->phone);
        $this->assertSame(0, Address::where('user_id', $customer->id)->count());
        // Financial order preserved!
        $this->assertNotNull(Order::find($order->id));
        $this->assertTrue(AuditLog::where('action', 'dpa_account_anonymized')->exists());
    }

    public function test_database_backup_create_list_download_and_delete(): void
    {
        Storage::fake('local');

        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $createRes = $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/system/backups')
            ->assertStatus(201)
            ->assertJsonStructure(['data' => ['filename', 'size_bytes', 'table_count', 'row_count']]);

        $filename = $createRes->json('data.filename');
        $this->assertStringEndsWith('.json.gz', $filename);

        // Verify streamed backup is valid gzipped JSON with expected tables and metadata
        $rawGz = Storage::disk('local')->get('backups/' . $filename);
        $this->assertNotEmpty($rawGz);
        $decodedJson = gzdecode($rawGz);
        $this->assertNotFalse($decodedJson);
        $snapshot = json_decode($decodedJson, true);
        $this->assertIsArray($snapshot);
        $this->assertNotEmpty($snapshot['tables']['users'] ?? []);
        $this->assertSame($createRes->json('data.table_count'), $snapshot['meta']['table_count'] ?? null);
        $this->assertSame($createRes->json('data.row_count'), $snapshot['meta']['row_count'] ?? null);

        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/backups')
            ->assertOk()
            ->assertJsonPath('data.0.filename', $filename);

        // Path traversal blocked
        $this->actingAs($superAdmin, 'sanctum')
            ->get('/api/v1/system/backups/..%2Fsecret.json.gz/download')
            ->assertStatus(404);

        // Download succeeds
        $dlRes = $this->actingAs($superAdmin, 'sanctum')
            ->get("/api/v1/system/backups/{$filename}/download")
            ->assertOk();
        $this->assertStringContainsString('gzip', (string) $dlRes->headers->get('Content-Type'));

        // Delete succeeds
        $this->actingAs($superAdmin, 'sanctum')
            ->deleteJson("/api/v1/system/backups/{$filename}")
            ->assertOk();

        $this->assertFalse(Storage::disk('local')->exists('backups/' . $filename));
        $this->assertTrue(AuditLog::where('action', 'database_backup_created')->exists());
        $this->assertTrue(AuditLog::where('action', 'database_backup_deleted')->exists());
    }
}
