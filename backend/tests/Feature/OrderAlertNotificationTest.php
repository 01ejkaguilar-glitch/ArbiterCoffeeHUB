<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use App\Services\OrderAlertService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class OrderAlertNotificationTest extends TestCase
{
    use RefreshDatabase;

    private function seedActors(): array
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $customerRole = Role::firstOrCreate(['name' => 'customer', 'guard_name' => 'web']);
        $baristaRole = Role::firstOrCreate(['name' => 'barista', 'guard_name' => 'web']);
        $kitchenRole = Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => 'web']);
        $adminRole = Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);

        $usePos = Permission::firstOrCreate(['name' => 'use pos', 'guard_name' => 'web']);
        $baristaRole->givePermissionTo($usePos);
        $adminRole->givePermissionTo($usePos);

        $customer = User::factory()->create();
        $customer->assignRole($customerRole);

        $barista = User::factory()->create();
        $barista->assignRole($baristaRole);

        $kitchen = User::factory()->create();
        $kitchen->assignRole($kitchenRole);

        $admin = User::factory()->create();
        $admin->assignRole($adminRole);

        $coffeeCat = Category::factory()->create(['name' => 'Worldwide Specialty Coffee', 'is_active' => true]);
        $foodCat = Category::factory()->create(['name' => 'Japanese Rice Bowls', 'is_active' => true]);
        $comboCat = Category::factory()->create(['name' => 'Japanese Combo Set', 'is_active' => true]);

        $latte = Product::factory()->create([
            'category_id' => $coffeeCat->id,
            'name' => 'House Latte',
            'price' => 150,
            'is_available' => true,
            'stock_quantity' => 50,
        ]);
        $donburi = Product::factory()->create([
            'category_id' => $foodCat->id,
            'name' => 'Chicken Katsudon',
            'price' => 240,
            'is_available' => true,
            'stock_quantity' => 50,
        ]);
        $combo = Product::factory()->create([
            'category_id' => $comboCat->id,
            'name' => 'Ramen Combo Set',
            'price' => 380,
            'is_available' => true,
            'stock_quantity' => 50,
        ]);

        return compact('customer', 'barista', 'kitchen', 'admin', 'latte', 'donburi', 'combo');
    }

    public function test_online_beverage_order_alerts_barista_and_admin_only(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'barista' => $barista, 'kitchen' => $kitchen, 'admin' => $admin, 'latte' => $latte] = $this->seedActors();

        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $latte->id, 'quantity' => 2]],
        ])->assertStatus(201);

        $baristaNotif = $barista->fresh()->notifications()->first();
        $adminNotif = $admin->fresh()->notifications()->first();

        $this->assertNotNull($baristaNotif);
        $this->assertSame('/staff/barista', $baristaNotif->data['action']['url']);
        $this->assertSame('new_order', $baristaNotif->data['type']);
        $this->assertSame('online', $baristaNotif->data['data']['source']);

        $this->assertNotNull($adminNotif);
        $this->assertSame('/manage/orders', $adminNotif->data['action']['url']);
        $this->assertSame('new_order', $adminNotif->data['type']);

        $this->assertSame(0, $kitchen->fresh()->notifications()->count());
        $this->assertSame(0, $customer->fresh()->notifications()->count());
    }

    public function test_online_food_order_alerts_kitchen_and_admin_only(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'barista' => $barista, 'kitchen' => $kitchen, 'admin' => $admin, 'donburi' => $donburi] = $this->seedActors();

        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'gcash',
            'items' => [['product_id' => $donburi->id, 'quantity' => 1]],
        ])->assertStatus(201);

        $kitchenNotif = $kitchen->fresh()->notifications()->first();
        $adminNotif = $admin->fresh()->notifications()->first();

        $this->assertNotNull($kitchenNotif);
        $this->assertSame('/staff/kitchen', $kitchenNotif->data['action']['url']);
        $this->assertSame('new_order', $kitchenNotif->data['type']);

        $this->assertNotNull($adminNotif);
        $this->assertSame('/manage/orders', $adminNotif->data['action']['url']);

        $this->assertSame(0, $barista->fresh()->notifications()->count());
    }

    public function test_online_combo_order_alerts_barista_kitchen_and_admin(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'barista' => $barista, 'kitchen' => $kitchen, 'admin' => $admin, 'combo' => $combo] = $this->seedActors();

        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $combo->id, 'quantity' => 1]],
        ])->assertStatus(201);

        $this->assertSame(1, $barista->fresh()->notifications()->count());
        $this->assertSame(1, $kitchen->fresh()->notifications()->count());
        $this->assertSame(1, $admin->fresh()->notifications()->count());
    }

    public function test_pos_order_skips_cashier_and_respects_admin_pos_preference(): void
    {
        Event::fake();
        Queue::fake();

        ['barista' => $cashier, 'kitchen' => $kitchen, 'admin' => $admin, 'donburi' => $donburi] = $this->seedActors();

        // First POS order: admin has pos_orders = false by default
        Sanctum::actingAs($cashier);
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 300,
            'items' => [['product_id' => $donburi->id, 'quantity' => 1]],
        ])->assertStatus(201);

        $this->assertSame(0, $cashier->fresh()->notifications()->count());
        $this->assertSame(1, $kitchen->fresh()->notifications()->count());
        $this->assertSame('pos', $kitchen->fresh()->notifications()->first()->data['data']['source']);
        $this->assertSame(0, $admin->fresh()->notifications()->count());

        // Admin opts into POS alerts
        Sanctum::actingAs($admin);
        $this->putJson('/api/v1/notifications/preferences', [
            'pos_orders' => true,
        ])->assertOk()->assertJsonPath('data.pos_orders', true);

        Sanctum::actingAs($cashier);
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'amount_tendered' => 300,
            'items' => [['product_id' => $donburi->id, 'quantity' => 1]],
        ])->assertStatus(201);

        $this->assertSame(0, $cashier->fresh()->notifications()->count());
        $this->assertSame(2, $kitchen->fresh()->notifications()->count());
        $this->assertSame(1, $admin->fresh()->notifications()->count());
    }

    public function test_preferences_preserve_taste_profile_and_mute_disables_alerts(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'admin' => $admin, 'latte' => $latte] = $this->seedActors();

        $admin->customerProfile()->create([
            'taste_preferences' => [
                'roast_level' => 'light',
                'flavor_notes' => ['berry', 'floral'],
            ],
        ]);

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/notifications/preferences')
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.online_orders', true)
            ->assertJsonPath('data.pos_orders', false)
            ->assertJsonPath('data.is_staff_or_admin', true);

        $this->putJson('/api/v1/notifications/preferences', [
            'enabled' => false,
            'station_filter' => 'all',
        ])->assertOk()
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.station_filter', 'all');

        $savedTaste = $admin->fresh('customerProfile')->customerProfile->taste_preferences;
        $this->assertSame('light', $savedTaste['roast_level']);
        $this->assertSame(['berry', 'floral'], $savedTaste['flavor_notes']);
        $this->assertFalse($savedTaste[OrderAlertService::PREFERENCE_KEY]['enabled']);

        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $latte->id, 'quantity' => 1]],
        ])->assertStatus(201);

        $this->assertSame(0, $admin->fresh()->notifications()->count());
    }
}
