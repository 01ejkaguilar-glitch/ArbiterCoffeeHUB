<?php

namespace Tests\Feature;

use App\Channels\WebPushChannel;
use App\Jobs\ProcessOrderNotification;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\Order;
use App\Models\PushSubscription;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Notifications\NewContactFormSubmission;
use App\Notifications\OrderStatusNotification;
use App\Services\WebPushService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;
use Tests\TestHelpers;

class PushSubscriptionTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_authenticated_user_can_subscribe_check_status_and_unsubscribe(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        $endpoint = 'https://fcm.googleapis.com/fcm/send/example-subscription-123';

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications/subscription-status')
            ->assertOk()
            ->assertJsonPath('data.subscribed', false)
            ->assertJsonPath('data.count', 0);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/subscribe', [
                'endpoint' => $endpoint,
                'keys' => [
                    'p256dh' => 'BExamplePublicKeyBase64UrlEncodedString',
                    'auth' => 'ExampleAuthSecret123',
                ],
                'content_encoding' => 'aes128gcm',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.subscribed', true);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications/subscription-status')
            ->assertOk()
            ->assertJsonPath('data.subscribed', true)
            ->assertJsonPath('data.count', 1);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/unsubscribe', [
                'endpoint' => $endpoint,
            ])
            ->assertOk()
            ->assertJsonPath('data.deleted', true);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications/subscription-status')
            ->assertOk()
            ->assertJsonPath('data.subscribed', false)
            ->assertJsonPath('data.count', 0);
    }

    public function test_order_status_notification_builds_web_push_payload_and_selects_channel(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        $endpoint = 'https://fcm.googleapis.com/fcm/send/order-ready-sub-42';
        PushSubscription::create([
            'user_id' => $user->id,
            'endpoint' => $endpoint,
            'endpoint_hash' => hash('sha256', $endpoint),
            'p256dh' => 'BExamplePublicKeyBase64UrlEncodedString',
            'auth' => 'ExampleAuthSecret123',
            'content_encoding' => 'aes128gcm',
        ]);

        $order = new Order([
            'order_number' => 'ORD-TEST-42',
            'status' => 'ready',
            'total_amount' => 150,
        ]);
        $order->id = 42;

        $notification = new OrderStatusNotification($order, 'order_ready');

        config([
            'services.vapid.public_key' => null,
            'services.vapid.private_key' => null,
        ]);
        $this->assertNotContains(WebPushChannel::class, $notification->via($user));

        $unconfiguredResult = app(WebPushService::class)->sendToUser($user, ['title' => 'Test']);
        $this->assertSame(['sent' => 0, 'failed' => 0, 'expired' => 0], $unconfiguredResult);

        config([
            'services.vapid.public_key' => 'test-vapid-public-key',
            'services.vapid.private_key' => 'test-vapid-private-key',
        ]);
        $this->assertContains(WebPushChannel::class, $notification->via($user));

        $this->assertSame([
            'title' => 'Order Ready - ORD-TEST-42',
            'body' => 'Your order is ready for pickup!',
            'url' => '/orders/42',
            'tag' => 'order-42',
        ], $notification->toWebPush($user));
    }

    public function test_test_push_endpoint_requires_subscription_and_returns_delivery_stats(): void
    {
        config([
            'services.vapid.public_key' => 'test-vapid-public-key',
            'services.vapid.private_key' => 'test-vapid-private-key',
        ]);

        $user = User::factory()->create();
        $user->assignRole('customer');

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/test-push', [])
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $endpoint = 'https://fcm.googleapis.com/fcm/send/test-push-sub-1';
        PushSubscription::create([
            'user_id' => $user->id,
            'endpoint' => $endpoint,
            'endpoint_hash' => hash('sha256', $endpoint),
            'p256dh' => 'BExamplePublicKeyBase64UrlEncodedString',
            'auth' => 'ExampleAuthSecret123',
            'content_encoding' => 'aes128gcm',
        ]);

        $mock = $this->createMock(WebPushService::class);
        $mock->method('isConfigured')->willReturn(true);
        $mock->expects($this->once())
            ->method('sendToUser')
            ->willReturn(['sent' => 1, 'failed' => 0, 'expired' => 0]);
        $this->app->instance(WebPushService::class, $mock);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/test-push', [])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sent', 1);
    }

    public function test_staff_and_admin_actions_dispatch_db_and_web_push_notifications(): void
    {
        Notification::fake();
        config([
            'services.vapid.public_key' => 'test-vapid-public-key',
            'services.vapid.private_key' => 'test-vapid-private-key',
            'app.frontend_url' => 'https://arbitercoffeeshop.com',
        ]);

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $adminEndpoint = 'https://fcm.googleapis.com/fcm/send/admin-sub-1';
        PushSubscription::create([
            'user_id' => $admin->id,
            'endpoint' => $adminEndpoint,
            'endpoint_hash' => hash('sha256', $adminEndpoint),
            'p256dh' => 'BExamplePublicKeyBase64UrlEncodedString',
            'auth' => 'ExampleAuthSecret123',
            'content_encoding' => 'aes128gcm',
        ]);

        $barista = User::factory()->create();
        $barista->assignRole('barista');
        $employee = Employee::factory()->create(['user_id' => $barista->id]);
        $baristaEndpoint = 'https://fcm.googleapis.com/fcm/send/barista-sub-1';
        PushSubscription::create([
            'user_id' => $barista->id,
            'endpoint' => $baristaEndpoint,
            'endpoint_hash' => hash('sha256', $baristaEndpoint),
            'p256dh' => 'BExamplePublicKeyBase64UrlEncodedString',
            'auth' => 'ExampleAuthSecret123',
            'content_encoding' => 'aes128gcm',
        ]);

        // Shift created -> barista notified via database + WebPushChannel
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/workforce/shifts', [
                'employee_id' => $employee->id,
                'date' => now()->addDay()->toDateString(),
                'start_time' => '09:00',
                'end_time' => '17:00',
                'position' => 'barista',
            ])->assertStatus(201);

        Notification::assertSentTo($barista, AppAlertNotification::class, function ($n) use ($barista) {
            return $n->type === 'shift_assigned'
                && $n->actionUrl === '/staff/me'
                && in_array('database', $n->via($barista), true)
                && in_array(WebPushChannel::class, $n->via($barista), true);
        });

        // Task assigned -> barista notified
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/workforce/tasks', [
                'title' => 'Clean espresso machine',
                'assigned_to' => $employee->id,
                'priority' => 'high',
            ])->assertStatus(201);

        Notification::assertSentTo($barista, AppAlertNotification::class, function ($n) {
            return $n->type === 'task_assigned' && $n->actionUrl === '/staff/me';
        });

        // Leave approved -> barista notified
        $leave = LeaveRequest::create([
            'employee_id' => $employee->id,
            'type' => 'vacation',
            'start_date' => now()->addDays(2)->toDateString(),
            'end_date' => now()->addDays(3)->toDateString(),
            'days_requested' => 2,
            'reason' => 'Family trip',
            'status' => 'pending',
        ]);

        $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/workforce/leave-requests/{$leave->id}", [
                'status' => 'approved',
                'review_notes' => 'Enjoy!',
            ])->assertOk();

        Notification::assertSentTo($barista, AppAlertNotification::class, function ($n) {
            return $n->type === 'leave_approved' && $n->actionUrl === '/staff/me';
        });

        // New order -> barista receives new_order alert
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $order = Order::factory()->create(['user_id' => $customer->id, 'order_number' => 'ORD-ALERT-99']);
        ProcessOrderNotification::dispatchSync($order, 'created');

        Notification::assertSentTo($barista, AppAlertNotification::class, function ($n) {
            return $n->type === 'new_order' && $n->actionUrl === '/staff/barista';
        });

        // Contact form submission -> admin gets database + WebPushChannel + frontend URL in mail
        $this->postJson('/api/v1/contact', [
            'name' => 'Maria Santos',
            'email' => 'maria@example.com',
            'subject' => 'Event Catering',
            'message' => 'Looking for coffee bar catering next month.',
            'inquiry_type' => 'catering',
        ])->assertStatus(201);

        Notification::assertSentTo($admin, NewContactFormSubmission::class, function ($n) use ($admin) {
            $mail = $n->toMail($admin);
            return in_array('database', $n->via($admin), true)
                && in_array(WebPushChannel::class, $n->via($admin), true)
                && $mail->actionUrl === 'https://arbitercoffeeshop.com/manage/admin/operations';
        });
    }

    public function test_notifications_index_returns_formatted_items_and_handles_malformed_rows(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        $user->notifyNow(new AppAlertNotification(
            title: 'Order Ready',
            message: 'Your pour-over is ready.',
            type: 'order_ready',
            actionUrl: '/orders/9',
            actionLabel: 'View Order',
            data: ['order_id' => 9],
        ));

        $malformedId = (string) Str::uuid();
        DB::table('notifications')->insert([
            'id' => $malformedId,
            'type' => AppAlertNotification::class,
            'notifiable_type' => User::class,
            'notifiable_id' => $user->id,
            'data' => '"not-an-array"',
            'read_at' => null,
            'created_at' => null,
            'updated_at' => null,
        ]);

        $res = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('success', true);

        $items = $res->json('data');
        $this->assertCount(2, $items);

        $byTitle = collect($items)->keyBy('title');
        $this->assertTrue($byTitle->has('Order Ready'));
        $this->assertSame(['order_id' => 9], $byTitle->get('Order Ready')['data']);

        $fallback = collect($items)->firstWhere('id', $malformedId);
        $this->assertNotNull($fallback);
        $this->assertSame('Notification', $fallback['title']);
        $this->assertSame([], $fallback['data']);
        $this->assertNull($fallback['action']);
        $this->assertNotEmpty($fallback['createdAt']);
    }
}
