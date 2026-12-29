<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Category;
use App\Models\InventoryItem;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class AuditAndRbacEnforcementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $permissions = [
            // Staff Operations
            'use pos',
            'use barista queue',
            'use kitchen kds',
            // Workforce Manager
            'view employees',
            'manage employees',
            'manage inventory',
            // Admin Console
            'view analytics',
            'view orders',
            'manage orders',
            'view customers',
            'manage customers',
            'manage inbox',
            'view products',
            'manage products',
            'manage announcements',
            'manage settings',
        ];
        foreach ($permissions as $perm) {
            \Spatie\Permission\Models\Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']);
        }

        $roles = [
            'super-admin' => $permissions,
            'admin' => $permissions,
            'workforce-manager' => ['view employees', 'manage employees', 'manage inventory', 'view analytics'],
            'barista' => ['use pos', 'use barista queue', 'view products'],
            'kitchen-staff' => ['use kitchen kds', 'view products'],
            'customer' => ['view products'],
        ];
        foreach ($roles as $roleName => $rolePerms) {
            $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
            $role->syncPermissions($rolePerms);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function test_rbac_permission_toggle_enforces_real_403_and_logs_denial(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $category = Category::create(['name' => 'Coffee', 'slug' => 'coffee', 'is_active' => true]);

        // Admin initially HAS 'manage products' so creating a product succeeds
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/products', [
                'category_id' => $category->id,
                'name' => 'Flat White',
                'description' => 'Velvety espresso drink',
                'price' => 150,
                'is_available' => true,
            ])
            ->assertStatus(201);

        $this->assertTrue(AuditLog::where('action', 'product_created')->exists());

        // Super Admin revokes 'manage products' from 'admin' via live RBAC endpoint
        $adminRole = Role::findByName('admin', 'web');
        $remaining = $adminRole->permissions->pluck('name')->reject(fn ($n) => $n === 'manage products')->values()->all();

        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$adminRole->id}/permissions", [
                'permissions' => $remaining,
            ])
            ->assertOk();

        // Now admin is immediately blocked with 403 and denial is logged!
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin->fresh(), 'sanctum')
            ->postJson('/api/v1/products', [
                'category_id' => $category->id,
                'name' => 'Blocked Drink',
                'description' => 'Should fail',
                'price' => 160,
                'is_available' => true,
            ])
            ->assertStatus(403);

        $this->assertTrue(AuditLog::where('action', 'permission_denied')->exists());

        // Super Admin is ALWAYS allowed even for protected endpoints
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->postJson('/api/v1/products', [
                'category_id' => $category->id,
                'name' => 'Super Espresso',
                'description' => 'Always permitted',
                'price' => 120,
                'is_available' => true,
            ])
            ->assertStatus(201);
    }

    public function test_operational_controllers_persist_audit_logs(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $category = Category::create(['name' => 'Signature', 'slug' => 'signature', 'is_active' => true]);
        $product = Product::create([
            'category_id' => $category->id,
            'name' => 'Cold Brew',
            'slug' => 'cold-brew',
            'price' => 140,
            'stock_quantity' => 50,
            'is_available' => true,
        ]);

        // Product price change
        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/products/{$product->id}", ['price' => 155])
            ->assertOk();
        $this->assertTrue(AuditLog::where('action', 'product_price_changed')->exists());

        // Inventory create + adjust + delete
        $invRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/workforce/inventory', [
                'name' => 'Oat Milk',
                'type' => 'bar',
                'quantity' => 10,
                'unit' => 'liter',
                'reorder_level' => 3,
            ])
            ->assertStatus(201);
        $invId = $invRes->json('data.id');
        $this->assertTrue(AuditLog::where('action', 'inventory_item_created')->exists());

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/workforce/inventory/{$invId}/adjust", [
                'type' => 'wastage',
                'quantity' => 2,
                'notes' => 'Spoiled carton',
            ])
            ->assertOk();
        $this->assertTrue(AuditLog::where('action', 'inventory_stock_adjusted')->exists());

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/workforce/inventory/{$invId}")
            ->assertOk();
        $this->assertTrue(AuditLog::where('action', 'inventory_item_deleted')->exists());

        // POS order create + void
        $this->app['auth']->forgetGuards();
        $posRes = $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'take-out',
                'payment_method' => 'cash',
                'amount_tendered' => 200,
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
            ])
            ->assertStatus(201);
        $orderId = $posRes->json('data.order.id');
        $this->assertTrue(AuditLog::where('action', 'pos_order_created')->exists());

        $this->actingAs($barista, 'sanctum')
            ->postJson("/api/v1/barista/pos/orders/{$orderId}/void", ['reason' => 'Customer changed mind'])
            ->assertOk();
        $this->assertTrue(AuditLog::where('action', 'pos_order_voided')->exists());
    }

    public function test_barista_permission_toggle_blocks_pos_writes(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $baristaRole = Role::findByName('barista', 'web');
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$baristaRole->id}/permissions", [
                'permissions' => ['view products', 'view orders'],
            ])
            ->assertOk();

        $this->app['auth']->forgetGuards();
        $this->actingAs($barista->fresh(), 'sanctum')
            ->postJson('/api/v1/barista/pos/orders/hold', ['items' => []])
            ->assertStatus(403);
    }

    public function test_use_pos_permission_controls_pos_endpoints_independently_and_returns_friendly_rbac_labels(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        // RBAC API returns friendly sidebar-aligned metadata for 'use pos'
        $rbacRes = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/rbac')
            ->assertOk();

        $usePosMeta = collect($rbacRes->json('data.permissions'))->firstWhere('name', 'use pos');
        $this->assertNotNull($usePosMeta);
        $this->assertSame('POS — Register & Loyalty Scanner', $usePosMeta['label']);
        $this->assertSame('Staff Operations', $usePosMeta['group']);

        // Barista initially has 'use pos'
        $this->app['auth']->forgetGuards();
        $this->actingAs($barista, 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertOk();
        $this->actingAs($barista, 'sanctum')
            ->getJson('/api/v1/barista/pos/summary')
            ->assertOk();

        // Super Admin revokes 'use pos' from barista while keeping barista queue permission
        $baristaRole = Role::findByName('barista', 'web');
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$baristaRole->id}/permissions", [
                'permissions' => ['use barista queue', 'view products'],
            ])
            ->assertOk();

        // POS endpoints are now blocked with 403 and denial is logged, while queue still works
        $this->app['auth']->forgetGuards();
        $this->actingAs($barista->fresh(), 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403);
        $this->actingAs($barista->fresh(), 'sanctum')
            ->getJson('/api/v1/barista/pos/summary')
            ->assertStatus(403);
        $this->actingAs($barista->fresh(), 'sanctum')
            ->getJson('/api/v1/barista/orders/queue')
            ->assertOk();

        $this->assertTrue(
            AuditLog::where('action', 'permission_denied')->get()
                ->contains(fn (AuditLog $log) => ($log->metadata['permission'] ?? null) === 'use pos')
        );
    }

    public function test_workforce_manager_can_use_pos_and_barista_queue_when_granted_and_loses_access_when_revoked(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $manager = User::factory()->create();
        $manager->assignRole('workforce-manager');

        $category = Category::create(['name' => 'Coffee', 'slug' => 'coffee', 'is_active' => true]);
        $product = Product::create([
            'category_id' => $category->id,
            'name' => 'Americano',
            'slug' => 'americano',
            'price' => 110,
            'stock_quantity' => 50,
            'is_available' => true,
        ]);

        // Denied by default
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403);
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/barista/orders/queue')
            ->assertStatus(403);

        // Grant 'use pos' + 'use barista queue' via RBAC matrix
        $wfRole = Role::findByName('workforce-manager', 'web');
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$wfRole->id}/permissions", [
                'permissions' => ['view employees', 'manage employees', 'manage inventory', 'view analytics', 'use pos', 'use barista queue'],
            ])
            ->assertOk();

        // Now Workforce Manager can access POS (GET + POST order) and Barista Queue
        $this->app['auth']->forgetGuards();
        $freshManager = $manager->fresh();
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertOk();
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/barista/pos/summary')
            ->assertOk();
        $this->actingAs($freshManager, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'take-out',
                'payment_method' => 'cash',
                'amount_tendered' => 150,
                'items' => [['product_id' => $product->id, 'quantity' => 1]],
            ])
            ->assertStatus(201);
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/barista/orders/queue')
            ->assertOk();

        // Revoke 'use pos' while keeping 'use barista queue'
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$wfRole->id}/permissions", [
                'permissions' => ['view employees', 'manage employees', 'manage inventory', 'view analytics', 'use barista queue'],
            ])
            ->assertOk();

        $this->app['auth']->forgetGuards();
        $revokedManager = $manager->fresh();
        $this->actingAs($revokedManager, 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403);
        $this->actingAs($revokedManager, 'sanctum')
            ->getJson('/api/v1/barista/orders/queue')
            ->assertOk();
    }

    public function test_cross_role_granular_sidebar_permissions_and_isolation(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $manager = User::factory()->create();
        $manager->assignRole('workforce-manager');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        // Default denials across roles
        $this->actingAs($barista, 'sanctum')
            ->getJson('/api/v1/kitchen/orders/queue')
            ->assertStatus(403);
        $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/workforce/inventory', ['name' => 'Syrup', 'type' => 'bar', 'quantity' => 5, 'unit' => 'bottle', 'reorder_level' => 2])
            ->assertStatus(403);
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/admin/announcements')
            ->assertStatus(403);
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/contacts')
            ->assertStatus(403);

        // Grant 'use kitchen kds' and 'manage inventory' to barista
        $baristaRole = Role::findByName('barista', 'web');
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$baristaRole->id}/permissions", [
                'permissions' => ['use pos', 'use barista queue', 'use kitchen kds', 'manage inventory', 'view products'],
            ])
            ->assertOk();

        $this->app['auth']->forgetGuards();
        $this->actingAs($barista->fresh(), 'sanctum')
            ->getJson('/api/v1/kitchen/orders/queue')
            ->assertOk();
        $this->actingAs($barista->fresh(), 'sanctum')
            ->postJson('/api/v1/workforce/inventory', [
                'name' => 'Vanilla Syrup',
                'type' => 'bar',
                'quantity' => 8,
                'unit' => 'bottle',
                'reorder_level' => 2,
            ])
            ->assertStatus(201);

        // Grant 'manage announcements' and 'manage inbox' to workforce-manager
        $wfRole = Role::findByName('workforce-manager', 'web');
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$wfRole->id}/permissions", [
                'permissions' => ['view employees', 'manage employees', 'manage announcements', 'manage inbox'],
            ])
            ->assertOk();

        // Notice 'manage inventory' was removed from workforce-manager, while employees & announcements & inbox work
        $this->app['auth']->forgetGuards();
        $freshManager = $manager->fresh();
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/admin/announcements')
            ->assertOk();
        $this->actingAs($freshManager, 'sanctum')
            ->postJson('/api/v1/announcements', [
                'title' => 'Weekend Promo',
                'content' => 'Free upgrade this Saturday.',
                'category' => 'promo',
                'is_published' => true,
            ])
            ->assertStatus(201);
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/contacts')
            ->assertOk();
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/inquiries')
            ->assertOk();
        $this->actingAs($freshManager, 'sanctum')
            ->getJson('/api/v1/workforce/employees')
            ->assertOk();
        $this->actingAs($freshManager, 'sanctum')
            ->postJson('/api/v1/workforce/inventory', [
                'name' => 'Blocked Syrup',
                'type' => 'bar',
                'quantity' => 4,
                'unit' => 'bottle',
                'reorder_level' => 1,
            ])
            ->assertStatus(403);

        // Revoking 'manage settings' from admin keeps announcements and inbox accessible
        $adminRole = Role::findByName('admin', 'web');
        $withoutSettings = $adminRole->permissions->pluck('name')->reject(fn ($n) => $n === 'manage settings')->values()->all();
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$adminRole->id}/permissions", [
                'permissions' => $withoutSettings,
            ])
            ->assertOk();

        $this->app['auth']->forgetGuards();
        $freshAdmin = $admin->fresh();
        $this->actingAs($freshAdmin, 'sanctum')
            ->getJson('/api/v1/admin/system/config')
            ->assertStatus(403);
        $this->actingAs($freshAdmin, 'sanctum')
            ->getJson('/api/v1/admin/announcements')
            ->assertOk();
        $this->actingAs($freshAdmin, 'sanctum')
            ->getJson('/api/v1/contacts')
            ->assertOk();

        // Customer stays strictly blocked from internal endpoints even if granted a permission
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $customerRole = Role::findByName('customer', 'web');
        $customerRole->givePermissionTo('use pos');
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $this->app['auth']->forgetGuards();
        $this->actingAs($customer->fresh(), 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403);
        $this->actingAs($customer->fresh(), 'sanctum')
            ->getJson('/api/v1/admin/announcements')
            ->assertStatus(403);
    }

    public function test_granular_migration_catalog_contains_all_16_sidebar_permissions(): void
    {
        $superAdmin = User::factory()->create();
        $superAdmin->assignRole('super-admin');

        $res = $this->actingAs($superAdmin, 'sanctum')
            ->getJson('/api/v1/system/rbac')
            ->assertOk();

        $names = collect($res->json('data.permissions'))->pluck('name')->all();
        $expected = [
            'use pos', 'use barista queue', 'use kitchen kds',
            'view employees', 'manage employees', 'manage inventory',
            'view analytics', 'view orders', 'manage orders',
            'view customers', 'manage customers', 'manage inbox',
            'view products', 'manage products', 'manage announcements', 'manage settings',
        ];
        foreach ($expected as $perm) {
            $this->assertContains($perm, $names);
        }
    }
}
