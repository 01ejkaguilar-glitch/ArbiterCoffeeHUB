<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ProductCustomizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['customer', 'barista', 'admin', 'super-admin'] as $roleName) {
            Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        }
        $manageProducts = Permission::firstOrCreate(['name' => 'manage products', 'guard_name' => 'web']);
        $usePos = Permission::firstOrCreate(['name' => 'use pos', 'guard_name' => 'web']);
        Role::findByName('admin', 'web')->givePermissionTo($manageProducts);
        Role::findByName('barista', 'web')->givePermissionTo($usePos);
    }

    public function test_admin_can_enable_and_disable_custom_sizes_and_addons_per_product(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $cat = Category::create(['name' => 'Worldwide Specialty Coffee', 'is_active' => true]);

        // Create product with BOTH a lower mL price (200mL @ 95) and standard price (300mL @ 130)
        $createRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/products', [
                'name' => 'Cold Drip Flask',
                'description' => 'Cold drip specialty coffee.',
                'price' => 130,
                'category_id' => $cat->id,
                'stock_quantity' => 50,
                'is_available' => true,
                'customization_options' => [
                    'size' => [
                        ['label' => '200mL', 'price' => 95],
                        ['label' => '300mL', 'price' => 130],
                    ],
                    'add_ons' => [
                        ['label' => 'Extra Shot', 'price_delta' => 35],
                    ],
                    'temperature' => ['Hot', 'Iced'],
                ],
            ])
            ->assertStatus(201);

        $productId = (int) $createRes->json('data.id');
        $this->assertEquals(95, $createRes->json('data.customization_options.size.0.price'));
        $this->assertEquals(35, $createRes->json('data.customization_options.add_ons.0.price_delta'));

        // Disable options cleanly by updating with null
        $updateRes = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/products/{$productId}", [
                'customization_options' => null,
            ])
            ->assertOk();

        $this->assertNull($updateRes->json('data.customization_options'));
    }

    public function test_cart_and_order_price_lower_volume_sizes_and_addons_separately_and_server_side(): void
    {
        $cat = Category::create(['name' => 'Global Signature Beverages', 'is_active' => true]);
        $flask = Product::create([
            'category_id' => $cat->id,
            'name' => 'Flask Drip Coffee',
            'price' => 130,
            'stock_quantity' => 30,
            'is_available' => true,
            'customization_options' => [
                'size' => [
                    ['label' => '200mL', 'price' => 95],
                    ['label' => '300mL', 'price' => 130],
                ],
            ],
        ]);
        $milosaur = Product::create([
            'category_id' => $cat->id,
            'name' => 'Milosaur',
            'price' => 140,
            'stock_quantity' => 30,
            'is_available' => true,
            'customization_options' => [
                'add_ons' => [
                    ['label' => 'Vanilla Ice Cream', 'price_delta' => 10],
                ],
            ],
        ]);
        $plain = Product::create([
            'category_id' => $cat->id,
            'name' => 'Plain Cookie',
            'price' => 60,
            'stock_quantity' => 30,
            'is_available' => true,
            'customization_options' => null,
        ]);

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        // 1x 200mL Flask (lower price 95, ignoring tampered size_price)
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'product_id' => $flask->id,
                'quantity' => 1,
                'customizations' => ['size' => '200mL', 'size_price' => 1],
            ])
            ->assertStatus(201);

        // 1x 300mL Flask (130)
        $cartRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'product_id' => $flask->id,
                'quantity' => 1,
                'customizations' => ['size' => '300mL'],
            ])
            ->assertStatus(201);

        $this->assertCount(2, $cartRes->json('data.items'));
        $this->assertEquals(225.0, (float) $cartRes->json('data.subtotal'));

        // Reject size option on plain product with no custom options enabled
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'product_id' => $plain->id,
                'quantity' => 1,
                'customizations' => ['size' => '16oz'],
            ])
            ->assertStatus(422);

        // Online Order: 200mL Flask (95) + Milosaur with Vanilla Ice Cream (150) = 245
        $orderRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'order_type' => 'take-out',
                'payment_method' => 'cash',
                'items' => [
                    [
                        'product_id' => $flask->id,
                        'quantity' => 1,
                        'customizations' => ['size' => '200mL'],
                    ],
                    [
                        'product_id' => $milosaur->id,
                        'quantity' => 1,
                        'customizations' => [
                            'add_ons' => [['label' => 'Vanilla Ice Cream', 'price_delta' => 0]],
                        ],
                    ],
                ],
            ])
            ->assertStatus(201);

        $this->assertEquals(245.0, (float) $orderRes->json('data.subtotal'));
        $this->assertEquals(245.0, (float) $orderRes->json('data.total_amount'));
    }

    public function test_pos_prices_lower_size_and_addon_and_formats_receipt(): void
    {
        $cat = Category::create(['name' => 'Global Signature Beverages', 'is_active' => true]);
        $milosaur = Product::create([
            'category_id' => $cat->id,
            'name' => 'Milosaur',
            'price' => 140,
            'stock_quantity' => 20,
            'is_available' => true,
            'customization_options' => [
                'size' => [
                    ['label' => '12oz', 'price' => 115],
                    ['label' => '16oz', 'price' => 140],
                ],
                'add_ons' => [
                    ['label' => 'Vanilla Ice Cream', 'price_delta' => 10],
                ],
            ],
        ]);

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $res = $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'dine-in',
                'payment_method' => 'cash',
                'amount_tendered' => 200,
                'items' => [
                    [
                        'product_id' => $milosaur->id,
                        'quantity' => 1,
                        'customizations' => [
                            'size' => '12oz',
                            'add_ons' => ['Vanilla Ice Cream'],
                        ],
                    ],
                ],
            ])
            ->assertStatus(201);

        // 12oz (115) + Vanilla Ice Cream (10) = 125
        $this->assertEquals(125.0, (float) $res->json('data.order.total_amount'));
        $this->assertStringContainsString('12oz', (string) $res->json('data.order.items.0.product_name'));
        $this->assertStringContainsString('Vanilla Ice Cream', (string) $res->json('data.order.items.0.product_name'));
    }
}
