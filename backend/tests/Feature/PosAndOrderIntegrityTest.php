<?php

namespace Tests\Feature;

use App\Models\Address;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\Product;
use App\Models\SystemConfig;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;
use Tests\TestHelpers;

class PosAndOrderIntegrityTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
        Event::fake();
        Mail::fake();
        Notification::fake();
    }

    public function test_pos_enforces_aggregate_stock_on_duplicate_items_and_decrements_atomically(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $category = Category::factory()->create(['is_active' => true]);

        $outOfStockProduct = Product::factory()->create([
            'category_id' => $category->id,
            'name' => 'Sold Out Matcha',
            'price' => 120,
            'is_available' => true,
            'stock_quantity' => 0,
        ]);

        $limitedProduct = Product::factory()->create([
            'category_id' => $category->id,
            'name' => 'Limited Croissant',
            'price' => 95,
            'is_available' => true,
            'stock_quantity' => 3,
        ]);

        // GET /barista/pos/products must include in-stock products and exclude zero-stock products
        $productsRes = $this->actingAs($barista, 'sanctum')
            ->getJson('/api/v1/barista/pos/products')
            ->assertOk();

        $productIds = collect($productsRes->json('data'))
            ->flatMap(fn (array $cat) => collect($cat['products'])->pluck('id'))
            ->all();
        $this->assertContains($limitedProduct->id, $productIds);
        $this->assertNotContains($outOfStockProduct->id, $productIds);

        // Duplicate line items whose combined quantity exceeds finite stock (2 + 2 > 3) must fail with 422
        $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'take-out',
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $limitedProduct->id, 'quantity' => 2],
                    ['product_id' => $limitedProduct->id, 'quantity' => 2],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSame(3, $limitedProduct->fresh()->stock_quantity);

        // Duplicate line items matching exact available stock (1 + 2 == 3) succeed and decrement once
        $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'dine-in',
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $limitedProduct->id, 'quantity' => 1],
                    ['product_id' => $limitedProduct->id, 'quantity' => 2],
                ],
            ])
            ->assertStatus(201)
            ->assertJsonPath('success', true);

        $this->assertSame(0, $limitedProduct->fresh()->stock_quantity);
    }

    public function test_pos_void_restores_stock_once_and_rejects_double_void(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'price' => 150,
            'is_available' => true,
            'stock_quantity' => 10,
        ]);

        $createRes = $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'dine-in',
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 3],
                ],
            ])
            ->assertStatus(201);

        $orderId = $createRes->json('data.order.id');
        $this->assertSame(7, $product->fresh()->stock_quantity);

        // First void restores stock back to 10
        $this->actingAs($barista, 'sanctum')
            ->postJson("/api/v1/barista/pos/orders/{$orderId}/void", ['reason' => 'Wrong order'])
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSame(10, $product->fresh()->stock_quantity);

        // Second void must be rejected and must not inflate stock
        $this->actingAs($barista, 'sanctum')
            ->postJson("/api/v1/barista/pos/orders/{$orderId}/void", ['reason' => 'Duplicate void'])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSame(10, $product->fresh()->stock_quantity);
    }

    public function test_pos_only_accepts_senior_and_pwd_discounts_per_company_guide(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'price' => 200,
            'is_available' => true,
            'stock_quantity' => 50,
        ]);

        // Disallowed discounts (employee, promo) are rejected with 422
        foreach (['employee', 'promo'] as $disallowed) {
            $this->actingAs($barista, 'sanctum')
                ->postJson('/api/v1/barista/pos/orders', [
                    'order_type' => 'dine-in',
                    'payment_method' => 'cash',
                    'amount_tendered' => 200,
                    'discount_type' => $disallowed,
                    'discount_percent' => 15,
                    'items' => [['product_id' => $product->id, 'quantity' => 1]],
                ])
                ->assertStatus(422)
                ->assertJsonValidationErrors(['discount_type']);
        }

        // Senior and PWD (20%) discounts succeed
        foreach (['senior', 'pwd'] as $allowed) {
            $res = $this->actingAs($barista, 'sanctum')
                ->postJson('/api/v1/barista/pos/orders', [
                    'order_type' => 'dine-in',
                    'payment_method' => 'cash',
                    'amount_tendered' => 200,
                    'discount_type' => $allowed,
                    'discount_percent' => 20,
                    'items' => [['product_id' => $product->id, 'quantity' => 1]],
                ])
                ->assertStatus(201);

            $this->assertEquals(160.0, (float) $res->json('data.order.total_amount'));
        }
    }

    public function test_cancelling_order_via_barista_kitchen_and_admin_restores_stock_once(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $kitchenRole = Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => 'web']);
        foreach (['view orders', 'manage orders'] as $permName) {
            if ($perm = Permission::where('name', $permName)->where('guard_name', 'web')->first()) {
                $kitchenRole->givePermissionTo($perm);
            }
        }
        $kitchen = User::factory()->create();
        $kitchen->assignRole('kitchen-staff');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $category = Category::factory()->create(['is_active' => true]);
        $finiteProduct = Product::factory()->create([
            'category_id' => $category->id,
            'price' => 140,
            'is_available' => true,
            'stock_quantity' => 10,
        ]);

        // Helper to create a pending order that already decremented stock by $qty
        $makeOrder = function (int $qty, string $prefix = 'ORD-TEST-') use ($customer, $finiteProduct): Order {
            if ($prefix !== 'HOLD-') {
                $finiteProduct->decrement('stock_quantity', $qty);
            }
            $order = Order::factory()->create([
                'user_id' => $customer->id,
                'status' => 'pending',
                'order_number' => $prefix . uniqid(),
            ]);
            OrderItem::create([
                'order_id' => $order->id,
                'product_id' => $finiteProduct->id,
                'quantity' => $qty,
                'unit_price' => 140,
            ]);
            return $order;
        };

        // 1. Barista cancellation restores stock once
        $baristaOrder = $makeOrder(2);
        $this->assertSame(8, $finiteProduct->fresh()->stock_quantity);
        $this->actingAs($barista, 'sanctum')
            ->putJson("/api/v1/barista/orders/{$baristaOrder->id}/status", ['status' => 'cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(10, $finiteProduct->fresh()->stock_quantity);

        // 2. Kitchen cancellation restores stock once
        $kitchenOrder = $makeOrder(3);
        $this->assertSame(7, $finiteProduct->fresh()->stock_quantity);
        $this->actingAs($kitchen, 'sanctum')
            ->putJson("/api/v1/kitchen/orders/{$kitchenOrder->id}/status", ['status' => 'cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(10, $finiteProduct->fresh()->stock_quantity);

        // 3. Admin cancellation restores stock once; re-submitting cancelled does not double-restore
        $adminOrder = $makeOrder(4);
        $this->assertSame(6, $finiteProduct->fresh()->stock_quantity);
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/orders/{$adminOrder->id}/status", ['status' => 'cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(10, $finiteProduct->fresh()->stock_quantity);
        $this->assertNotNull($adminOrder->fresh()->completed_at);

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/orders/{$adminOrder->id}/status", ['status' => 'cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(10, $finiteProduct->fresh()->stock_quantity);

        // 4. Cancelling/voiding a HOLD-* order must NOT increment stock
        $heldOrder = $makeOrder(2, 'HOLD-');
        $this->assertSame(10, $finiteProduct->fresh()->stock_quantity);
        $this->actingAs($barista, 'sanctum')
            ->postJson("/api/v1/barista/pos/orders/{$heldOrder->id}/void", ['reason' => 'Abandoned hold'])
            ->assertOk()
            ->assertJsonPath('success', true);
        $this->assertSame(10, $finiteProduct->fresh()->stock_quantity);
    }

    public function test_payment_endpoints_do_not_create_duplicate_pending_payments(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $cashOrder = Order::factory()->create([
            'user_id' => $customer->id,
            'payment_method' => 'cash',
            'payment_status' => 'pending',
            'total_amount' => 250,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/payments/cash', ['order_id' => $cashOrder->id])
            ->assertOk();

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/payments/cash', ['order_id' => $cashOrder->id])
            ->assertOk();

        $this->assertSame(1, Payment::where('order_id', $cashOrder->id)->count());

        $gcashOrder = Order::factory()->create([
            'user_id' => $customer->id,
            'payment_method' => 'gcash',
            'payment_status' => 'pending',
            'total_amount' => 300,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/payments/gcash', [
                'order_id' => $gcashOrder->id,
                'gcash_reference' => 'GCASH-REF-111111',
            ])
            ->assertOk();

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/payments/gcash', [
                'order_id' => $gcashOrder->id,
                'gcash_reference' => 'GCASH-REF-222222',
            ])
            ->assertOk();

        $gcashPayments = Payment::where('order_id', $gcashOrder->id)->get();
        $this->assertCount(1, $gcashPayments);
        $this->assertSame('GCASH-REF-222222', $gcashPayments->first()->transaction_id);
    }

    public function test_pos_error_responses_do_not_leak_exception_message_when_debug_false(): void
    {
        config(['app.debug' => false]);

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $resumeRes = $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders/held/999999/resume')
            ->assertStatus(404)
            ->assertJsonPath('success', false);

        $this->assertStringNotContainsString('No query results', (string) $resumeRes->json('message'));
        $this->assertArrayNotHasKey('errors', $resumeRes->json());

        $voidRes = $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders/999999/void', ['reason' => 'Does not exist'])
            ->assertStatus(404)
            ->assertJsonPath('success', false);

        $this->assertStringNotContainsString('No query results', (string) $voidRes->json('message'));
        $this->assertArrayNotHasKey('errors', $voidRes->json());
    }

    public function test_barista_queue_surfaces_cancellation_requested_orders(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $pendingOrder = Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'pending',
            'order_number' => 'ORD-PEND-' . uniqid(),
        ]);

        $cancelReqOrder = Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'cancellation_requested',
            'order_number' => 'ORD-CXLREQ-' . uniqid(),
        ]);

        $res = $this->actingAs($barista, 'sanctum')
            ->getJson('/api/v1/barista/orders/queue')
            ->assertOk()
            ->assertJsonPath('data.total_queue', 2);

        $cancelIds = collect($res->json('data.cancellation_requested_orders'))->pluck('id')->all();
        $this->assertContains($cancelReqOrder->id, $cancelIds);

        $pendingIds = collect($res->json('data.pending_orders'))->pluck('id')->all();
        $this->assertContains($pendingOrder->id, $pendingIds);
    }

    public function test_two_factor_secret_is_encrypted_at_rest_and_reads_legacy_plaintext(): void
    {
        $user = User::factory()->create();
        $user->forceFill([
            'two_factor_secret' => 'JBSWY3DPEHPK3PXP',
            'two_factor_enabled' => true,
        ])->save();

        $rawEncrypted = DB::table('users')->where('id', $user->id)->value('two_factor_secret');
        $this->assertNotSame('JBSWY3DPEHPK3PXP', $rawEncrypted);
        $this->assertSame('JBSWY3DPEHPK3PXP', Crypt::decryptString($rawEncrypted));
        $this->assertSame('JBSWY3DPEHPK3PXP', $user->fresh()->two_factor_secret);

        // Legacy plaintext row already stored in DB must still be readable
        DB::table('users')
            ->where('id', $user->id)
            ->update(['two_factor_secret' => 'JBSWY3DPEHPK3PXP']);

        $this->assertSame('JBSWY3DPEHPK3PXP', $user->fresh()->two_factor_secret);
    }

    public function test_order_uses_configured_delivery_fee_from_system_configs(): void
    {
        SystemConfig::setValue('delivery_fee', 75, 'number', 'Custom delivery fee');

        $this->getJson('/api/v1/settings/contact-info')
            ->assertOk()
            ->assertJsonPath('data.delivery_fee', 75);

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'price' => 200,
            'is_available' => true,
            'stock_quantity' => 10,
        ]);

        $address = Address::create([
            'user_id' => $customer->id,
            'type' => 'home',
            'street' => '146 Bagong Bayan 2',
            'city' => 'Bongabong',
            'province' => 'Oriental Mindoro',
            'postal_code' => '5211',
            'is_default' => true,
        ]);

        $orderRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'order_type' => 'delivery',
                'delivery_address_id' => $address->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1],
                ],
            ])
            ->assertStatus(201);

        $this->assertEquals(200.0, (float) $orderRes->json('data.subtotal'));
        $this->assertEquals(75.0, (float) $orderRes->json('data.delivery_fee'));
        $this->assertEquals(275.0, (float) $orderRes->json('data.total_amount'));
    }
}
