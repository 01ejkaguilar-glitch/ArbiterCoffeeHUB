<?php

namespace Tests\Feature;

use App\Http\Middleware\CacheResponse;
use App\Models\Announcement;
use App\Models\Category;
use App\Models\CoffeeBean;
use App\Models\Employee;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\Product;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;
use Tests\TestHelpers;

class AuditFixesTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_feedback_store_and_stats_write_valid_contact_records(): void
    {
        $this->postJson('/api/v1/feedback', [
            'type' => 'general',
            'rating' => 5,
            'message' => 'Great pour-over coffee in Bongabong!',
        ])
            ->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.inquiry_type', 'feedback')
            ->assertJsonPath('data.status', 'pending');

        $this->getJson('/api/v1/feedback/stats')
            ->assertOk()
            ->assertJsonPath('data.total_submissions', 1);
    }

    public function test_homepage_recommendations_return_flat_items_for_guests_and_authenticated_users(): void
    {
        $category = Category::factory()->create(['is_active' => true]);
        Product::factory()->create([
            'category_id' => $category->id,
            'is_available' => true,
            'name' => 'Signature Spanish Latte',
            'price' => 145,
        ]);
        CoffeeBean::factory()->create(['is_featured' => true, 'stock_quantity' => 10]);

        $this->getJson('/api/v1/recommendations/homepage')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'recommended_products' => [['id', 'name', 'price']],
                    'recommended_coffee_beans' => [['id', 'name']],
                ],
            ]);

        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/recommendations/homepage')
            ->assertOk()
            ->assertJsonPath('data.is_authenticated', true)
            ->assertJsonStructure([
                'data' => [
                    'recommended_products' => [['id', 'name', 'price']],
                    'recommended_coffee_beans' => [['id', 'name']],
                ],
            ]);
    }

    public function test_task_completion_and_bean_usage_reports_and_csv_exports_succeed(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $employee = Employee::factory()->create();

        Task::create([
            'title' => 'Calibrate Grinder',
            'assigned_to' => $employee->id,
            'assigned_by' => $admin->id,
            'priority' => 'high',
            'status' => 'completed',
            'due_date' => now()->toDateString(),
            'completed_at' => now(),
        ]);

        CoffeeBean::factory()->create([
            'name' => 'Sagada Dark',
            'origin_country' => 'Philippines',
            'region' => 'Cordillera',
            'stock_quantity' => 15,
            'is_featured' => true,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/reports/task-completion')
            ->assertOk()
            ->assertJsonPath('data.stats.total_tasks', 1);

        $taskCsv = $this->actingAs($admin, 'sanctum')
            ->get('/api/v1/admin/reports/export?report_type=task_completion&format=csv');
        $taskCsv->assertOk();
        $this->assertStringContainsString('Calibrate Grinder', $taskCsv->streamedContent());
        $this->assertStringContainsString($employee->user->name, $taskCsv->streamedContent());

        $beanCsv = $this->actingAs($admin, 'sanctum')
            ->get('/api/v1/admin/reports/export?report_type=bean_usage&format=csv');
        $beanCsv->assertOk();
        $this->assertStringContainsString('Sagada Dark', $beanCsv->streamedContent());
    }

    public function test_sales_analytics_respects_days_window(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $oldOrder = Order::factory()->create([
            'status' => 'completed',
            'payment_status' => 'paid',
            'total_amount' => 250,
        ]);
        $oldOrder->created_at = now()->subDays(20);
        $oldOrder->save();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/analytics/sales?days=7')
            ->assertOk()
            ->assertJsonPath('data.totalOrders', 0);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/analytics/sales?days=30')
            ->assertOk()
            ->assertJsonPath('data.totalOrders', 1);
    }

    public function test_barista_queue_excludes_pos_held_orders(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        Order::factory()->create([
            'order_number' => 'HOLD-001',
            'status' => 'pending',
        ]);
        Order::factory()->create([
            'order_number' => 'ORD-LIVE-001',
            'status' => 'pending',
        ]);

        $res = $this->actingAs($barista, 'sanctum')
            ->getJson('/api/v1/barista/orders/queue')
            ->assertOk()
            ->assertJsonPath('data.total_queue', 1);

        $this->assertSame('ORD-LIVE-001', $res->json('data.pending_orders.0.order_number'));
    }

    public function test_order_cache_invalidates_across_mutations_on_array_store(): void
    {
        Notification::fake();

        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        $order = Order::factory()->create([
            'user_id' => $customer->id,
            'status' => 'pending',
        ]);

        // Warm customer order detail & list cache
        $this->actingAs($customer, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending');

        // Barista moves order to preparing
        $this->actingAs($barista, 'sanctum')
            ->putJson("/api/v1/barista/orders/{$order->id}/status", ['status' => 'preparing'])
            ->assertOk();

        // Customer immediately observes updated status without 180s stale cache
        $this->actingAs($customer, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}")
            ->assertOk()
            ->assertJsonPath('data.status', 'preparing');
    }

    public function test_duplicate_gcash_reference_returns_422_validation_error(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $order = Order::factory()->create([
            'user_id' => $customer->id,
            'payment_method' => 'gcash',
            'payment_status' => 'pending',
        ]);

        Payment::create([
            'order_id' => $order->id,
            'amount' => $order->total_amount,
            'method' => 'gcash',
            'transaction_id' => 'GCASH-DUP-12345',
            'status' => 'pending',
        ]);

        $order2 = Order::factory()->create([
            'user_id' => $customer->id,
            'payment_method' => 'gcash',
            'payment_status' => 'pending',
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/payments/gcash', [
                'order_id' => $order2->id,
                'gcash_reference' => 'GCASH-DUP-12345',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['gcash_reference']);
    }

    public function test_throttle_isolates_unnamed_auth_routes(): void
    {
        $user = User::factory()->create();

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'wrong-password',
            ])->assertStatus(401);
        }

        // Must NOT share login's throttle bucket and return 429
        $forgot = $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'nonexistent@example.com',
        ]);
        $this->assertNotSame(429, $forgot->getStatusCode());
    }

    public function test_totp_secret_generation_and_6_digit_verification(): void
    {
        $user = new User();
        $secret = $user->generateTwoFaSecret();
        $this->assertMatchesRegularExpression('/^[A-Z2-7]{32}$/', $secret);

        $user->two_factor_secret = $secret;
        $user->two_factor_enabled = true;

        $ref = new \ReflectionClass($user);
        $decode = $ref->getMethod('base32Decode');
        $compute = $ref->getMethod('computeTotp');

        $code = $compute->invoke($user, $decode->invoke($user, $secret), (int) floor(time() / 30));
        $this->assertTrue($user->verifyTwoFaCode($code));
        $this->assertFalse($user->verifyTwoFaCode('abcdef'));
    }

    public function test_clock_in_returns_404_when_admin_has_no_employee_profile(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/employee/attendance/clock-in')
            ->assertStatus(404);
    }

    public function test_admin_announcements_includes_drafts_and_public_cache_invalidates(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        Announcement::create([
            'title' => 'Upcoming Draft Promo',
            'content' => 'Hidden from public list until published.',
            'category' => 'promo',
            'is_published' => false,
            'created_by' => $admin->id,
        ]);

        $this->getJson('/api/v1/announcements')
            ->assertOk()
            ->assertJsonCount(0, 'data.data');

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/announcements')
            ->assertOk()
            ->assertJsonCount(1, 'data.data');

        // Public category cache invalidates cleanly when admin adds category
        $this->getJson('/api/v1/categories')->assertOk()->assertJsonCount(0, 'data');

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/categories', ['name' => 'Iced Espresso', 'is_active' => true])
            ->assertStatus(201);

        $this->getJson('/api/v1/categories')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_product_create_and_availability_toggle_succeed_on_non_taggable_cache(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $category = Category::factory()->create(['is_active' => true]);

        $created = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/products', [
                'name' => 'Bongabong Tablea Mocha',
                'description' => 'Rich local cacao with espresso.',
                'price' => 165,
                'category_id' => $category->id,
                'is_available' => true,
            ])
            ->assertStatus(201);

        $productId = $created->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/products/{$productId}", [
                'is_available' => false,
            ])
            ->assertOk()
            ->assertJsonPath('data.is_available', false);
    }

    public function test_employee_clock_in_get_my_attendance_and_clock_out_succeed_on_sqlite(): void
    {
        $staff = User::factory()->create();
        $staff->assignRole('barista');
        Employee::factory()->create(['user_id' => $staff->id]);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/employee/attendance/clock-in', [
                'latitude' => 12.7515873,
                'longitude' => 121.4825682,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'present');

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/employee/attendance')
            ->assertOk()
            ->assertJsonPath('data.today.status', 'present');

        // Second clock-in on the same day must return clean 400 (never SQL unique 500)
        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/employee/attendance/clock-in', [
                'latitude' => 12.7515873,
                'longitude' => 121.4825682,
            ])
            ->assertStatus(400);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/employee/attendance/clock-out')
            ->assertOk();
    }
}
