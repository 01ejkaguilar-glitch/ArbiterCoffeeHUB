<?php

namespace Tests\Feature;

use App\Events\OrderCreated;
use App\Events\OrderStatusUpdated;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Spatie\Permission\Models\Role;
use Tests\TestCase;
use Tests\TestHelpers;

class OrderAndCartFlowTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_customer_can_place_order_and_notification_job_runs_synchronously(): void
    {
        Mail::fake();
        Event::fake([OrderCreated::class]);

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'name' => 'Affogato Al Cafe',
            'price' => 125,
            'is_available' => true,
            'stock_quantity' => 10,
        ]);

        $response = $this->actingAs($customer, 'sanctum')->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 1,
                ],
            ],
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user_id', $customer->id);

        $orderId = $response->json('data.id');
        $this->assertDatabaseHas('orders', ['id' => $orderId, 'user_id' => $customer->id]);
        $this->assertDatabaseHas('notifications', [
            'notifiable_type' => User::class,
            'notifiable_id' => $customer->id,
        ]);
        Event::assertDispatched(OrderCreated::class);
    }

    public function test_homepage_recommendations_exclude_newly_paused_products(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'name' => 'Caramel Latte Coffee Beverage',
            'description' => 'Rich espresso latte beverage for any time of day.',
            'price' => 150,
            'is_available' => true,
            'stock_quantity' => 20,
        ]);

        // Prime the 1-hour recommendation cache for this user
        $first = $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/recommendations/homepage')
            ->assertOk();

        $firstIds = collect($first->json('data.recommended_products'))->pluck('id')->all();
        $this->assertContains($product->id, $firstIds);

        // Pause the product without clearing recommendation cache
        $product->update(['is_available' => false]);

        $second = $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/recommendations/homepage')
            ->assertOk();

        $secondIds = collect($second->json('data.recommended_products'))->pluck('id')->all();
        $this->assertNotContains($product->id, $secondIds);
    }

    public function test_adding_unavailable_product_to_cart_returns_400(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'is_available' => false,
            'stock_quantity' => 10,
        ]);

        $this->actingAs($customer, 'sanctum')->postJson('/api/v1/cart/items', [
            'product_id' => $product->id,
            'quantity' => 1,
        ])
            ->assertStatus(400)
            ->assertJsonPath('success', false);
    }

    public function test_order_status_updates_succeed_for_admin_barista_and_kitchen_even_with_placeholder_smtp(): void
    {
        config([
            'mail.default' => 'smtp',
            'mail.mailers.smtp.host' => 'smtp.example.com',
        ]);
        Event::fake([OrderStatusUpdated::class]);

        foreach (['web', 'sanctum'] as $guard) {
            Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => $guard]);
        }

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $kitchen = User::factory()->create();
        $kitchen->assignRole('kitchen-staff');

        $order = Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'pending',
        ]);

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'confirmed'])
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseHas('notifications', [
            'notifiable_type' => User::class,
            'notifiable_id' => $customer->id,
        ]);

        $this->actingAs($barista, 'sanctum')
            ->putJson("/api/v1/barista/orders/{$order->id}/status", ['status' => 'preparing'])
            ->assertOk()
            ->assertJsonPath('data.status', 'preparing');

        $this->actingAs($kitchen, 'sanctum')
            ->putJson("/api/v1/kitchen/orders/{$order->id}/status", ['status' => 'ready'])
            ->assertOk()
            ->assertJsonPath('data.status', 'ready');

        $this->actingAs($barista, 'sanctum')
            ->putJson("/api/v1/barista/orders/{$order->id}/status", ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('data.status', 'completed');
    }
}
