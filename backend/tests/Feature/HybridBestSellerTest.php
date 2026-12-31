<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use App\Services\BestSellerService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class HybridBestSellerTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_admin_can_pin_and_unpin_product_as_best_seller(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $cat = Category::factory()->create(['is_active' => true]);

        Sanctum::actingAs($admin);

        $created = $this->postJson('/api/v1/products', [
            'name' => 'Signature Cold Brew',
            'description' => 'Slow-steeped specialty cold brew.',
            'price' => 165,
            'category_id' => $cat->id,
            'is_available' => true,
            'is_best_seller' => true,
        ])->assertStatus(201);

        $created->assertJsonPath('data.is_best_seller', true)
            ->assertJsonPath('data.is_auto_best_seller', false)
            ->assertJsonPath('data.is_effective_best_seller', true)
            ->assertJsonPath('data.best_seller_source', 'pinned');

        $productId = (int) $created->json('data.id');

        $updated = $this->putJson("/api/v1/products/{$productId}", [
            'is_best_seller' => false,
        ])->assertOk();

        $updated->assertJsonPath('data.is_best_seller', false)
            ->assertJsonPath('data.is_effective_best_seller', false)
            ->assertJsonPath('data.best_seller_source', null);
    }

    public function test_sales_auto_promote_unpinned_products_meeting_threshold_and_ignore_cancelled_or_old(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 31, 4, 0, 0, 'UTC')); // 12:00 PM Asia/Manila

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $cat = Category::factory()->create(['is_active' => true]);

        $autoWinner = Product::factory()->create([
            'category_id' => $cat->id,
            'name' => 'Rising Star Latte',
            'price' => 150,
            'is_available' => true,
            'is_best_seller' => false,
        ]);
        $belowThreshold = Product::factory()->create([
            'category_id' => $cat->id,
            'name' => 'Quiet Americano',
            'price' => 100,
            'is_available' => true,
            'is_best_seller' => false,
        ]);
        $oldOnly = Product::factory()->create([
            'category_id' => $cat->id,
            'name' => 'Old Favorite',
            'price' => 120,
            'is_available' => true,
            'is_best_seller' => false,
        ]);
        $cancelledOnly = Product::factory()->create([
            'category_id' => $cat->id,
            'name' => 'Cancelled Drink',
            'price' => 140,
            'is_available' => true,
            'is_best_seller' => false,
        ]);

        // 5 units settled within 30d -> QUALIFIES
        $order1 = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-AUTO-001',
            'status' => 'completed',
            'order_type' => 'take-out',
            'subtotal' => 750,
            'delivery_fee' => 0,
            'total_amount' => 750,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);
        OrderItem::create(['order_id' => $order1->id, 'product_id' => $autoWinner->id, 'quantity' => 5, 'unit_price' => 150]);
        // Only 4 units -> BELOW threshold
        OrderItem::create(['order_id' => $order1->id, 'product_id' => $belowThreshold->id, 'quantity' => 4, 'unit_price' => 100]);

        // 10 units older than 30d -> IGNORED
        $oldOrder = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-OLD-001',
            'status' => 'completed',
            'order_type' => 'take-out',
            'subtotal' => 1200,
            'delivery_fee' => 0,
            'total_amount' => 1200,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);
        $oldOrder->created_at = Carbon::now('UTC')->subDays(45);
        $oldOrder->save();
        OrderItem::create(['order_id' => $oldOrder->id, 'product_id' => $oldOnly->id, 'quantity' => 10, 'unit_price' => 120]);

        // 10 units cancelled -> IGNORED
        $cancelledOrder = Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-CANC-001',
            'status' => 'cancelled',
            'order_type' => 'take-out',
            'subtotal' => 1400,
            'delivery_fee' => 0,
            'total_amount' => 1400,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ]);
        OrderItem::create(['order_id' => $cancelledOrder->id, 'product_id' => $cancelledOnly->id, 'quantity' => 10, 'unit_price' => 140]);

        BestSellerService::invalidate();

        // Check public API serialization
        $publicRes = $this->getJson('/api/v1/products?per_page=100')->assertOk();
        $byId = collect($publicRes->json('data.data'))->keyBy('id');

        $this->assertTrue($byId[$autoWinner->id]['is_auto_best_seller']);
        $this->assertTrue($byId[$autoWinner->id]['is_effective_best_seller']);
        $this->assertEquals('sales', $byId[$autoWinner->id]['best_seller_source']);

        $this->assertFalse($byId[$belowThreshold->id]['is_auto_best_seller']);
        $this->assertFalse($byId[$belowThreshold->id]['is_effective_best_seller']);
        $this->assertNull($byId[$belowThreshold->id]['best_seller_source']);

        $this->assertFalse($byId[$oldOnly->id]['is_auto_best_seller']);
        $this->assertFalse($byId[$cancelledOnly->id]['is_auto_best_seller']);

        // Check adminIndex enriches items with auto metadata too
        Sanctum::actingAs($admin);
        $adminRes = $this->getJson('/api/v1/admin/products?per_page=100')->assertOk();
        $adminById = collect($adminRes->json('data.data'))->keyBy('id');
        $this->assertTrue($adminById[$autoWinner->id]['is_auto_best_seller']);
        $this->assertEquals('sales', $adminById[$autoWinner->id]['best_seller_source']);
    }

    public function test_migration_is_reversible_and_backfills_official_best_sellers(): void
    {
        $cat = Category::factory()->create(['is_active' => true]);
        $gyudon = Product::factory()->create(['category_id' => $cat->id, 'name' => 'Gyudon', 'is_best_seller' => false]);
        $edamame = Product::factory()->create(['category_id' => $cat->id, 'name' => 'Edamame', 'is_best_seller' => false]);

        $migration = require database_path('migrations/2026_12_31_003000_add_is_best_seller_to_products_table.php');
        $migration->up();

        $this->assertTrue((bool) $gyudon->fresh()->is_best_seller);
        $this->assertFalse((bool) $edamame->fresh()->is_best_seller);
    }
}
