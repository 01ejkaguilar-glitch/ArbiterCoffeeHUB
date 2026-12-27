<?php

namespace Tests\Feature;

use App\Events\OrderCreated;
use App\Models\Category;
use App\Models\LoyaltyCard;
use App\Models\LoyaltyStamp;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Services\LoyaltyCardService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;
use Tests\TestHelpers;

class LoyaltyCardTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    private User $customer;
    private User $barista;
    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();

        $this->customer = User::factory()->create(['email' => 'loyalty.customer@example.com']);
        $this->customer->assignRole('customer');

        $this->barista = User::factory()->create(['email' => 'loyalty.barista@example.com']);
        $this->barista->assignRole('barista');

        $category = Category::create([
            'name' => 'Coffee',
            'slug' => 'coffee',
            'description' => 'Specialty coffee',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        $this->product = Product::create([
            'category_id' => $category->id,
            'name' => 'Signature Latte',
            'slug' => 'signature-latte',
            'description' => 'House latte',
            'price' => 350.00,
            'stock_quantity' => 50,
            'is_available' => true,
        ]);
    }

    public function test_customer_gets_active_10_stamp_card_with_rules(): void
    {
        $res = $this->actingAs($this->customer, 'sanctum')
            ->getJson('/api/v1/customer/rewards')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.card.stamps_count', 0)
            ->assertJsonPath('data.card.max_stamps', 10)
            ->assertJsonPath('data.card.status', 'active')
            ->assertJsonPath('data.rules.min_order_amount', 600)
            ->assertJsonPath('data.rules.max_stamps_per_order', 1)
            ->assertJsonPath('data.rules.validity_months', 6)
            ->assertJsonPath('data.rules.terms_url', '/loyalty-terms');

        $cardNumber = $res->json('data.card.card_number');
        $this->assertMatchesRegularExpression('/^ARB-\d{5}-[A-Z2-9]{4,}$/', $cardNumber);
    }

    public function test_qualifying_dine_in_and_take_out_orders_earn_exactly_one_stamp_per_order(): void
    {
        // ₱1,800 dine-in order must still earn only 1 stamp (max 1 per transaction)
        $order1 = $this->createOrder([
            'order_type' => 'dine-in',
            'total_amount' => 1800.00,
            'payment_status' => 'paid',
        ]);

        // Saving again must be idempotent
        $order1->notes = 'Updated note';
        $order1->save();

        // ₱600 take-out order earns the 2nd stamp
        $this->createOrder([
            'order_type' => 'take-out',
            'total_amount' => 600.00,
            'payment_status' => 'paid',
        ]);

        $this->actingAs($this->customer, 'sanctum')
            ->getJson('/api/v1/customer/rewards')
            ->assertOk()
            ->assertJsonPath('data.card.stamps_count', 2)
            ->assertJsonPath('data.card.stamps_remaining', 8);

        $this->assertSame(2, LoyaltyStamp::count());
    }

    public function test_delivery_and_below_minimum_orders_do_not_earn_stamps(): void
    {
        $this->createOrder([
            'order_type' => 'delivery',
            'total_amount' => 1000.00,
            'payment_status' => 'paid',
        ]);

        $this->createOrder([
            'order_type' => 'dine-in',
            'total_amount' => 599.99,
            'payment_status' => 'paid',
        ]);

        $this->createOrder([
            'order_type' => 'dine-in',
            'total_amount' => 750.00,
            'payment_status' => 'pending',
            'status' => 'pending',
        ]);

        $this->actingAs($this->customer, 'sanctum')
            ->getJson('/api/v1/customer/rewards')
            ->assertOk()
            ->assertJsonPath('data.card.stamps_count', 0);

        $this->assertSame(0, LoyaltyStamp::count());
    }

    public function test_first_stamp_sets_6_month_expiry_and_expired_card_rolls_over(): void
    {
        $this->createOrder([
            'order_type' => 'dine-in',
            'total_amount' => 650.00,
            'payment_status' => 'paid',
        ]);

        $card = LoyaltyCard::where('user_id', $this->customer->id)->firstOrFail();
        $this->assertNotNull($card->issued_at);
        $this->assertNotNull($card->expires_at);
        $this->assertSame(
            $card->issued_at->copy()->addMonths(6)->format('Y-m-d'),
            $card->expires_at->format('Y-m-d')
        );

        // Simulate card expiring
        $card->expires_at = now()->subDay();
        $card->save();

        $res = $this->actingAs($this->customer, 'sanctum')
            ->getJson('/api/v1/customer/rewards')
            ->assertOk()
            ->assertJsonPath('data.card.stamps_count', 0)
            ->assertJsonPath('data.card.status', 'active');

        $this->assertNotSame($card->card_number, $res->json('data.card.card_number'));
        $card->refresh();
        $this->assertSame('expired', $card->status);
    }

    public function test_fifth_stamp_unlocks_starter_and_tenth_stamp_unlocks_coffee_same_visit(): void
    {
        // Award 4 stamps
        for ($i = 1; $i <= 4; $i++) {
            $this->createOrder(['total_amount' => 600.00, 'payment_status' => 'paid']);
        }

        // Cannot claim starter yet
        $this->actingAs($this->customer, 'sanctum')
            ->postJson('/api/v1/customer/rewards/starter/redeem')
            ->assertStatus(422);

        // 5th stamp unlocks Starter immediately (same visit allowed)
        $this->createOrder(['total_amount' => 600.00, 'payment_status' => 'paid']);

        $starterRes = $this->actingAs($this->customer, 'sanctum')
            ->postJson('/api/v1/customer/rewards/starter/redeem')
            ->assertOk()
            ->assertJsonPath('data.reward_type', 'starter');

        $this->assertMatchesRegularExpression('/^STR-[A-Z2-9]{4}$/', $starterRes->json('data.claim_code'));

        // Double claim blocked
        $this->actingAs($this->customer, 'sanctum')
            ->postJson('/api/v1/customer/rewards/starter/redeem')
            ->assertStatus(422);

        // Complete stamps 6..10
        for ($i = 6; $i <= 10; $i++) {
            $this->createOrder(['total_amount' => 600.00, 'payment_status' => 'paid']);
        }

        $coffeeRes = $this->actingAs($this->customer, 'sanctum')
            ->postJson('/api/v1/customer/rewards/coffee/redeem')
            ->assertOk()
            ->assertJsonPath('data.reward_type', 'coffee')
            ->assertJsonPath('data.card.status', 'completed');

        $this->assertMatchesRegularExpression('/^COF-[A-Z2-9]{4}$/', $coffeeRes->json('data.claim_code'));
    }

    public function test_voided_or_cancelled_order_revokes_stamp(): void
    {
        $order = $this->createOrder([
            'order_type' => 'dine-in',
            'total_amount' => 700.00,
            'payment_status' => 'paid',
        ]);

        $card = LoyaltyCard::where('user_id', $this->customer->id)->firstOrFail();
        $this->assertSame(1, $card->stamps_count);

        $order->status = 'cancelled';
        $order->save();

        $card->refresh();
        $this->assertSame(0, $card->stamps_count);
        $this->assertNull($card->issued_at);
        $this->assertNull($card->expires_at);
        $this->assertSame(0, LoyaltyStamp::count());
    }

    public function test_pos_lookup_auto_stamp_and_staff_claim_flow(): void
    {
        Event::fake([OrderCreated::class]);

        $service = app(LoyaltyCardService::class);
        $card = $service->getOrCreateActiveCard($this->customer);

        // Lookup by card number
        $this->actingAs($this->barista, 'sanctum')
            ->getJson('/api/v1/barista/pos/loyalty/lookup?q=' . urlencode($card->card_number))
            ->assertOk()
            ->assertJsonPath('data.customer.id', $this->customer->id)
            ->assertJsonPath('data.card.card_number', $card->card_number);

        // Create qualifying POS order (2 x ₱350 = ₱700)
        $this->actingAs($this->barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/orders', [
                'items' => [['product_id' => $this->product->id, 'quantity' => 2]],
                'order_type' => 'dine-in',
                'payment_method' => 'cash',
                'amount_tendered' => 1000,
                'loyalty_card_number' => $card->card_number,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.loyalty.stamp_awarded', true)
            ->assertJsonPath('data.loyalty.stamps_count', 1)
            ->assertJsonPath('data.loyalty.max_stamps', 10);

        // Add 4 more stamps to hit 5th milestone, then claim via POS
        for ($i = 2; $i <= 5; $i++) {
            $this->createOrder(['total_amount' => 600.00, 'payment_status' => 'paid']);
        }

        $this->actingAs($this->barista, 'sanctum')
            ->postJson('/api/v1/barista/pos/loyalty/claim', [
                'card_id' => $card->id,
                'reward_type' => 'starter',
            ])
            ->assertOk()
            ->assertJsonPath('data.reward_type', 'starter');
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function createOrder(array $overrides = []): Order
    {
        $amount = $overrides['total_amount'] ?? 600.00;
        return Order::create(array_merge([
            'user_id' => $this->customer->id,
            'order_number' => 'ORD-' . strtoupper(uniqid()),
            'status' => 'confirmed',
            'order_type' => 'dine-in',
            'subtotal' => $amount,
            'delivery_fee' => 0,
            'total_amount' => $amount,
            'payment_method' => 'cash',
            'payment_status' => 'paid',
        ], $overrides));
    }
}
