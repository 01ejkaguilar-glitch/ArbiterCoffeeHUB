<?php

namespace Tests\Feature;

use App\Http\Middleware\CacheResponse;
use App\Models\ArbiterPass;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\SystemConfig;
use App\Models\User;
use App\Services\OrderAlertService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ComboSetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['customer', 'barista', 'kitchen-staff', 'admin', 'super-admin'] as $roleName) {
            Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        }
        $usePos = Permission::firstOrCreate(['name' => 'use pos', 'guard_name' => 'web']);
        Role::findByName('barista', 'web')->givePermissionTo($usePos);
    }

    private function seedCatalog(): array
    {
        $riceCat = Category::create(['name' => 'Japanese Rice Bowls', 'is_active' => true]);
        $noodleCat = Category::create(['name' => 'Japanese Noodles', 'is_active' => true]);
        $sigDrinkCat = Category::create(['name' => 'Global Signature Beverages', 'is_active' => true]);
        $coffeeCat = Category::create(['name' => 'Worldwide Specialty Coffee', 'is_active' => true]);

        $gyudon = Product::create([
            'category_id' => $riceCat->id,
            'name' => 'Gyudon',
            'price' => 240,
            'stock_quantity' => 20,
            'is_available' => true,
        ]);

        $indigo = Product::create([
            'category_id' => $sigDrinkCat->id,
            'name' => 'Indigo',
            'price' => 140,
            'stock_quantity' => 20,
            'is_available' => true,
        ]);

        $americano = Product::create([
            'category_id' => $coffeeCat->id,
            'name' => 'Americano',
            'price' => 110,
            'stock_quantity' => 20,
            'is_available' => true,
        ]);

        return compact('riceCat', 'noodleCat', 'sigDrinkCat', 'coffeeCat', 'gyudon', 'indigo', 'americano');
    }

    public function test_public_settings_exposes_combo_drinks_and_updates_with_admin_categories(): void
    {
        $cat = $this->seedCatalog();

        $this->getJson('/api/v1/settings/contact-info')
            ->assertOk()
            ->assertJsonPath('data.combo_set.enabled', true)
            ->assertJsonPath('data.combo_set.addon_price', 145)
            ->assertJsonPath('data.combo_set.included_soup', 'Miso Soup')
            ->assertJsonPath('data.combo_set.drink_options.0.name', 'Indigo');

        SystemConfig::setValue('combo_set_config', [
            'enabled' => true,
            'addon_price' => 160,
            'included_soup' => 'Miso Soup',
            'drink_size_label' => '16oz',
            'eligible_category_names' => ['Japanese Rice Bowls'],
            'drink_category_names' => ['Worldwide Specialty Coffee'],
        ], 'json', 'Updated combo config');
        CacheResponse::invalidate();

        $this->getJson('/api/v1/settings/contact-info')
            ->assertOk()
            ->assertJsonPath('data.combo_set.addon_price', 160)
            ->assertJsonPath('data.combo_set.drink_size_label', '16oz')
            ->assertJsonPath('data.combo_set.drink_options.0.id', $cat['americano']->id);
    }

    public function test_cart_keeps_alacarte_and_combo_variants_separate_with_server_pricing(): void
    {
        $cat = $this->seedCatalog();
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        // 1x Ala Carte Gyudon (240)
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'product_id' => $cat['gyudon']->id,
                'quantity' => 1,
            ])
            ->assertStatus(201);

        // 1x Gyudon Combo with Indigo (240 + 145 = 385)
        $res = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'product_id' => $cat['gyudon']->id,
                'quantity' => 1,
                'customizations' => [
                    'combo_set' => true,
                    'combo_drink_id' => $cat['indigo']->id,
                    'combo_price' => 1, // Ignored — server enforces ₱145!
                ],
            ])
            ->assertStatus(201);

        $this->assertCount(2, $res->json('data.items'));
        $this->assertEquals(625.0, (float) $res->json('data.subtotal'));
    }

    public function test_online_order_applies_combo_surcharge_vip_discount_and_dual_station_routing(): void
    {
        $cat = $this->seedCatalog();
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        ArbiterPass::create([
            'user_id' => $customer->id,
            'pass_number' => 'ARB-PASS-COMBO01',
            'status' => ArbiterPass::STATUS_ACTIVE,
            'expires_at' => now()->addYear(),
        ]);

        $res = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'order_type' => 'take-out',
                'payment_method' => 'cash',
                'items' => [
                    [
                        'product_id' => $cat['gyudon']->id,
                        'quantity' => 1,
                        'customizations' => [
                            'combo_set' => true,
                            'combo_drink_id' => $cat['indigo']->id,
                        ],
                    ],
                ],
            ])
            ->assertStatus(201);

        // 240 + 145 = 385 subtotal; 5% VIP = 19.25 -> total 365.75
        $this->assertEquals(385.0, (float) $res->json('data.subtotal'));
        $this->assertEquals(19.25, (float) $res->json('data.discount_amount'));
        $this->assertEquals(365.75, (float) $res->json('data.total_amount'));

        $order = Order::with('orderItems.product.category')->findOrFail($res->json('data.id'));
        $stations = app(OrderAlertService::class)->classifyOrderStations($order);
        $this->assertTrue($stations['has_beverage']);
        $this->assertTrue($stations['has_food']);
    }

    public function test_pos_validates_combo_eligibility_and_prices_combo_on_server(): void
    {
        $cat = $this->seedCatalog();
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        // Reject combo on Coffee (ineligible category)
        $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'dine-in',
                'payment_method' => 'cash',
                'amount_tendered' => 500,
                'items' => [
                    [
                        'product_id' => $cat['americano']->id,
                        'quantity' => 1,
                        'customizations' => [
                            'combo_set' => true,
                            'combo_drink_id' => $cat['indigo']->id,
                        ],
                    ],
                ],
            ])
            ->assertStatus(422);

        // Valid POS Combo Set on Gyudon + Indigo
        $res = $this->actingAs($barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'order_type' => 'dine-in',
                'payment_method' => 'cash',
                'amount_tendered' => 500,
                'items' => [
                    [
                        'product_id' => $cat['gyudon']->id,
                        'quantity' => 1,
                        'customizations' => [
                            'combo_set' => true,
                            'combo_drink_id' => $cat['indigo']->id,
                        ],
                    ],
                ],
            ])
            ->assertStatus(201);

        $this->assertEquals(385.0, (float) $res->json('data.order.total_amount'));
        $this->assertStringContainsString('Combo: Miso Soup + 12oz Indigo', (string) $res->json('data.order.items.0.product_name'));
    }
}
