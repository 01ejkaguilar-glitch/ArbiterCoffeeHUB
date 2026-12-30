<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class CatalogAndAnalyticsIntegrityTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_non_admin_with_manage_products_permission_can_create_and_update_product(): void
    {
        $role = Role::firstOrCreate(['name' => 'workforce-manager', 'guard_name' => 'web']);
        $perm = Permission::firstOrCreate(['name' => 'manage products', 'guard_name' => 'web']);
        $role->givePermissionTo($perm);

        $manager = User::factory()->create();
        $manager->assignRole($role);

        $category = Category::factory()->create(['is_active' => true]);

        Sanctum::actingAs($manager);

        $createRes = $this->postJson('/api/v1/products', [
            'name' => 'Iced Matcha Tonic',
            'description' => 'Sparkling tonic layered with ceremonial matcha.',
            'price' => 175,
            'category_id' => $category->id,
            'is_available' => true,
        ]);

        $createRes->assertStatus(201)->assertJsonPath('data.name', 'Iced Matcha Tonic');
        $productId = (int) $createRes->json('data.id');

        $updateRes = $this->putJson("/api/v1/products/{$productId}", [
            'name' => 'Iced Matcha Tonic Reserve',
            'price' => 190,
        ]);

        $updateRes->assertOk()->assertJsonPath('data.name', 'Iced Matcha Tonic Reserve');
    }

    public function test_category_delete_guard_and_cache_invalidation_and_inactive_filtering(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        Sanctum::actingAs($admin);

        $activeCat = Category::factory()->create(['name' => 'Signature Espresso', 'is_active' => true]);
        $inactiveCat = Category::factory()->create(['name' => 'Hidden Archive', 'is_active' => false]);
        $emptyCat = Category::factory()->create(['name' => 'Empty Temp', 'is_active' => true]);

        $visibleProduct = Product::factory()->create([
            'category_id' => $activeCat->id,
            'name' => 'House Latte',
            'is_available' => true,
        ]);
        $hiddenProduct = Product::factory()->create([
            'category_id' => $inactiveCat->id,
            'name' => 'Secret Drink',
            'is_available' => true,
        ]);

        // Public listing must exclude products from inactive categories
        $listBefore = $this->getJson('/api/v1/products?per_page=100')->assertOk();
        $namesBefore = collect($listBefore->json('data.data'))->pluck('name')->all();
        $this->assertContains($visibleProduct->name, $namesBefore);
        $this->assertNotContains($hiddenProduct->name, $namesBefore);

        // Renaming active category must immediately reflect in public products endpoint
        $this->putJson("/api/v1/categories/{$activeCat->id}", ['name' => 'Espresso Craft'])
            ->assertOk();

        $listAfter = $this->getJson('/api/v1/products?per_page=100')->assertOk();
        $found = collect($listAfter->json('data.data'))->firstWhere('id', $visibleProduct->id);
        $this->assertEquals('Espresso Craft', $found['category']['name']);

        // Cannot delete category while products reference it
        $this->deleteJson("/api/v1/categories/{$activeCat->id}")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        // Can delete empty category
        $this->deleteJson("/api/v1/categories/{$emptyCat->id}")->assertOk();
        $this->assertSoftDeleted('categories', ['id' => $emptyCat->id]);
    }

    public function test_pos_summary_and_transactions_use_manila_day_and_sum_quantities(): void
    {
        // 2026-12-30 18:00 UTC === 2026-12-31 02:00 Asia/Manila
        Carbon::setTestNow(Carbon::create(2026, 12, 30, 18, 0, 0, 'UTC'));

        $barista = User::factory()->create();
        $barista->assignRole('barista');
        Sanctum::actingAs($barista);

        $cat = Category::factory()->create(['is_active' => true]);
        $latte = Product::factory()->create(['category_id' => $cat->id, 'price' => 150, 'stock_quantity' => 50]);

        // Order placed at 01:00 Manila time (2026-12-30 17:00 UTC) -> MUST appear in today's Manila summary
        $earlyManilaOrder = Order::create([
            'barista_id' => $barista->id,
            'order_number' => 'POS-20261231-EARLY1',
            'status' => 'preparing',
            'order_type' => 'dine-in',
            'subtotal' => 450,
            'delivery_fee' => 0,
            'total_amount' => 450,
            'payment_method' => 'gcash',
            'payment_status' => 'paid',
        ]);
        $earlyManilaOrder->created_at = Carbon::create(2026, 12, 30, 17, 0, 0, 'UTC');
        $earlyManilaOrder->save();

        OrderItem::create([
            'order_id' => $earlyManilaOrder->id,
            'product_id' => $latte->id,
            'quantity' => 3,
            'unit_price' => 150,
        ]);

        // Order placed at 23:00 previous Manila day (2026-12-30 15:00 UTC) -> MUST NOT appear in today's Manila summary
        $prevManilaOrder = Order::create([
            'barista_id' => $barista->id,
            'order_number' => 'POS-20261230-PREV01',
            'status' => 'completed',
            'order_type' => 'dine-in',
            'subtotal' => 150,
            'delivery_fee' => 0,
            'total_amount' => 150,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);
        $prevManilaOrder->created_at = Carbon::create(2026, 12, 30, 15, 0, 0, 'UTC');
        $prevManilaOrder->save();

        $summary = $this->getJson('/api/v1/barista/pos/summary')->assertOk();
        $summary->assertJsonPath('data.total_orders', 1)
            ->assertJsonPath('data.total_sales', 450);

        $txns = $this->getJson('/api/v1/barista/pos/transactions')->assertOk();
        $txns->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.order_number', 'POS-20261231-EARLY1')
            ->assertJsonPath('data.0.item_count', 3);
    }

    public function test_admin_analytics_excludes_cancelled_and_held_orders_and_counts_walk_in_guests(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 31, 4, 0, 0, 'UTC')); // 12:00 PM Asia/Manila

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $catCoffee = Category::factory()->create(['name' => 'Coffee', 'is_active' => true]);
        $catFood = Category::factory()->create(['name' => 'Japanese Snacks', 'is_active' => true]);

        $cheapHighQty = Product::factory()->create(['category_id' => $catCoffee->id, 'name' => 'Americano', 'price' => 100]);
        $pricyLowQty = Product::factory()->create(['category_id' => $catFood->id, 'name' => 'Tonkatsu Bowl', 'price' => 400]);

        // 1) Paid walk-in POS order (20% Senior discount applied -> gross 400, net 320)
        $walkIn = Order::create([
            'user_id' => null,
            'barista_id' => $admin->id,
            'order_number' => 'POS-20261231-WALK01',
            'status' => 'completed',
            'order_type' => 'dine-in',
            'subtotal' => 400,
            'delivery_fee' => 0,
            'total_amount' => 320,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
            'notes' => 'Customer: Walk-in Juan | Discount: senior (20%)',
        ]);
        OrderItem::create(['order_id' => $walkIn->id, 'product_id' => $pricyLowQty->id, 'quantity' => 1, 'unit_price' => 400]);

        // 2) Paid registered customer order (qty 2 x 100 = 200)
        $registered = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-20261231-REG001',
            'status' => 'completed',
            'order_type' => 'take-out',
            'subtotal' => 200,
            'delivery_fee' => 0,
            'total_amount' => 200,
            'payment_method' => 'gcash',
            'payment_status' => 'paid',
        ]);
        OrderItem::create(['order_id' => $registered->id, 'product_id' => $cheapHighQty->id, 'quantity' => 2, 'unit_price' => 100]);

        // 3) Cancelled order that still has payment_status = 'paid' -> MUST be excluded from revenue & totals
        $cancelledPaid = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-20261231-CANC01',
            'status' => 'cancelled',
            'order_type' => 'delivery',
            'subtotal' => 900,
            'delivery_fee' => 0,
            'total_amount' => 900,
            'payment_method' => 'gcash',
            'payment_status' => 'paid',
        ]);
        OrderItem::create(['order_id' => $cancelledPaid->id, 'product_id' => $pricyLowQty->id, 'quantity' => 2, 'unit_price' => 450]);

        // 4) Parked HOLD-% draft -> MUST be excluded from counts, pending_orders, and recentOrders
        Order::create([
            'user_id' => null,
            'order_number' => 'HOLD-20261231-HOLD01',
            'status' => 'pending',
            'order_type' => 'dine-in',
            'subtotal' => 500,
            'delivery_fee' => 0,
            'total_amount' => 500,
            'payment_method' => 'cash',
            'payment_status' => 'pending',
        ]);

        Sanctum::actingAs($admin);

        // Sales Analytics
        $sales = $this->getJson('/api/v1/admin/analytics/sales?days=7')->assertOk();
        $sales->assertJsonPath('data.totalRevenue', 520)
            ->assertJsonPath('data.totalOrders', 2)
            ->assertJsonPath('data.paidOrders', 2)
            ->assertJsonPath('data.averageOrderValue', 260);

        // Top Products must sort by revenue descending (Tonkatsu Bowl ₱400 before Americano ₱200)
        $this->assertEquals('Tonkatsu Bowl', $sales->json('data.topProducts.0.name'));
        $this->assertEquals('Americano', $sales->json('data.topProducts.1.name'));

        // Category share percentages sum cleanly to ~100% (never > 100% despite Senior discount)
        $pctSum = collect($sales->json('data.revenueByCategory'))->sum('percentage');
        $this->assertEqualsWithDelta(100.0, $pctSum, 0.05);

        // Dashboard Overview: 1 registered + 1 walk-in = 2 guests, 0 pending orders (HOLD ignored)
        $overview = $this->getJson('/api/v1/admin/analytics/dashboard')->assertOk();
        $overview->assertJsonPath('data.today.sales', 520)
            ->assertJsonPath('data.today.orders', 2)
            ->assertJsonPath('data.today.customers', 2)
            ->assertJsonPath('data.pending_orders', 0);

        // Dashboard Stats: excludes HOLD-% and cancelled orders
        $stats = $this->getJson('/api/v1/admin/dashboard/stats')->assertOk();
        $stats->assertJsonPath('data.stats.totalOrders', 2)
            ->assertJsonPath('data.stats.totalRevenue', 520);
        $recentNums = collect($stats->json('data.recentOrders'))->pluck('order_number')->all();
        $this->assertNotContains('HOLD-20261231-HOLD01', $recentNums);
    }

    public function test_legacy_completed_orders_with_pending_payment_status_count_as_sales_while_refunded_do_not(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 31, 4, 0, 0, 'UTC')); // 12:00 PM Asia/Manila

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $cat = Category::factory()->create(['name' => 'Coffee', 'is_active' => true]);
        $latte = Product::factory()->create(['category_id' => $cat->id, 'name' => 'Spanish Latte', 'price' => 180]);

        // Legacy completed order whose payment_status was left 'pending'
        $legacyCompleted = Order::create([
            'user_id' => $customer->id,
            'barista_id' => $admin->id,
            'order_number' => 'ORD-20261231-LEG001',
            'status' => 'completed',
            'order_type' => 'take-out',
            'subtotal' => 360,
            'delivery_fee' => 0,
            'total_amount' => 360,
            'payment_method' => 'cash',
            'payment_status' => 'pending',
        ]);
        OrderItem::create(['order_id' => $legacyCompleted->id, 'product_id' => $latte->id, 'quantity' => 2, 'unit_price' => 180]);

        // Completed order later refunded -> MUST NOT count as revenue
        $refunded = Order::create([
            'user_id' => $customer->id,
            'barista_id' => $admin->id,
            'order_number' => 'ORD-20261231-REF001',
            'status' => 'completed',
            'order_type' => 'take-out',
            'subtotal' => 180,
            'delivery_fee' => 0,
            'total_amount' => 180,
            'payment_method' => 'gcash',
            'payment_status' => 'refunded',
        ]);
        OrderItem::create(['order_id' => $refunded->id, 'product_id' => $latte->id, 'quantity' => 1, 'unit_price' => 180]);

        Sanctum::actingAs($admin);

        $sales = $this->getJson('/api/v1/admin/analytics/sales?days=7')->assertOk();
        $sales->assertJsonPath('data.totalRevenue', 360)
            ->assertJsonPath('data.paidOrders', 1)
            ->assertJsonPath('data.averageOrderValue', 360)
            ->assertJsonPath('data.daily_sales.0.total', 360)
            ->assertJsonPath('data.topProducts.0.name', 'Spanish Latte')
            ->assertJsonPath('data.revenueByCategory.0.name', 'Coffee');

        $this->getJson('/api/v1/admin/analytics/dashboard')
            ->assertOk()
            ->assertJsonPath('data.today.sales', 360);

        $this->getJson('/api/v1/admin/dashboard/stats')
            ->assertOk()
            ->assertJsonPath('data.stats.totalRevenue', 360);

        $this->getJson('/api/v1/barista/dashboard')
            ->assertOk()
            ->assertJsonPath('data.total_revenue_today', 360);
    }

    public function test_completing_pending_order_via_admin_or_barista_marks_payment_paid_and_updates_sales(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 31, 4, 0, 0, 'UTC')); // 12:00 PM Asia/Manila

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $barista = User::factory()->create();
        $barista->assignRole('barista');
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $cat = Category::factory()->create(['is_active' => true]);
        $item = Product::factory()->create(['category_id' => $cat->id, 'price' => 150]);

        $adminOrder = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-20261231-ADM001',
            'status' => 'pending',
            'order_type' => 'take-out',
            'subtotal' => 150,
            'delivery_fee' => 0,
            'total_amount' => 150,
            'payment_method' => 'cash',
            'payment_status' => 'pending',
        ]);
        OrderItem::create(['order_id' => $adminOrder->id, 'product_id' => $item->id, 'quantity' => 1, 'unit_price' => 150]);

        $baristaOrder = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-20261231-BAR001',
            'status' => 'preparing',
            'order_type' => 'dine-in',
            'subtotal' => 300,
            'delivery_fee' => 0,
            'total_amount' => 300,
            'payment_method' => 'cash',
            'payment_status' => 'pending',
        ]);
        OrderItem::create(['order_id' => $baristaOrder->id, 'product_id' => $item->id, 'quantity' => 2, 'unit_price' => 150]);

        Sanctum::actingAs($admin);
        $this->patchJson("/api/v1/admin/orders/{$adminOrder->id}/status", ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('data.payment_status', 'paid');

        Sanctum::actingAs($barista);
        $this->putJson("/api/v1/barista/orders/{$baristaOrder->id}/status", ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('data.payment_status', 'paid');

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/analytics/sales?days=7')
            ->assertOk()
            ->assertJsonPath('data.totalRevenue', 450)
            ->assertJsonPath('data.paidOrders', 2);
    }
}
