<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\ArbiterPass;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class ArbiterPassTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function seedActors(): array
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $customerRole = Role::firstOrCreate(['name' => 'customer', 'guard_name' => 'web']);
        $baristaRole = Role::firstOrCreate(['name' => 'barista', 'guard_name' => 'web']);
        $adminRole = Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);

        $usePos = Permission::firstOrCreate(['name' => 'use pos', 'guard_name' => 'web']);
        $manageCustomers = Permission::firstOrCreate(['name' => 'manage customers', 'guard_name' => 'web']);
        $manageAnnouncements = Permission::firstOrCreate(['name' => 'manage announcements', 'guard_name' => 'web']);
        $baristaRole->givePermissionTo($usePos);
        $adminRole->givePermissionTo([$usePos, $manageCustomers, $manageAnnouncements]);

        $customer = User::factory()->create();
        $customer->assignRole($customerRole);

        $barista = User::factory()->create();
        $barista->assignRole($baristaRole);

        $admin = User::factory()->create();
        $admin->assignRole($adminRole);

        $cat = Category::factory()->create(['name' => 'Worldwide Specialty Coffee', 'is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $cat->id,
            'name' => 'Signature Latte',
            'price' => 200,
            'is_available' => true,
            'stock_quantity' => 50,
        ]);

        return compact('customer', 'barista', 'admin', 'product');
    }

    public function test_spend_qualification_application_and_admin_approval_with_one_year_validity(): void
    {
        Event::fake();
        Queue::fake();
        Carbon::setTestNow(Carbon::create(2026, 12, 31, 6, 0, 0, 'UTC'));

        ['customer' => $customer, 'admin' => $admin] = $this->seedActors();

        // Below threshold -> rejected
        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/customer/arbiter-pass/apply')
            ->assertStatus(422);

        // Add ₱5,000 settled spend
        Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 5000,
            'total_amount' => 5000,
        ]);

        $this->getJson('/api/v1/customer/arbiter-pass')
            ->assertOk()
            ->assertJsonPath('data.spend.qualified', true)
            ->assertJsonPath('data.spend.progress_percent', 100);

        $apply = $this->postJson('/api/v1/customer/arbiter-pass/apply', [
            'birthday' => '1995-12-15',
        ])->assertStatus(201)
            ->assertJsonPath('data.pass.status', 'pending');

        $passId = (int) $apply->json('data.pass.id');
        $passNumber = (string) $apply->json('data.pass.pass_number');
        $this->assertStringStartsWith('ARB-PASS-', $passNumber);

        // Admin approves -> active with 1-year validity
        Sanctum::actingAs($admin);
        $approved = $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/approve")
            ->assertOk()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.is_active', true);

        $expires = Carbon::parse($approved->json('data.expires_at'));
        $this->assertSame(2027, $expires->year);
        $this->assertSame(12, $expires->month);
    }

    public function test_online_checkout_auto_applies_five_percent_discount_for_active_pass_only(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'admin' => $admin, 'product' => $product] = $this->seedActors();

        // Non-VIP order pays full ₱400
        Sanctum::actingAs($customer);
        $fullOrder = $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertStatus(201);

        $this->assertEquals(400.0, (float) $fullOrder->json('data.total_amount'));
        $this->assertEquals(0.0, (float) $fullOrder->json('data.discount_amount'));

        // Grant Arbiter Pass
        Sanctum::actingAs($admin);
        $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);

        // VIP order gets 5% off entire order (₱400 - ₱20 = ₱380)
        Sanctum::actingAs($customer);
        $vipOrder = $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertStatus(201);

        $this->assertSame('arbiter_pass', $vipOrder->json('data.discount_type'));
        $this->assertEquals(20.0, (float) $vipOrder->json('data.discount_amount'));
        $this->assertEquals(380.0, (float) $vipOrder->json('data.total_amount'));
    }

    public function test_pos_lookup_discount_and_reissue_invalidates_old_qr(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin, 'product' => $product] = $this->seedActors();

        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);

        $passId = (int) $granted->json('data.id');
        $oldCode = (string) $granted->json('data.pass_number');

        Sanctum::actingAs($barista);
        $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$oldCode}")
            ->assertOk()
            ->assertJsonPath('data.discount_percent', 5);

        $posOrder = $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 500,
            'arbiter_pass_number' => $oldCode,
            'discount_type' => 'arbiter_pass',
            'discount_percent' => 50, // ignored — server enforces 5%
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertStatus(201);

        $this->assertEquals(20.0, (float) $posOrder->json('data.order.discount_amount'));
        $this->assertEquals(380.0, (float) $posOrder->json('data.order.total_amount'));

        // Reissue invalidates old QR code
        Sanctum::actingAs($admin);
        $reissued = $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/reissue")->assertOk();
        $newCode = (string) $reissued->json('data.pass_number');
        $this->assertNotSame($oldCode, $newCode);

        Sanctum::actingAs($barista);
        $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$oldCode}")->assertStatus(404);
        $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$newCode}")->assertOk();
    }

    public function test_birth_month_drink_redeems_once_and_birthday_is_locked_while_active(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 10, 6, 0, 0, 'UTC')); // December in Asia/Manila

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin] = $this->seedActors();
        $customer->customerProfile()->create(['birthday' => '1995-12-20']);

        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');

        // Active VIP cannot change birthday themselves
        Sanctum::actingAs($customer);
        $this->putJson('/api/v1/customer/profile', ['birthday' => '1995-01-20'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['birthday']);

        // Redeem once in birth month succeeds
        Sanctum::actingAs($barista);
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-birthday', ['pass_id' => $passId])
            ->assertOk()
            ->assertJsonStructure(['data' => ['claim_code', 'claimed_at']]);

        // Second redemption same year fails
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-birthday', ['pass_id' => $passId])
            ->assertStatus(422);

        // Next year outside birth month fails
        Carbon::setTestNow(Carbon::create(2027, 1, 10, 6, 0, 0, 'UTC'));
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-birthday', ['pass_id' => $passId])
            ->assertStatus(422);
    }

    public function test_vip_only_announcements_are_hidden_from_public_and_visible_to_active_vips(): void
    {
        ['customer' => $customer, 'admin' => $admin] = $this->seedActors();

        Announcement::create([
            'title' => 'Public Update',
            'content' => 'Open to everyone.',
            'category' => 'news',
            'audience' => 'public',
            'is_published' => true,
            'published_at' => now(),
            'created_by' => $admin->id,
        ]);

        Announcement::create([
            'title' => 'VIP Cupping Night',
            'content' => 'Exclusive to Arbiter Pass holders.',
            'category' => 'event',
            'audience' => 'vip_only',
            'is_published' => true,
            'published_at' => now(),
            'created_by' => $admin->id,
        ]);

        $this->getJson('/api/v1/announcements')
            ->assertOk()
            ->assertJsonCount(1, 'data.data')
            ->assertJsonPath('data.data.0.title', 'Public Update');

        // Non-VIP customer sees empty VIP list
        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/customer/arbiter-pass')
            ->assertOk()
            ->assertJsonCount(0, 'data.vip_announcements');

        // Grant VIP -> sees exclusive post
        Sanctum::actingAs($admin);
        $this->postJson('/api/v1/admin/arbiter-passes/grant', ['user_id' => $customer->id])
            ->assertStatus(201);

        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/customer/arbiter-pass')
            ->assertOk()
            ->assertJsonCount(1, 'data.vip_announcements')
            ->assertJsonPath('data.vip_announcements.0.title', 'VIP Cupping Night');
    }

    public function test_vip_identity_is_exposed_across_auth_loyalty_lookup_pos_receipt_and_queues(): void
    {
        Event::fake();
        Queue::fake();
        Carbon::setTestNow(Carbon::create(2026, 12, 10, 6, 0, 0, 'UTC')); // December in Asia/Manila

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin, 'product' => $product] = $this->seedActors();
        $customer->customerProfile()->create(['birthday' => '1994-12-22']);

        $kitchenRole = Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => 'web']);
        $useKds = Permission::firstOrCreate(['name' => 'use kitchen kds', 'guard_name' => 'web']);
        $kitchenRole->givePermissionTo($useKds);
        $kitchenUser = User::factory()->create();
        $kitchenUser->assignRole($kitchenRole);

        // Give barista queue access
        $useBaristaQueue = Permission::firstOrCreate(['name' => 'use barista queue', 'guard_name' => 'web']);
        Role::findByName('barista', 'web')->givePermissionTo($useBaristaQueue);

        // Grant active Arbiter Pass
        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passNumber = (string) $granted->json('data.pass_number');

        // 1. /api/v1/auth/user exposes vip summary with birth-month eligibility
        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/auth/user')
            ->assertOk()
            ->assertJsonPath('data.user.vip.is_active', true)
            ->assertJsonPath('data.user.vip.pass_number', $passNumber)
            ->assertJsonPath('data.user.vip.birth_month_eligible', true);

        // 2. Online order snapshots arbiter_pass_id, arbiter_pass_number & is_vip_order
        $onlineOrder = $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertStatus(201)
            ->assertJsonPath('data.is_vip_order', true)
            ->assertJsonPath('data.arbiter_pass_number', $passNumber)
            ->assertJsonPath('data.discount_type', 'arbiter_pass');

        $this->assertNotNull($onlineOrder->json('data.arbiter_pass_id'));

        // 3. Loyalty lookup auto-detects linked active Arbiter Pass
        $card = app(\App\Services\LoyaltyCardService::class)->getOrCreateActiveCard($customer);
        Sanctum::actingAs($barista);
        $this->getJson("/api/v1/barista/pos/loyalty/lookup?q={$card->card_number}")
            ->assertOk()
            ->assertJsonPath('data.arbiter_pass.pass.pass_number', $passNumber)
            ->assertJsonPath('data.arbiter_pass.pass.is_active', true)
            ->assertJsonPath('data.arbiter_pass.birthday_drink.eligible_now', true);

        // 4. POS order with only loyalty card + Senior discount still tags VIP snapshot on order & receipt
        $posSeniorOrder = $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 500,
            'loyalty_card_number' => $card->card_number,
            'discount_type' => 'senior',
            'discount_percent' => 20,
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])->assertStatus(201)
            ->assertJsonPath('data.order.is_vip_order', true)
            ->assertJsonPath('data.order.arbiter_pass_number', $passNumber)
            ->assertJsonPath('data.order.discount_type', 'senior')
            ->assertJsonPath('data.arbiter_pass.pass_number', $passNumber)
            ->assertJsonPath('data.arbiter_pass.discount_applied', false)
            ->assertJsonPath('data.arbiter_pass.birth_month_eligible', true);

        $this->assertEquals(160.0, (float) $posSeniorOrder->json('data.order.total_amount'));

        // 5. Barista queue surfaces VIP + birth-month cues
        $baristaQueue = $this->getJson('/api/v1/barista/orders/queue')->assertOk();
        $pending = $baristaQueue->json('data.pending_orders');
        $this->assertNotEmpty($pending);
        $this->assertTrue((bool) $pending[0]['is_vip_order']);
        $this->assertTrue((bool) ($pending[0]['user']['vip']['birth_month_eligible'] ?? false));

        // 6. Kitchen queue surfaces VIP order (create a food order)
        $foodCat = Category::factory()->create(['name' => 'Japanese Snacks', 'is_active' => true]);
        $foodProduct = Product::factory()->create([
            'category_id' => $foodCat->id,
            'name' => 'Takoyaki',
            'price' => 150,
            'is_available' => true,
            'stock_quantity' => 20,
        ]);
        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'items' => [['product_id' => $foodProduct->id, 'quantity' => 1]],
        ])->assertStatus(201);

        Sanctum::actingAs($kitchenUser);
        $kitchenQueue = $this->getJson('/api/v1/kitchen/orders/queue')->assertOk();
        $kitchenPending = $kitchenQueue->json('data.pending_orders');
        $this->assertNotEmpty($kitchenPending);
        $this->assertTrue((bool) $kitchenPending[0]['is_vip_order']);
    }

    public function test_admin_vip_filters_and_sales_analytics_vip_metrics(): void
    {
        Event::fake();
        Queue::fake();
        Carbon::setTestNow(Carbon::create(2026, 12, 20, 6, 0, 0, 'UTC'));

        ['customer' => $customer, 'admin' => $admin, 'product' => $product] = $this->seedActors();
        $nonVip = User::factory()->create();
        $nonVip->assignRole('customer');

        $adminRole = Role::findByName('admin', 'web');
        foreach (['view customers', 'view orders', 'manage orders', 'view analytics'] as $perm) {
            $adminRole->givePermissionTo(Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']));
        }

        // Grant VIP to customer
        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');
        $passNumber = (string) $granted->json('data.pass_number');

        // 1 VIP settled order (₱400 subtotal, ₱20 VIP discount, ₱380 total)
        Order::factory()->create([
            'user_id' => $customer->id,
            'arbiter_pass_id' => $passId,
            'arbiter_pass_number' => $passNumber,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 400,
            'discount_type' => 'arbiter_pass',
            'discount_amount' => 20,
            'total_amount' => 380,
            'created_at' => now(),
        ]);

        // 1 regular settled order (₱620 total)
        Order::factory()->create([
            'user_id' => $nonVip->id,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 620,
            'total_amount' => 620,
            'created_at' => now(),
        ]);

        Sanctum::actingAs($admin);

        // Admin Orders ?vip=1 returns only VIP order
        $vipOrdersRes = $this->getJson('/api/v1/admin/orders?vip=1')->assertOk();
        $this->assertCount(1, $vipOrdersRes->json('data.data'));
        $this->assertSame($passNumber, $vipOrdersRes->json('data.data.0.arbiter_pass_number'));

        // Admin Users includes vip summary for active pass holder
        $usersRes = $this->getJson('/api/v1/admin/users')->assertOk();
        $vipUserRow = collect($usersRes->json('data.data'))->firstWhere('id', $customer->id);
        $this->assertNotNull($vipUserRow);
        $this->assertTrue((bool) ($vipUserRow['vip']['is_active'] ?? false));
        $this->assertSame($passNumber, $vipUserRow['vip']['pass_number'] ?? null);

        // Sales Analytics returns accurate vip_analytics (₱380 / ₱1,000 = 38.0%)
        $this->getJson('/api/v1/admin/analytics/sales?days=30')
            ->assertOk()
            ->assertJsonPath('data.vip_analytics.active_vips', 1)
            ->assertJsonPath('data.vip_analytics.vip_orders', 1)
            ->assertJsonPath('data.vip_analytics.vip_revenue', 380)
            ->assertJsonPath('data.vip_analytics.vip_revenue_share', 38)
            ->assertJsonPath('data.vip_analytics.vip_discounts_granted', 20);
    }

    public function test_card_number_is_assigned_on_approval_preserved_on_reissue_and_searchable_in_pos(): void
    {
        Event::fake();
        Queue::fake();
        Carbon::setTestNow(Carbon::create(2026, 12, 31, 6, 0, 0, 'UTC')); // 2026-12-31 14:00 Asia/Manila

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin] = $this->seedActors();
        $secondCustomer = User::factory()->create();
        $secondCustomer->assignRole('customer');

        Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 5000,
            'total_amount' => 5000,
        ]);

        // Pending application has no card_number yet
        Sanctum::actingAs($customer);
        $apply = $this->postJson('/api/v1/customer/arbiter-pass/apply')
            ->assertStatus(201)
            ->assertJsonPath('data.pass.card_number', null);
        $passId = (int) $apply->json('data.pass.id');
        $originalPassNumber = (string) $apply->json('data.pass.pass_number');

        // Approving assigns ARB 2026 1231 0001
        Sanctum::actingAs($admin);
        $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/approve")
            ->assertOk()
            ->assertJsonPath('data.card_number', 'ARB 2026 1231 0001');

        // Second VIP gets sequential 0002
        $secondGrant = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $secondCustomer->id,
        ])->assertStatus(201)
            ->assertJsonPath('data.card_number', 'ARB 2026 1231 0002');
        $this->assertNotSame($originalPassNumber, $secondGrant->json('data.pass_number'));

        // Reissuing rotates pass_number (QR) while keeping card_number permanent
        $reissued = $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/reissue")
            ->assertOk()
            ->assertJsonPath('data.card_number', 'ARB 2026 1231 0001');
        $newPassNumber = (string) $reissued->json('data.pass_number');
        $this->assertNotSame($originalPassNumber, $newPassNumber);

        // POS lookup works by new pass_number and by card_number (with & without spaces)
        Sanctum::actingAs($barista);
        $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$newPassNumber}")
            ->assertOk()
            ->assertJsonPath('data.pass.card_number', 'ARB 2026 1231 0001');

        $this->getJson('/api/v1/barista/pos/arbiter-pass/lookup?code=' . urlencode('ARB 2026 1231 0001'))
            ->assertOk()
            ->assertJsonPath('data.pass.pass_number', $newPassNumber);

        $this->getJson('/api/v1/barista/pos/arbiter-pass/lookup?code=ARB202612310001')
            ->assertOk()
            ->assertJsonPath('data.pass.pass_number', $newPassNumber);

        // Old pass_number is invalidated
        $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$originalPassNumber}")
            ->assertStatus(404);
    }

    public function test_membership_fee_submission_approval_ledger_void_and_customer_perks_history(): void
    {
        Event::fake();
        Queue::fake();
        Carbon::setTestNow(Carbon::create(2027, 1, 2, 6, 0, 0, 'UTC')); // Jan 2027 in Asia/Manila

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin, 'product' => $product] = $this->seedActors();
        $customer->customerProfile()->create(['birthday' => '1995-01-15']);

        // Qualify with ₱5,000 settled spend
        Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 5000,
            'total_amount' => 5000,
        ]);

        // Public contact-info exposes membership fee defaults (₱300)
        $this->getJson('/api/v1/settings/contact-info')
            ->assertOk()
            ->assertJsonPath('data.arbiter_pass.membership_fee', 300)
            ->assertJsonPath('data.arbiter_pass.renewal_fee', 300)
            ->assertJsonPath('data.arbiter_pass.reissue_fee', 0);

        // Customer applies choosing GCash with reference number
        Sanctum::actingAs($customer);
        $apply = $this->postJson('/api/v1/customer/arbiter-pass/apply', [
            'payment_method' => 'gcash',
            'payment_reference' => 'GCASH-998877',
        ])->assertStatus(201)
            ->assertJsonPath('data.pass.status', 'pending')
            ->assertJsonPath('data.pass.application_payment_method', 'gcash')
            ->assertJsonPath('data.pass.application_payment_reference', 'GCASH-998877')
            ->assertJsonPath('data.pass.application_fee_amount', 300)
            ->assertJsonPath('data.pass.fee_status', 'submitted');

        $passId = (int) $apply->json('data.pass.id');

        // Admin approves and records ₱300 GCash fee
        Sanctum::actingAs($admin);
        $approved = $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/approve", [
            'fee_amount' => 300,
            'payment_method' => 'gcash',
            'payment_reference' => 'GCASH-998877',
        ])->assertOk()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.fee_status', 'paid')
            ->assertJsonPath('data.total_fees_paid', 300);

        $passNumber = (string) $approved->json('data.pass_number');

        // Admin renews (+₱300 cash)
        $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/renew", [
            'fee_amount' => 300,
            'payment_method' => 'cash',
        ])->assertOk()
            ->assertJsonPath('data.total_fees_paid', 600);

        // Admin records standalone reissue fee (₱150) and then voids it with a reason
        $reissuePayment = $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/payments", [
            'entry_type' => 'reissue',
            'amount' => 150,
            'payment_method' => 'cash',
            'notes' => 'Duplicate entry test',
        ])->assertStatus(201)
            ->assertJsonPath('data.amount', 150);

        $reissuePaymentId = (int) $reissuePayment->json('data.id');

        $this->postJson("/api/v1/admin/arbiter-passes/payments/{$reissuePaymentId}/void", [
            'reason' => 'Recorded in error',
            'status' => 'voided',
        ])->assertOk()
            ->assertJsonPath('data.status', 'voided');

        // Cannot void twice
        $this->postJson("/api/v1/admin/arbiter-passes/payments/{$reissuePaymentId}/void", [
            'reason' => 'Second void attempt',
        ])->assertStatus(422);

        // Completed VIP order discount (₱400 -> 5% = ₱20) + cancelled VIP order (excluded!)
        Order::factory()->create([
            'user_id' => $customer->id,
            'arbiter_pass_id' => $passId,
            'arbiter_pass_number' => $passNumber,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 400,
            'discount_type' => 'arbiter_pass',
            'discount_amount' => 20,
            'total_amount' => 380,
        ]);

        Order::factory()->create([
            'user_id' => $customer->id,
            'arbiter_pass_id' => $passId,
            'arbiter_pass_number' => $passNumber,
            'status' => 'cancelled',
            'payment_status' => 'pending',
            'subtotal' => 1000,
            'discount_type' => 'arbiter_pass',
            'discount_amount' => 50,
            'total_amount' => 950,
        ]);

        // Redeem birthday drink perk -> creates immutable perk redemption entry
        Sanctum::actingAs($barista);
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-birthday', [
            'pass_id' => $passId,
        ])->assertOk();

        // Admin ledger reflects accurate totals (voided entry & cancelled order excluded)
        Sanctum::actingAs($admin);
        $ledger = $this->getJson('/api/v1/admin/arbiter-passes/ledger?range=all')
            ->assertOk()
            ->assertJsonPath('data.kpis.fees_collected', 600)
            ->assertJsonPath('data.kpis.fees_paid_count', 2)
            ->assertJsonPath('data.kpis.voided_count', 1)
            ->assertJsonPath('data.kpis.fees_by_method.gcash', 300)
            ->assertJsonPath('data.kpis.fees_by_method.cash', 300)
            ->assertJsonPath('data.kpis.discounts_granted', 20)
            ->assertJsonPath('data.kpis.discounted_orders_count', 1)
            ->assertJsonPath('data.kpis.net_program_balance', 580)
            ->assertJsonPath('data.kpis.perks_redeemed_count', 1);

        $this->assertCount(3, $ledger->json('data.payments'));
        $this->assertCount(1, $ledger->json('data.discounts'));
        $this->assertCount(1, $ledger->json('data.perks'));

        // Customer perks_history shows savings, completed discounts only, perks, and fee receipts
        Sanctum::actingAs($customer);
        $overview = $this->getJson('/api/v1/customer/arbiter-pass')
            ->assertOk()
            ->assertJsonPath('data.perks_history.summary.total_saved', 20)
            ->assertJsonPath('data.perks_history.summary.discounted_orders_count', 1)
            ->assertJsonPath('data.perks_history.summary.perks_redeemed_count', 1)
            ->assertJsonPath('data.perks_history.summary.total_fees_paid', 600)
            ->assertJsonPath('data.perks_history.summary.paid_for_itself', false);

        $this->assertCount(1, $overview->json('data.perks_history.discounts'));
        $this->assertCount(1, $overview->json('data.perks_history.perks'));
        $this->assertCount(2, $overview->json('data.perks_history.payments'));
    }

    public function test_waived_approval_and_default_manual_grant_record_zero_fee_waiver(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'admin' => $admin] = $this->seedActors();
        $second = User::factory()->create();

        Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'completed',
            'payment_status' => 'paid',
            'subtotal' => 5000,
            'total_amount' => 5000,
        ]);

        Sanctum::actingAs($customer);
        $passId = (int) $this->postJson('/api/v1/customer/arbiter-pass/apply')
            ->assertStatus(201)
            ->assertJsonPath('data.pass.fee_status', 'counter_pending')
            ->json('data.pass.id');

        Sanctum::actingAs($admin);
        $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/approve", [
            'waive_fee' => true,
            'payment_notes' => 'VIP founding regular waiver',
        ])->assertOk()
            ->assertJsonPath('data.fee_status', 'waived')
            ->assertJsonPath('data.total_fees_paid', 0);

        $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $second->id,
            'notes' => 'Complimentary grant',
        ])->assertStatus(201)
            ->assertJsonPath('data.fee_status', 'waived')
            ->assertJsonPath('data.total_fees_paid', 0);

        $this->getJson('/api/v1/admin/arbiter-passes/ledger?range=all')
            ->assertOk()
            ->assertJsonPath('data.kpis.fees_collected', 0)
            ->assertJsonPath('data.kpis.waived_count', 2);
    }

    public function test_preloaded_monthly_perks_pos_voucher_time_window_and_challenge_flow(): void
    {
        Event::fake();
        Queue::fake();
        // Monday 10:00 AM Asia/Manila (02:00 UTC) -> Morning Rush active, Happy Hour inactive
        Carbon::setTestNow(Carbon::create(2027, 1, 4, 2, 0, 0, 'UTC'));

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin] = $this->seedActors();

        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');
        $passCode = (string) $granted->json('data.pass_number');

        // All 10 flyer perks are pre-loaded as active
        Sanctum::actingAs($customer);
        $overview = $this->getJson('/api/v1/customer/arbiter-pass')->assertOk();
        $this->assertCount(10, $overview->json('data.monthly_perks'));

        $perksByCode = collect($overview->json('data.monthly_perks'))->keyBy('code');
        $tripAdvisorId = (int) $perksByCode['tripadvisor-review']['id'];
        $morningRushId = (int) $perksByCode['morning-rush']['id'];
        $happyHourId = (int) $perksByCode['weekdays-happy-hour']['id'];
        $challengeId = (int) $perksByCode['buy-10-build-over-ice']['id'];

        $this->assertTrue((bool) $perksByCode['morning-rush']['is_window_active']);
        $this->assertFalse((bool) $perksByCode['weekdays-happy-hour']['is_window_active']);

        // Barista sees monthly_perks on POS lookup
        Sanctum::actingAs($barista);
        $lookup = $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$passCode}")->assertOk();
        $this->assertCount(10, $lookup->json('data.monthly_perks'));

        // One-time voucher redeems once (with ID verification + proof note) and rejects 2nd claim
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $tripAdvisorId,
            'verification_method' => 'valid_id',
            'notes' => 'TripAdvisor @coffee',
        ])->assertOk()
            ->assertJsonPath('data.perk.is_claimed', true);

        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $tripAdvisorId,
            'verification_method' => 'valid_id',
            'notes' => 'Second claim attempt',
        ])->assertStatus(422);

        // Time-window enforcement: Morning Rush succeeds at 10AM, Happy Hour fails at 10AM
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $morningRushId,
        ])->assertOk();

        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $happyHourId,
        ])->assertStatus(422);

        // Challenge perk: reject before 10, increment to 10/10, redeem (with Valid ID) and reset to 0
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $challengeId,
            'verification_method' => 'valid_id',
        ])->assertStatus(422);

        $this->postJson('/api/v1/barista/pos/arbiter-pass/progress-perk', [
            'pass_id' => $passId,
            'perk_id' => $challengeId,
            'delta' => 10,
        ])->assertOk()
            ->assertJsonPath('data.perk.current_count', 10)
            ->assertJsonPath('data.perk.can_redeem_now', true);

        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $challengeId,
            'verification_method' => 'valid_id',
        ])->assertOk()
            ->assertJsonPath('data.perk.current_count', 0)
            ->assertJsonPath('data.perk.completed_cycles', 1);

        // Redemptions show in Admin ledger and Customer perks_history (3 total)
        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/arbiter-passes/ledger?range=all')
            ->assertOk()
            ->assertJsonPath('data.kpis.perks_redeemed_count', 3);

        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/customer/arbiter-pass')
            ->assertOk()
            ->assertJsonPath('data.perks_history.summary.perks_redeemed_count', 3);
    }

    public function test_admin_perks_crud_and_delivery_vip_discount_toggle(): void
    {
        Event::fake();
        Queue::fake();

        ['customer' => $customer, 'admin' => $admin, 'product' => $product] = $this->seedActors();

        Sanctum::actingAs($admin);
        $created = $this->postJson('/api/v1/admin/arbiter-passes/perks', [
            'title' => 'Weekend Espresso Flight',
            'reward_text' => 'Free Biscotti',
            'perk_kind' => 'order_perk',
            'estimated_value' => 45,
        ])->assertStatus(201)
            ->assertJsonPath('data.is_active', true);

        $perkId = (int) $created->json('data.id');

        $this->putJson("/api/v1/admin/arbiter-passes/perks/{$perkId}", [
            'is_active' => false,
            'reward_text' => 'Free Chocolate Cookie',
        ])->assertOk()
            ->assertJsonPath('data.is_active', false)
            ->assertJsonPath('data.reward_text', 'Free Chocolate Cookie');

        $this->deleteJson("/api/v1/admin/arbiter-passes/perks/{$perkId}")->assertOk();

        // Grant VIP and verify delivery VIP discount default (allowed) vs disabled toggle
        $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);

        $address = \App\Models\Address::create([
            'user_id' => $customer->id,
            'type' => 'home',
            'street' => '123 Main St',
            'city' => 'Bongabong',
            'province' => 'Oriental Mindoro',
            'postal_code' => '5211',
            'country' => 'Philippines',
            'latitude' => 12.7517,
            'longitude' => 121.4825,
            'is_default' => true,
        ]);

        // Default: allowed on delivery (₱400 subtotal -> ₱20 discount)
        Sanctum::actingAs($customer);
        $deliveryAllowed = $this->postJson('/api/v1/orders', [
            'order_type' => 'delivery',
            'delivery_address_id' => $address->id,
            'payment_method' => 'cash',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertStatus(201);
        $this->assertEquals(20.0, (float) $deliveryAllowed->json('data.discount_amount'));

        // Disable delivery VIP discount via system config
        \App\Models\SystemConfig::setValue('arbiter_pass_config', json_encode([
            'spend_threshold' => 5000,
            'membership_fee' => 300,
            'renewal_fee' => 300,
            'reissue_fee' => 0,
            'discount_percent' => 5,
            'validity_months' => 12,
            'apply_discount_on_delivery' => false,
        ]));

        $deliveryBlocked = $this->postJson('/api/v1/orders', [
            'order_type' => 'delivery',
            'delivery_address_id' => $address->id,
            'payment_method' => 'cash',
            'items' => [['product_id' => $product->id, 'quantity' => 2]],
        ])->assertStatus(201);
        $this->assertEquals(0.0, (float) $deliveryBlocked->json('data.discount_amount'));
    }

    public function test_perk_security_otp_min_order_daily_cap_double_tap_and_admin_void(): void
    {
        Event::fake();
        Queue::fake();
        // Monday 10:00 AM Manila (02:00 UTC)
        Carbon::setTestNow(Carbon::create(2027, 1, 4, 2, 0, 0, 'UTC'));

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin] = $this->seedActors();

        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');
        $passCode = (string) $granted->json('data.pass_number');

        Sanctum::actingAs($customer);
        $perks = collect($this->getJson('/api/v1/customer/arbiter-pass')->assertOk()->json('data.monthly_perks'))
            ->keyBy('code');
        $freeMatchaId = (int) $perks['min-800-free-matcha']['id'];
        $morningRushId = (int) $perks['morning-rush']['id'];
        $googleReviewId = (int) $perks['google-review']['id'];
        $challengeId = (int) $perks['buy-10-build-over-ice']['id'];

        // Generate single-use 4-digit Counter OTP
        $otpRes = $this->postJson('/api/v1/customer/arbiter-pass/counter-otp')
            ->assertOk()
            ->assertJsonPath('data.ttl_seconds', 120);
        $otp = (string) $otpRes->json('data.otp');
        $this->assertMatchesRegularExpression('/^\d{4}$/', $otp);

        Sanctum::actingAs($barista);

        // Wrong OTP rejected
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $freeMatchaId,
            'verification_method' => 'otp',
            'counter_otp' => '9999' === $otp ? '0000' : '9999',
            'ticket_subtotal' => 900,
        ])->assertStatus(422);

        // Below ₱800 minimum rejected even with valid OTP
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $freeMatchaId,
            'verification_method' => 'otp',
            'counter_otp' => $otp,
            'ticket_subtotal' => 300,
        ])->assertStatus(422);

        // Valid OTP + ticket >= ₱800 succeeds and consumes OTP (single-use)
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $freeMatchaId,
            'verification_method' => 'otp',
            'counter_otp' => $otp,
            'ticket_subtotal' => 850,
        ])->assertOk()
            ->assertJsonPath('data.redemption.verification_method', 'otp');

        // Advance past 60s lock and verify OTP cannot be reused
        Carbon::setTestNow(Carbon::now()->addSeconds(65));
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $freeMatchaId,
            'verification_method' => 'otp',
            'counter_otp' => $otp,
            'ticket_subtotal' => 850,
        ])->assertStatus(422);

        // Daily cap (1/day) blocks 2nd Morning Rush claim same day
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $morningRushId,
        ])->assertOk();

        Carbon::setTestNow(Carbon::now()->addSeconds(65));
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $morningRushId,
        ])->assertStatus(422);

        // 60-second double-tap lock on Challenge +1
        $this->postJson('/api/v1/barista/pos/arbiter-pass/progress-perk', [
            'pass_id' => $passId,
            'perk_id' => $challengeId,
            'delta' => 1,
        ])->assertOk();

        $this->postJson('/api/v1/barista/pos/arbiter-pass/progress-perk', [
            'pass_id' => $passId,
            'perk_id' => $challengeId,
            'delta' => 1,
        ])->assertStatus(422);

        Carbon::setTestNow(Carbon::now()->addSeconds(65));
        $this->postJson('/api/v1/barista/pos/arbiter-pass/progress-perk', [
            'pass_id' => $passId,
            'perk_id' => $challengeId,
            'delta' => 1,
        ])->assertOk()
            ->assertJsonPath('data.perk.current_count', 2);

        // Proof note required on Google Review voucher
        $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $googleReviewId,
            'verification_method' => 'valid_id',
        ])->assertStatus(422);

        $googleRedeem = $this->postJson('/api/v1/barista/pos/arbiter-pass/redeem-perk', [
            'pass_id' => $passId,
            'perk_id' => $googleReviewId,
            'verification_method' => 'valid_id',
            'notes' => 'Google review verified',
        ])->assertOk();

        $redemptionId = (int) $googleRedeem->json('data.redemption.id');

        // Admin voids redemption -> restores 1× voucher & drops KPI count from 3 to 2
        Sanctum::actingAs($admin);
        $this->postJson("/api/v1/admin/arbiter-passes/perks/redemptions/{$redemptionId}/void", [
            'reason' => 'Staff tapped wrong voucher',
        ])->assertOk()
            ->assertJsonPath('data.status', 'voided');

        // Cannot void twice
        $this->postJson("/api/v1/admin/arbiter-passes/perks/redemptions/{$redemptionId}/void", [
            'reason' => 'Double void attempt',
        ])->assertStatus(422);

        $this->getJson('/api/v1/admin/arbiter-passes/ledger?range=all')
            ->assertOk()
            ->assertJsonPath('data.kpis.perks_redeemed_count', 2);

        // Voucher is claimable again on POS lookup
        Sanctum::actingAs($barista);
        $refreshed = collect(
            $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$passCode}")
                ->assertOk()
                ->json('data.monthly_perks')
        )->keyBy('code');

        $this->assertFalse((bool) $refreshed['google-review']['is_claimed']);
        $this->assertTrue((bool) $refreshed['morning-rush']['daily_limit_reached']);
    }

    public function test_stacked_peso_perk_discount_category_scoping_and_order_void_reversal(): void
    {
        Event::fake();
        Queue::fake();
        // Monday 10:00 AM Asia/Manila (02:00 UTC) -> Morning Rush active
        Carbon::setTestNow(Carbon::create(2027, 1, 4, 2, 0, 0, 'UTC'));

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin, 'product' => $coffeeProduct] = $this->seedActors();
        $coffeeCatId = (int) $coffeeProduct->category_id;

        $riceBowlCat = \App\Models\Category::create([
            'name' => 'Japanese Rice Bowls',
            'is_active' => true,
            'sort_order' => 2,
        ]);
        $riceBowlProduct = \App\Models\Product::create([
            'category_id' => $riceBowlCat->id,
            'name' => 'Gyudon Beef Bowl',
            'description' => 'Savory beef rice bowl',
            'price' => 250,
            'is_available' => true,
            'stock_quantity' => 50,
        ]);

        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');
        $passCode = (string) $granted->json('data.pass_number');

        $perksList = collect(
            $this->getJson('/api/v1/admin/arbiter-passes/perks')->assertOk()->json('data')
        )->keyBy('code');
        $morningRushId = (int) $perksList['morning-rush']['id'];
        $googleReviewId = (int) $perksList['google-review']['id'];

        // Admin configures Morning Rush (-₱10 on coffee category) & Google Review (-₱10 on rice bowl category)
        $this->putJson("/api/v1/admin/arbiter-passes/perks/{$morningRushId}", [
            'discount_amount' => 10,
            'applicable_category_ids' => [$coffeeCatId],
        ])->assertOk()
            ->assertJsonPath('data.discount_amount', 10)
            ->assertJsonPath('data.applicable_category_ids.0', $coffeeCatId);

        $this->putJson("/api/v1/admin/arbiter-passes/perks/{$googleReviewId}", [
            'discount_amount' => 10,
            'applicable_category_ids' => [$riceBowlCat->id],
        ])->assertOk()
            ->assertJsonPath('data.discount_amount', 10)
            ->assertJsonPath('data.applicable_category_ids.0', $riceBowlCat->id);

        // POS rejects Morning Rush when ticket only contains Rice Bowl (wrong category)
        Sanctum::actingAs($barista);
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 300,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $riceBowlProduct->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [['perk_id' => $morningRushId]],
        ])->assertStatus(422);

        // POS rejects combining Arbiter Pass perk with Senior discount
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 300,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'senior',
            'items' => [['product_id' => $coffeeProduct->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [['perk_id' => $morningRushId]],
        ])->assertStatus(422);

        // Valid stacked checkout: ₱200 coffee + 5% VIP (₱10) + Morning Rush (₱10) = ₱180 total
        $stackedRes = $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 200,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $coffeeProduct->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [['perk_id' => $morningRushId]],
        ])->assertStatus(201);

        $this->assertEquals(200.0, (float) $stackedRes->json('data.order.subtotal'));
        $this->assertEquals(20.0, (float) $stackedRes->json('data.order.discount_amount'));
        $this->assertEquals(10.0, (float) $stackedRes->json('data.order.perk_discount_amount'));
        $this->assertEquals(180.0, (float) $stackedRes->json('data.order.total_amount'));
        $this->assertEquals(10.0, (float) $stackedRes->json('data.arbiter_pass.vip_discount_amount'));
        $this->assertEquals(10.0, (float) $stackedRes->json('data.arbiter_pass.perk_discount_amount'));
        $this->assertCount(1, $stackedRes->json('data.arbiter_pass.applied_perks'));

        $firstOrderId = (int) $stackedRes->json('data.order.id');
        $this->assertDatabaseHas('arbiter_pass_perk_redemptions', [
            'arbiter_pass_id' => $passId,
            'perk_id' => $morningRushId,
            'order_id' => $firstOrderId,
            'status' => 'redeemed',
        ]);

        // Daily cap (1/day) blocks re-applying Morning Rush on a second order same day
        Carbon::setTestNow(Carbon::now()->addSeconds(65));
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 200,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $coffeeProduct->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [['perk_id' => $morningRushId]],
        ])->assertStatus(422);

        // OTP-gated Google Review (-₱10 on Rice Bowls): bad OTP fails cleanly without creating an order
        Sanctum::actingAs($customer);
        $otp = (string) $this->postJson('/api/v1/customer/arbiter-pass/counter-otp')->assertOk()->json('data.otp');
        $ordersBefore = Order::count();

        Sanctum::actingAs($barista);
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 300,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $riceBowlProduct->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [[
                'perk_id' => $googleReviewId,
                'verification_method' => 'otp',
                'counter_otp' => $otp === '9999' ? '0000' : '9999',
                'notes' => 'Google review check',
            ]],
        ])->assertStatus(422);
        $this->assertSame($ordersBefore, Order::count());

        // Valid OTP + proof note succeeds: ₱250 - 5% (₱12.50) - ₱10 = ₱227.50
        $googleOrderRes = $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 300,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $riceBowlProduct->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [[
                'perk_id' => $googleReviewId,
                'verification_method' => 'otp',
                'counter_otp' => $otp,
                'notes' => 'Google review verified',
            ]],
        ])->assertStatus(201);
        $googleOrderId = (int) $googleOrderRes->json('data.order.id');
        $this->assertEquals(227.5, (float) $googleOrderRes->json('data.order.total_amount'));

        // Voiding the POS order automatically reverses the linked 1× voucher redemption
        $this->postJson("/api/v1/barista/pos/orders/{$googleOrderId}/void", [
            'reason' => 'Customer cancelled order',
        ])->assertOk();

        $this->assertDatabaseHas('arbiter_pass_perk_redemptions', [
            'order_id' => $googleOrderId,
            'perk_id' => $googleReviewId,
            'status' => 'voided',
        ]);

        $refreshed = collect(
            $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$passCode}")
                ->assertOk()
                ->json('data.monthly_perks')
        )->keyBy('code');
        $this->assertFalse((bool) $refreshed['google-review']['is_claimed']);
    }

    public function test_free_item_perk_and_birthday_drink_pos_order_stock_and_void_reversal(): void
    {
        Event::fake();
        Queue::fake();
        // Member born in January; set clock to Jan 4, 2027 10:00 AM Manila (02:00 UTC)
        Carbon::setTestNow(Carbon::create(2027, 1, 4, 2, 0, 0, 'UTC'));

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin, 'product' => $paidItem] = $this->seedActors();
        $paidItem->update(['price' => 400, 'stock_quantity' => 50]);

        $customer->customerProfile()->updateOrCreate(
            ['user_id' => $customer->id],
            ['birthday' => '1995-01-15']
        );

        $matcha = \App\Models\Product::create([
            'category_id' => $paidItem->category_id,
            'name' => 'Matcha Latte',
            'description' => 'Ceremonial matcha latte',
            'price' => 160,
            'is_available' => true,
            'stock_quantity' => 20,
        ]);

        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');
        $passCode = (string) $granted->json('data.pass_number');

        $perks = collect(
            $this->getJson('/api/v1/admin/arbiter-passes/perks')->assertOk()->json('data')
        )->keyBy('code');
        $freeMatchaId = (int) $perks['min-800-free-matcha']['id'];

        $this->putJson("/api/v1/admin/arbiter-passes/perks/{$freeMatchaId}", [
            'is_free_item' => true,
            'reward_product_id' => $matcha->id,
            'reward_quantity' => 1,
            'min_order_amount' => 800,
            'verification_mode' => 'otp_or_id',
        ])->assertOk()
            ->assertJsonPath('data.is_free_item', true)
            ->assertJsonPath('data.reward_product_id', $matcha->id)
            ->assertJsonPath('data.reward_quantity', 1);

        // Customer generates 4-digit Counter OTP
        Sanctum::actingAs($customer);
        $otp = (string) $this->postJson('/api/v1/customer/arbiter-pass/counter-otp')->assertOk()->json('data.otp');

        // 1. Combined paid + free POS order: 2× ₱400 = ₱800 - 5% (₱40) = ₱760 + FREE Matcha Latte (₱0.00)
        Sanctum::actingAs($barista);
        $comboRes = $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 800,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $paidItem->id, 'quantity' => 2]],
            'arbiter_pass_free_items' => [[
                'perk_id' => $freeMatchaId,
                'verification_method' => 'otp',
                'counter_otp' => $otp,
            ]],
        ])->assertStatus(201);

        $comboOrderId = (int) $comboRes->json('data.order.id');
        $this->assertEquals(800.0, (float) $comboRes->json('data.order.subtotal'));
        $this->assertEquals(40.0, (float) $comboRes->json('data.order.discount_amount'));
        $this->assertEquals(760.0, (float) $comboRes->json('data.order.total_amount'));
        $this->assertCount(1, $comboRes->json('data.arbiter_pass.free_items'));
        $this->assertEquals(160.0, (float) $comboRes->json('data.arbiter_pass.free_items.0.comp_value'));

        $this->assertDatabaseHas('order_items', [
            'order_id' => $comboOrderId,
            'product_id' => $matcha->id,
            'quantity' => 1,
            'unit_price' => 0.00,
        ]);
        $this->assertDatabaseHas('arbiter_pass_perk_redemptions', [
            'arbiter_pass_id' => $passId,
            'perk_id' => $freeMatchaId,
            'order_id' => $comboOrderId,
            'estimated_value' => 160.00,
            'status' => 'redeemed',
        ]);
        $this->assertSame(19, (int) $matcha->fresh()->stock_quantity);

        // 2. Standalone ₱0.00 Birth-Month Free Drink checkout (no paid items)
        $bdayRes = $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'take-out',
            'payment_method' => 'cash',
            'arbiter_pass_number' => $passCode,
            'items' => [],
            'birthday_drink' => ['product_id' => $matcha->id],
        ])->assertStatus(201);

        $bdayOrderId = (int) $bdayRes->json('data.order.id');
        $this->assertEquals(0.0, (float) $bdayRes->json('data.order.subtotal'));
        $this->assertEquals(0.0, (float) $bdayRes->json('data.order.total_amount'));
        $this->assertSame('paid', $bdayRes->json('data.order.payment_status'));
        $this->assertSame(18, (int) $matcha->fresh()->stock_quantity);

        $this->assertDatabaseHas('order_items', [
            'order_id' => $bdayOrderId,
            'product_id' => $matcha->id,
            'quantity' => 1,
            'unit_price' => 0.00,
        ]);
        $this->assertDatabaseHas('arbiter_pass_perk_redemptions', [
            'arbiter_pass_id' => $passId,
            'perk_type' => 'birthday_drink',
            'order_id' => $bdayOrderId,
            'estimated_value' => 160.00,
            'status' => 'redeemed',
        ]);

        // 3. Voiding standalone birthday order restores stock AND birthday drink eligibility
        $this->postJson("/api/v1/barista/pos/orders/{$bdayOrderId}/void", [
            'reason' => 'Member requested later date',
        ])->assertOk();

        $this->assertSame(19, (int) $matcha->fresh()->stock_quantity);
        $this->assertDatabaseHas('arbiter_pass_perk_redemptions', [
            'order_id' => $bdayOrderId,
            'perk_type' => 'birthday_drink',
            'status' => 'voided',
        ]);

        $lookup = $this->getJson("/api/v1/barista/pos/arbiter-pass/lookup?code={$passCode}")->assertOk();
        $this->assertTrue((bool) $lookup->json('data.birthday_drink.eligible_now'));
    }

    public function test_early_renewal_request_flow_and_non_double_counted_ledger_kpis(): void
    {
        Event::fake();
        Queue::fake();
        // Monday 10:00 AM Asia/Manila (02:00 UTC) -> Morning Rush active
        Carbon::setTestNow(Carbon::create(2027, 1, 4, 2, 0, 0, 'UTC'));

        ['customer' => $customer, 'barista' => $barista, 'admin' => $admin, 'product' => $coffee] = $this->seedActors();
        $coffee->update(['price' => 200, 'stock_quantity' => 50]);

        $matcha = \App\Models\Product::create([
            'category_id' => $coffee->category_id,
            'name' => 'Matcha Latte',
            'description' => 'Ceremonial matcha',
            'price' => 160,
            'is_available' => true,
            'stock_quantity' => 20,
        ]);

        // Grant pass with ₱300 initial fee collected
        Sanctum::actingAs($admin);
        $granted = $this->postJson('/api/v1/admin/arbiter-passes/grant', [
            'user_id' => $customer->id,
            'payment_method' => 'cash',
            'fee_amount' => 300,
        ])->assertStatus(201);
        $passId = (int) $granted->json('data.id');
        $passCode = (string) $granted->json('data.pass_number');

        // 1. Pass with >30 days remaining rejects early renewal request (422)
        Sanctum::actingAs($customer);
        $this->postJson('/api/v1/customer/arbiter-pass/renew-request', [
            'payment_method' => 'gcash',
            'payment_reference' => 'GCASH-TOO-EARLY',
        ])->assertStatus(422);

        // 2. Move expiry to 15 days out -> eligible for early renewal with NO interruption
        \App\Models\ArbiterPass::where('id', $passId)->update([
            'expires_at' => now()->addDays(15),
        ]);

        $this->getJson('/api/v1/customer/arbiter-pass')
            ->assertOk()
            ->assertJsonPath('data.pass.renewal_eligible', true);

        $this->postJson('/api/v1/customer/arbiter-pass/renew-request', [
            'payment_method' => 'gcash',
            'payment_reference' => 'GCASH-REN-991',
        ])->assertOk()
            ->assertJsonPath('data.pass.status', 'active')
            ->assertJsonPath('data.pass.is_active', true)
            ->assertJsonPath('data.pass.renewal_payment_method', 'gcash')
            ->assertJsonPath('data.pass.renewal_payment_reference', 'GCASH-REN-991');

        // Admin index shows renewal_requested count and batch-loaded stats
        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/arbiter-passes')
            ->assertOk()
            ->assertJsonPath('data.summary.renewal_requested', 1)
            ->assertJsonPath('data.items.0.renewal_payment_reference', 'GCASH-REN-991')
            ->assertJsonPath('data.items.0.total_fees_paid', 300);

        // Admin renews without overriding payment args -> picks up GCASH-REN-991 & clears request
        $renewed = $this->postJson("/api/v1/admin/arbiter-passes/{$passId}/renew")
            ->assertOk()
            ->assertJsonPath('data.renewal_requested_at', null)
            ->assertJsonPath('data.renewal_payment_reference', null)
            ->assertJsonPath('data.total_fees_paid', 600);
        $this->assertTrue(Carbon::parse($renewed->json('data.expires_at'))->gt(now()->addMonths(11)));

        // 3. Configure Morning Rush (-₱10 cash off) + Free Matcha Latte (₱160 comp value)
        $perks = collect($this->getJson('/api/v1/admin/arbiter-passes/perks')->assertOk()->json('data'))
            ->keyBy('code');
        $morningRushId = (int) $perks['morning-rush']['id'];
        $freeMatchaId = (int) $perks['min-800-free-matcha']['id'];

        $this->putJson("/api/v1/admin/arbiter-passes/perks/{$morningRushId}", [
            'discount_amount' => 10,
            'is_free_item' => false,
            'applicable_category_ids' => [$coffee->category_id],
        ])->assertOk();

        $this->putJson("/api/v1/admin/arbiter-passes/perks/{$freeMatchaId}", [
            'is_free_item' => true,
            'reward_product_id' => $matcha->id,
            'reward_quantity' => 1,
            'min_order_amount' => 0,
            'verification_mode' => 'none',
        ])->assertOk();

        // POS checkout: ₱200 coffee -> 5% VIP (₱10) + Morning Rush (-₱10) = ₱20 discount + FREE Matcha (₱160 comp)
        Sanctum::actingAs($barista);
        $this->postJson('/api/v1/barista/pos/orders', [
            'order_type' => 'dine-in',
            'payment_method' => 'cash',
            'amount_tendered' => 200,
            'arbiter_pass_number' => $passCode,
            'discount_type' => 'arbiter_pass',
            'items' => [['product_id' => $coffee->id, 'quantity' => 1]],
            'arbiter_pass_perks' => [['perk_id' => $morningRushId]],
            'arbiter_pass_free_items' => [['perk_id' => $freeMatchaId]],
        ])->assertStatus(201);

        // Verify ZERO double-counting in Admin KPIs:
        // fees_collected = 600, discounts_granted = 20 (10 VIP + 10 Morning Rush),
        // comp_perks_value / perks_estimated_value = 160 (Matcha ONLY, NOT 170!),
        // net_program_balance = 600 - 20 - 160 = 420
        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/arbiter-passes/ledger?range=all')
            ->assertOk()
            ->assertJsonPath('data.kpis.fees_collected', 600)
            ->assertJsonPath('data.kpis.discounts_granted', 20)
            ->assertJsonPath('data.kpis.perks_redeemed_count', 2)
            ->assertJsonPath('data.kpis.perks_estimated_value', 160)
            ->assertJsonPath('data.kpis.comp_perks_value', 160)
            ->assertJsonPath('data.kpis.net_program_balance', 420);
    }
}
