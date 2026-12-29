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
            'use pos',
            'view products', 'manage products',
            'view orders', 'manage orders',
            'view customers', 'manage customers',
            'view employees', 'manage employees',
            'view analytics', 'manage settings',
        ];
        foreach ($permissions as $perm) {
            \Spatie\Permission\Models\Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']);
        }

        $roles = [
            'super-admin' => $permissions,
            'admin' => $permissions,
            'workforce-manager' => ['view employees', 'manage employees', 'view analytics'],
            'barista' => ['use pos', 'view products', 'view orders', 'manage orders'],
            'kitchen-staff' => ['view products', 'view orders', 'manage orders'],
            'customer' => ['view products', 'view orders'],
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

        // Super Admin revokes 'use pos' from barista while keeping order queue permissions
        $baristaRole = Role::findByName('barista', 'web');
        $this->app['auth']->forgetGuards();
        $this->actingAs($superAdmin, 'sanctum')
            ->putJson("/api/v1/system/rbac/roles/{$baristaRole->id}/permissions", [
                'permissions' => ['view products', 'view orders', 'manage orders'],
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
}
