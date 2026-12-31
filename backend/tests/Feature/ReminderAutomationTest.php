<?php

namespace Tests\Feature;

use App\Models\ArbiterPass;
use App\Models\Attendance;
use App\Models\CoffeeBean;
use App\Models\CustomerProfile;
use App\Models\DailyFeaturedOrigin;
use App\Models\Employee;
use App\Models\InventoryItem;
use App\Models\LoyaltyCard;
use App\Models\Order;
use App\Models\ReminderDispatch;
use App\Models\Shift;
use App\Models\Task;
use App\Models\User;
use App\Notifications\OrderStatusNotification;
use App\Services\LoyaltyCardService;
use App\Services\OrderAlertService;
use App\Services\ReminderService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ReminderAutomationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['customer', 'barista', 'kitchen-staff', 'workforce-manager', 'admin', 'super-admin'] as $roleName) {
            Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        }

        $manageSettings = Permission::firstOrCreate(['name' => 'manage settings', 'guard_name' => 'web']);
        Role::findByName('admin', 'web')->givePermissionTo($manageSettings);
        Role::findByName('super-admin', 'web')->givePermissionTo($manageSettings);
    }

    public function test_loyalty_stamp_and_5th_10th_milestones_send_notifications_and_respect_opt_out(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $loyalty = app(LoyaltyCardService::class);
        $card = $loyalty->getOrCreateActiveCard($customer, true);

        // Award stamps 1..10 directly through LoyaltyCardService
        for ($i = 1; $i <= 10; $i++) {
            $order = Order::create([
                'user_id' => $customer->id,
                'order_number' => "ORD-ST-{$i}",
                'order_type' => 'dine-in',
                'status' => 'completed',
                'payment_status' => 'paid',
                'payment_method' => 'cash',
                'subtotal' => 650,
                'delivery_fee' => 0,
                'total_amount' => 650,
            ]);
            $loyalty->awardStampForOrder($order);
        }

        $titles = $customer->fresh()->notifications()->pluck('data')->map(fn ($d) => $d['title'])->all();
        $this->assertTrue(collect($titles)->contains(fn ($t) => str_contains($t, 'Loyalty Stamp Earned (1/10)')));
        $this->assertTrue(collect($titles)->contains('Free Japanese Snack Unlocked!'));
        $this->assertTrue(collect($titles)->contains('Free Coffee Unlocked!'));

        // Opt out of loyalty & VIP alerts
        $optedOut = User::factory()->create();
        $optedOut->assignRole('customer');
        app(OrderAlertService::class)->updatePreferencesForUser($optedOut, ['loyalty_and_vip' => false]);

        $order2 = Order::create([
            'user_id' => $optedOut->id,
            'order_number' => 'ORD-OPTOUT-1',
            'order_type' => 'take-out',
            'status' => 'completed',
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'subtotal' => 700,
            'delivery_fee' => 0,
            'total_amount' => 700,
        ]);
        $loyalty->awardStampForOrder($order2);

        $this->assertSame(0, $optedOut->fresh()->notifications()->count());
        $this->assertSame(10, $card->fresh()->stamps_count);
    }

    public function test_vip_qualification_and_birthday_nudge_fire_once_on_completed_orders(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        // Two settled orders totaling >= 5000 with no birthday set
        Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-VIPQ-1',
            'order_type' => 'dine-in',
            'status' => 'completed',
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'subtotal' => 2600,
            'delivery_fee' => 0,
            'total_amount' => 2600,
        ]);

        Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-VIPQ-2',
            'order_type' => 'dine-in',
            'status' => 'completed',
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'subtotal' => 2600,
            'delivery_fee' => 0,
            'total_amount' => 2600,
        ]);

        // Third order must NOT duplicate either alert
        Order::create([
            'user_id' => $customer->id,
            'order_number' => 'ORD-VIPQ-3',
            'order_type' => 'dine-in',
            'status' => 'completed',
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'subtotal' => 1000,
            'delivery_fee' => 0,
            'total_amount' => 1000,
        ]);

        $this->assertSame(1, ReminderDispatch::where('reminder_key', "vip_qualified:user_{$customer->id}")->count());
        $this->assertSame(1, ReminderDispatch::where('reminder_key', "profile_birthday_nudge:user_{$customer->id}")->count());

        $titles = $customer->fresh()->notifications()->pluck('data')->map(fn ($d) => $d['title'])->all();
        $this->assertContains('Arbiter Pass VIP Unlocked!', $titles);
        $this->assertContains('Add Your Birthday for Treats', $titles);
    }

    public function test_low_stock_notification_persists_and_deduplicates_per_day(): void
    {
        $manager = User::factory()->create();
        $manager->assignRole('workforce-manager');

        $item = InventoryItem::create([
            'name' => 'Oat Milk',
            'type' => 'bar',
            'quantity' => 3,
            'unit' => 'carton',
            'reorder_level' => 5,
        ]);

        $service = app(ReminderService::class);
        $now = Carbon::parse('2026-12-31 10:00:00', 'Asia/Manila');

        $this->assertSame(1, $service->notifyLowStock($item, $now));
        $this->assertSame(0, $service->notifyLowStock($item, $now));
        $this->assertSame(1, $manager->fresh()->notifications()->count());
    }

    public function test_order_ready_notification_uses_delivery_wording_for_delivery_orders(): void
    {
        $customer = User::factory()->create();

        $deliveryOrder = new Order([
            'order_number' => 'ORD-DEL-1',
            'order_type' => 'delivery',
            'status' => 'ready',
            'total_amount' => 320,
        ]);
        $deliveryOrder->id = 101;

        $pickupOrder = new Order([
            'order_number' => 'ORD-PIC-1',
            'order_type' => 'take-out',
            'status' => 'ready',
            'total_amount' => 320,
        ]);
        $pickupOrder->id = 102;

        $deliveryNotif = (new OrderStatusNotification($deliveryOrder, 'order_ready'))->toDatabase($customer);
        $pickupNotif = (new OrderStatusNotification($pickupOrder, 'order_ready'))->toDatabase($customer);

        $this->assertStringContainsString('delivery', strtolower($deliveryNotif['message']));
        $this->assertStringContainsString('pickup', strtolower($pickupNotif['message']));
    }

    public function test_scheduled_reminders_dispatch_all_categories_and_are_idempotent(): void
    {
        $now = Carbon::parse('2026-12-31 09:00:00', 'Asia/Manila');
        $today = $now->toDateString();

        // 1. VIP birth-month + expiring in 5 days
        $vipUser = User::factory()->create();
        $vipUser->assignRole('customer');
        CustomerProfile::create(['user_id' => $vipUser->id, 'birthday' => '1995-12-15']);
        ArbiterPass::create([
            'user_id' => $vipUser->id,
            'pass_number' => 'ARB-PASS-TEST0001',
            'status' => ArbiterPass::STATUS_ACTIVE,
            'expires_at' => $now->copy()->addDays(5),
        ]);

        // 2. Loyalty card expiring in 2 days with unclaimed starter
        $loyaltyUser = User::factory()->create();
        $loyaltyUser->assignRole('customer');
        LoyaltyCard::create([
            'user_id' => $loyaltyUser->id,
            'card_number' => 'LC-TEST-0001',
            'status' => 'active',
            'stamps_count' => 6,
            'issued_at' => $now->copy()->subMonths(6),
            'expires_at' => $now->copy()->addDays(2),
        ]);

        // 3. Featured origins: 1 opted-in, 1 default (opted-out)
        $optedInOrigin = User::factory()->create();
        $optedInOrigin->assignRole('customer');
        app(OrderAlertService::class)->updatePreferencesForUser($optedInOrigin, ['featured_origins' => true]);

        $defaultOriginUser = User::factory()->create();
        $defaultOriginUser->assignRole('customer');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $bean = CoffeeBean::create([
            'name' => 'Ethiopian Yirgacheffe',
            'origin_country' => 'Ethiopia',
            'is_featured' => true,
        ]);
        DailyFeaturedOrigin::create([
            'coffee_bean_id' => $bean->id,
            'feature_date' => $today,
            'is_active' => true,
            'created_by' => $admin->id,
        ]);

        // 4. Staff shift pre-start (09:20) + missed clock-in (08:30) + forgot clock-out (ended 08:15) + due task
        $staffUser = User::factory()->create();
        $staffUser->assignRole('barista');
        $employee = Employee::create([
            'user_id' => $staffUser->id,
            'employee_number' => 'EMP-REM-01',
            'position' => 'Barista',
            'department' => 'Bar',
            'hire_date' => '2026-01-01',
            'salary' => 15000,
            'status' => 'active',
        ]);

        // Shift starting in 20 minutes
        Shift::create([
            'employee_id' => $employee->id,
            'date' => $today,
            'start_time' => $today . ' 09:20:00',
            'end_time' => $today . ' 17:00:00',
            'status' => 'scheduled',
        ]);

        // Shift started 30 min ago with no clock-in
        Shift::create([
            'employee_id' => $employee->id,
            'date' => $today,
            'start_time' => $today . ' 08:30:00',
            'end_time' => $today . ' 16:00:00',
            'status' => 'scheduled',
        ]);

        // Forgot clock-out employee
        $lateStaff = User::factory()->create();
        $lateStaff->assignRole('barista');
        $lateEmp = Employee::create([
            'user_id' => $lateStaff->id,
            'employee_number' => 'EMP-REM-02',
            'position' => 'Barista',
            'department' => 'Bar',
            'hire_date' => '2026-01-01',
            'salary' => 15000,
            'status' => 'active',
        ]);
        Shift::create([
            'employee_id' => $lateEmp->id,
            'date' => $today,
            'start_time' => $today . ' 04:00:00',
            'end_time' => $today . ' 08:15:00',
            'status' => 'scheduled',
        ]);
        Attendance::create([
            'employee_id' => $lateEmp->id,
            'date' => $today,
            'clock_in' => Carbon::parse($today . ' 04:00:00', 'Asia/Manila'),
            'status' => 'present',
        ]);

        // Due task
        Task::create([
            'title' => 'Calibrate grinder',
            'assigned_to' => $employee->id,
            'assigned_by' => $admin->id,
            'priority' => 'high',
            'status' => 'pending',
            'due_date' => $now->copy()->endOfDay(),
        ]);

        // 5. Low stock item for morning digest
        InventoryItem::create([
            'name' => 'Whole Milk',
            'type' => 'bar',
            'quantity' => 1,
            'unit' => 'liter',
            'reorder_level' => 4,
        ]);

        // 6. Unattended pending GCash online order (15 mins old)
        $orderCustomer = User::factory()->create();
        $pendingOrder = Order::create([
            'user_id' => $orderCustomer->id,
            'order_number' => 'ORD-ESC-1',
            'order_type' => 'delivery',
            'status' => 'pending',
            'payment_status' => 'pending',
            'payment_method' => 'gcash',
            'subtotal' => 250,
            'delivery_fee' => 50,
            'total_amount' => 300,
        ]);
        $pendingOrder->created_at = $now->copy()->subMinutes(15);
        $pendingOrder->saveQuietly();

        $service = app(ReminderService::class);
        $first = $service->dispatchScheduledReminders('all', $now);

        $this->assertSame(1, $first['vip_birth_month']);
        $this->assertSame(1, $first['vip_expiring']);
        $this->assertSame(1, $first['loyalty_expiring']);
        $this->assertSame(1, $first['featured_origins']);
        $this->assertSame(0, $defaultOriginUser->fresh()->notifications()->count());
        $this->assertSame(3, $first['shift_reminders']);
        $this->assertSame(1, $first['task_reminders']);
        $this->assertSame(1, $first['low_stock_digest']);
        $this->assertSame(3, $first['unattended_orders']); // admin + 2 baristas

        // Second run must be completely idempotent
        $second = $service->dispatchScheduledReminders('all', $now);
        $this->assertSame(0, $second['total_sent']);
    }

    public function test_quiet_hours_suppress_scheduled_reminders_overnight(): void
    {
        $overnight = Carbon::parse('2026-12-31 23:30:00', 'Asia/Manila');
        $vipUser = User::factory()->create();
        $vipUser->assignRole('customer');
        CustomerProfile::create(['user_id' => $vipUser->id, 'birthday' => '1992-12-10']);
        ArbiterPass::create([
            'user_id' => $vipUser->id,
            'pass_number' => 'ARB-PASS-QUIET01',
            'status' => ArbiterPass::STATUS_ACTIVE,
            'expires_at' => $overnight->copy()->addMonths(6),
        ]);

        $service = app(ReminderService::class);
        $this->assertTrue($service->isWithinQuietHours($vipUser, $overnight));

        $result = $service->dispatchScheduledReminders('daily', $overnight);
        $this->assertSame(0, $result['vip_birth_month']);

        $morning = Carbon::parse('2026-12-31 09:00:00', 'Asia/Manila');
        $this->assertFalse($service->isWithinQuietHours($vipUser, $morning));

        $resultMorning = $service->dispatchScheduledReminders('daily', $morning);
        $this->assertSame(1, $resultMorning['vip_birth_month']);
    }

    public function test_preferences_api_and_admin_reminder_endpoints_enforce_rbac(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $this->actingAs($customer, 'sanctum')
            ->putJson('/api/v1/notifications/preferences', [
                'loyalty_and_vip' => false,
                'announcements_and_promos' => true,
                'featured_origins' => true,
                'quiet_hours_enabled' => true,
                'quiet_hours_start' => '22:00',
                'quiet_hours_end' => '07:30',
            ])
            ->assertOk()
            ->assertJsonPath('data.loyalty_and_vip', false)
            ->assertJsonPath('data.featured_origins', true)
            ->assertJsonPath('data.quiet_hours_start', '22:00')
            ->assertJsonPath('data.quiet_hours_end', '07:30');

        // Customer blocked from admin reminder endpoints
        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/admin/reminders/summary')
            ->assertStatus(403);
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/admin/reminders/run', ['scope' => 'all'])
            ->assertStatus(403);

        // Admin allowed
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->app['auth']->forgetGuards();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/reminders/summary')
            ->assertOk()
            ->assertJsonPath('data.config.enabled', true);

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/reminders/run', ['scope' => 'frequent'])
            ->assertOk()
            ->assertJsonPath('data.dispatch.scope', 'frequent');
    }
}
