<?php

namespace Tests\Feature;

use App\Channels\WebPushChannel;
use App\Models\Order;
use App\Models\PushSubscription;
use App\Models\User;
use App\Notifications\OrderStatusNotification;
use App\Services\WebPushService;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
}
