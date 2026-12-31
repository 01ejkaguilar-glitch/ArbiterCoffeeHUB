<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\AuditLog;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Tests\TestCase;
use Tests\TestHelpers;

class SystemAdminPhase2Test extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_phase2_endpoints_require_super_admin(): void
    {
        $this->getJson('/api/v1/system/rbac')->assertStatus(401);
        $this->getJson('/api/v1/system/integrations')->assertStatus(401);
        $this->getJson('/api/v1/system/logs')->assertStatus(401);
        $this->getJson('/api/v1/system/failed-jobs')->assertStatus(401);
        $this->getJson('/api/v1/system/storage')->assertStatus(401);

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/rbac')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/integrations')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/logs')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/failed-jobs')->assertStatus(403);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/system/storage')->assertStatus(403);

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/rbac')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/integrations')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/logs')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/failed-jobs')->assertStatus(403);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/system/storage')->assertStatus(403);
    }

    public function test_rbac_matrix_update_and_create_permission(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $res = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/rbac')
            ->assertOk()
            ->assertJsonStructure(['data' => ['roles', 'permissions']]);

        $roles = collect($res->json('data.roles'));
        $superRole = $roles->firstWhere('name', 'super-admin');
        $baristaRole = $roles->firstWhere('name', 'barista');
        $this->assertNotNull($superRole);
        $this->assertNotNull($baristaRole);

        // Cannot modify super-admin permissions
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$superRole['id']}/permissions", ['permissions' => []])
            ->assertStatus(422);

        // Create custom permission — auto-granted to super-admin
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/system/rbac/permissions', ['name' => 'export audit logs'])
            ->assertStatus(201)
            ->assertJsonPath('data.name', 'export audit logs');

        $this->assertTrue(Role::findByName('super-admin')->hasPermissionTo('export audit logs'));
        $this->assertTrue(AuditLog::where('action', 'rbac_permission_created')->exists());

        // Update barista permissions
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$baristaRole['id']}/permissions", [
                'permissions' => ['manage-products', 'manage-orders'],
            ])
            ->assertOk()
            ->assertJsonPath('data.permissions', ['manage-orders', 'manage-products']);

        $this->assertTrue(AuditLog::where('action', 'rbac_role_permissions_updated')->exists());
    }

    public function test_integrations_never_leak_secrets_and_send_test_email(): void
    {
        config([
            'services.google.client_id' => 'public-client-id',
            'services.google.client_secret' => 'SUPER_SECRET_GOOGLE_VALUE',
            'services.vapid.private_key' => 'SUPER_SECRET_VAPID_PRIVATE',
            'mail.mailers.smtp.password' => 'SUPER_SECRET_SMTP_PASS',
        ]);

        $superAdmin = User::factory()->create(['email' => 'sysop@arbiter.com']);
        $superAdmin->assignRole('super-admin');

        $res = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/integrations')
            ->assertOk()
            ->assertJsonStructure([
                'data' => ['google_oauth', 'web_push', 'mail', 'payments', 'realtime'],
            ]);

        $raw = $res->getContent();
        $this->assertStringNotContainsString('SUPER_SECRET_GOOGLE_VALUE', $raw);
        $this->assertStringNotContainsString('SUPER_SECRET_VAPID_PRIVATE', $raw);
        $this->assertStringNotContainsString('SUPER_SECRET_SMTP_PASS', $raw);

        Mail::fake();
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/system/integrations/test-email', ['to' => 'diag@arbiter.com'])
            ->assertOk()
            ->assertJsonPath('data.to', 'diag@arbiter.com');

        $this->assertTrue(AuditLog::where('action', 'integration_test_email')->exists());
    }

    public function test_log_viewer_parses_filters_and_blocks_traversal(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $logPath = storage_path('logs/sysadmin-phase2-test.log');
        $dir = dirname($logPath);
        if (!is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        file_put_contents(
            $logPath,
            "[2026-12-27 10:00:00] testing.INFO: Boot check completed\n"
            . "[2026-12-27 10:01:00] testing.ERROR: Payment timeout detected\n"
            . "Stack trace line 1\n"
        );

        try {
            // Path traversal blocked
            $this->actingAs($superAdmin, 'sanctum')
                ->getJson('/api/v1/system/logs?file=../.env')
                ->assertStatus(404);

            // Parse & filter by error_plus + search
            $res = $this->actingAs($superAdmin, 'sanctum')
                ->getJson('/api/v1/system/logs?file=sysadmin-phase2-test.log&level=error_plus&search=timeout')
                ->assertOk()
                ->assertJsonPath('data.selected_file', 'sysadmin-phase2-test.log');

            $entries = $res->json('data.entries');
            $this->assertCount(1, $entries);
            $this->assertSame('error', $entries[0]['level']);
            $this->assertStringContainsString('Stack trace line 1', $entries[0]['context']);
        } finally {
            @unlink($logPath);
        }
    }

    public function test_failed_jobs_list_delete_and_retry_all(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $uuid1 = (string) Str::uuid();
        $uuid2 = (string) Str::uuid();
        $payload = json_encode(['displayName' => 'App\\Jobs\\SendSampleEmail', 'job' => 'Illuminate\\Queue\\CallQueuedHandler@call']);

        DB::table('failed_jobs')->insert([
            [
                'uuid' => $uuid1,
                'connection' => 'database',
                'queue' => 'default',
                'payload' => $payload,
                'exception' => "RuntimeException: Boom 1\n#0 line 1",
                'failed_at' => now(),
            ],
            [
                'uuid' => $uuid2,
                'connection' => 'database',
                'queue' => 'default',
                'payload' => $payload,
                'exception' => "RuntimeException: Boom 2\n#0 line 2",
                'failed_at' => now(),
            ],
        ]);

        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/failed-jobs')
            ->assertOk()
            ->assertJsonPath('data.total', 2)
            ->assertJsonPath('data.data.0.job_name', 'App\\Jobs\\SendSampleEmail');

        $this->actingAs($superAdmin, 'sanctum')
            ->deleteJson("/api/v1/system/failed-jobs/{$uuid1}")
            ->assertOk();
        $this->assertFalse(DB::table('failed_jobs')->where('uuid', $uuid1)->exists());
        $this->assertTrue(AuditLog::where('action', 'failed_job_deleted')->exists());

        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/system/failed-jobs/retry-all')
            ->assertOk()
            ->assertJsonPath('data.retried_count', 1);
        $this->assertTrue(AuditLog::where('action', 'failed_jobs_retried_all')->exists());
    }

    public function test_storage_hygiene_detects_and_cleans_only_orphans(): void
    {
        Storage::fake('public');

        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $category = Category::create(['name' => 'Latte', 'slug' => 'latte', 'is_active' => true]);
        Product::create([
            'category_id' => $category->id,
            'name' => 'Spanish Latte',
            'slug' => 'spanish-latte',
            'price' => 160.00,
            'is_available' => true,
            'image_url' => '/storage/products/keep.jpg',
        ]);

        Storage::disk('public')->put('products/keep.jpg', 'referenced-content');
        Storage::disk('public')->put('products/orphan.jpg', 'orphan-content-123');

        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/storage')
            ->assertOk()
            ->assertJsonPath('data.total_files', 2)
            ->assertJsonPath('data.orphan_count', 1)
            ->assertJsonPath('data.orphans.0.path', 'products/orphan.jpg');

        // Attempting to pass the referenced file path must NOT delete it
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/system/storage/cleanup-orphans', [
                'paths' => ['products/keep.jpg', 'products/orphan.jpg'],
            ])
            ->assertOk()
            ->assertJsonPath('data.deleted_count', 1);

        $this->assertTrue(Storage::disk('public')->exists('products/keep.jpg'));
        $this->assertFalse(Storage::disk('public')->exists('products/orphan.jpg'));
        $this->assertTrue(AuditLog::where('action', 'storage_orphans_cleaned')->exists());
    }

    public function test_storage_hygiene_preserves_multi_photo_announcement_galleries(): void
    {
        Storage::fake('public');

        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        Announcement::create([
            'title' => 'Multi-Photo Update',
            'content' => 'Gallery post',
            'category' => 'update',
            'featured_image' => '/storage/announcements/cover.jpg',
            'images' => [
                '/storage/announcements/cover.jpg',
                '/storage/announcements/gallery-1.jpg',
                '/storage/announcements/gallery-2.jpg',
            ],
            'layout' => 'frame',
            'is_published' => true,
            'published_at' => now(),
            'created_by' => $superAdmin->id,
        ]);

        Storage::disk('public')->put('announcements/cover.jpg', 'cover');
        Storage::disk('public')->put('announcements/gallery-1.jpg', 'g1');
        Storage::disk('public')->put('announcements/gallery-2.jpg', 'g2');
        Storage::disk('public')->put('announcements/unused.jpg', 'unused');

        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/storage')
            ->assertOk()
            ->assertJsonPath('data.total_files', 4)
            ->assertJsonPath('data.orphan_count', 1)
            ->assertJsonPath('data.orphans.0.path', 'announcements/unused.jpg');
    }

    public function test_integrations_reports_pusher_configuration_accurately(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        config([
            'broadcasting.default' => 'pusher',
            'broadcasting.connections.pusher.app_id' => '123456',
            'broadcasting.connections.pusher.key' => 'public-key',
            'broadcasting.connections.pusher.secret' => 'SUPER_SECRET_PUSHER_VAL',
            'broadcasting.connections.pusher.options.cluster' => 'ap1',
        ]);

        $res = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/integrations')
            ->assertOk()
            ->assertJsonPath('data.realtime.driver', 'pusher')
            ->assertJsonPath('data.realtime.configured', true)
            ->assertJsonPath('data.realtime.cluster', 'ap1');

        $this->assertStringNotContainsString('SUPER_SECRET_PUSHER_VAL', $res->getContent());

        config(['broadcasting.connections.pusher.secret' => '']);

        $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/integrations')
            ->assertOk()
            ->assertJsonPath('data.realtime.configured', false);
    }
}
