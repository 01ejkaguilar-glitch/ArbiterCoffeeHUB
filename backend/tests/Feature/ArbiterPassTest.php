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
}
