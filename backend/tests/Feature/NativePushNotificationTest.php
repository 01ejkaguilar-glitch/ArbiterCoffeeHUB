<?php

namespace Tests\Feature;

use App\Channels\FcmChannel;
use App\Models\DeviceToken;
use App\Models\Order;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Notifications\OrderStatusNotification;
use App\Services\FcmService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;
use Tests\TestHelpers;

class NativePushNotificationTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    private function fakeFcmCredentialsBase64(): string
    {
        $options = [
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ];
        $keyPair = openssl_pkey_new($options);
        if ($keyPair === false) {
            $candidates = [
                dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf',
                'C:/Program Files/Git/usr/ssl/openssl.cnf',
            ];
            foreach ($candidates as $configPath) {
                if (is_file($configPath)) {
                    $options['config'] = $configPath;
                    $keyPair = openssl_pkey_new($options);
                    if ($keyPair !== false) {
                        break;
                    }
                }
            }
        }
        $this->assertNotFalse($keyPair, 'Failed to generate ephemeral RSA key for FCM test.');
        openssl_pkey_export($keyPair, $privateKeyPem, null, $options);

        $json = json_encode([
            'project_id' => 'arbiter-test-proj',
            'client_email' => 'firebase-adminsdk@arbiter-test-proj.iam.gserviceaccount.com',
            'private_key' => $privateKeyPem,
        ], JSON_THROW_ON_ERROR);

        return base64_encode($json);
    }

    public function test_authenticated_user_can_register_check_status_and_unregister_device_token(): void
    {
        config(['services.fcm.service_account_base64' => $this->fakeFcmCredentialsBase64()]);

        $user = User::factory()->create();
        $user->assignRole('customer');

        $token = 'fcm_android_token_example_1234567890abcdef';

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications/subscription-status')
            ->assertOk()
            ->assertJsonPath('data.subscribed', false)
            ->assertJsonPath('data.native_subscribed', false)
            ->assertJsonPath('data.native_count', 0)
            ->assertJsonPath('data.fcm_configured', true);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/device-token', [
                'token' => $token,
                'platform' => 'android',
                'device_name' => 'Pixel 8',
                'app_version' => '1.0.3',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.subscribed', true)
            ->assertJsonPath('data.platform', 'android');

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications/subscription-status')
            ->assertOk()
            ->assertJsonPath('data.native_subscribed', true)
            ->assertJsonPath('data.native_count', 1);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/device-token/remove', [
                'token' => $token,
            ])
            ->assertOk()
            ->assertJsonPath('data.deleted', true);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/notifications/subscription-status')
            ->assertOk()
            ->assertJsonPath('data.native_subscribed', false)
            ->assertJsonPath('data.native_count', 0);
    }

    public function test_fcm_service_resolves_android_notification_channels(): void
    {
        $fcm = app(FcmService::class);

        $this->assertSame(
            'staff_orders',
            $fcm->resolveChannelId(['type' => 'new_order', 'tag' => 'new-order-12']),
        );
        $this->assertSame(
            'staff_orders',
            $fcm->resolveChannelId(['type' => 'contact_submission', 'tag' => 'contact-3']),
        );
        $this->assertSame(
            'orders_updates',
            $fcm->resolveChannelId(['type' => 'order_ready', 'tag' => 'order-42']),
        );
        $this->assertSame(
            'orders_updates',
            $fcm->resolveChannelId(['tag' => 'test-push']),
        );
        $this->assertSame(
            'promos_news',
            $fcm->resolveChannelId(['type' => 'announcement', 'tag' => 'announcement-7']),
        );
    }

    public function test_fcm_service_sends_http_v1_payload_and_prunes_unregistered_tokens(): void
    {
        Cache::flush();
        config(['services.fcm.service_account_base64' => $this->fakeFcmCredentialsBase64()]);

        $user = User::factory()->create();
        $user->assignRole('customer');

        $validToken = 'fcm_valid_device_token_1234567890abcdef';
        $expiredToken = 'fcm_expired_device_token_1234567890abcdef';

        DeviceToken::create([
            'user_id' => $user->id,
            'platform' => 'android',
            'token' => $validToken,
            'token_hash' => hash('sha256', $validToken),
        ]);
        DeviceToken::create([
            'user_id' => $user->id,
            'platform' => 'android',
            'token' => $expiredToken,
            'token_hash' => hash('sha256', $expiredToken),
        ]);

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'fake-google-access-token',
                'expires_in' => 3600,
            ], 200),
            'https://fcm.googleapis.com/v1/projects/arbiter-test-proj/messages:send' => function ($request) use ($validToken) {
                $body = $request->data();
                if (($body['message']['token'] ?? '') === $validToken) {
                    return Http::response(['name' => 'projects/arbiter-test-proj/messages/1'], 200);
                }

                return Http::response([
                    'error' => [
                        'code' => 404,
                        'status' => 'NOT_FOUND',
                        'message' => 'Requested entity was not found.',
                        'details' => [['errorCode' => 'UNREGISTERED']],
                    ],
                ], 404);
            },
        ]);

        $stats = app(FcmService::class)->sendToUser($user, [
            'title' => 'New Order',
            'body' => 'Order ORD-100 received.',
            'url' => '/manage/orders',
            'tag' => 'new-order-100',
            'type' => 'new_order',
        ]);

        $this->assertSame(['sent' => 1, 'failed' => 0, 'expired' => 1], $stats);
        $this->assertSame(1, $user->deviceTokens()->count());
        $this->assertNotNull($user->deviceTokens()->first()?->last_used_at);

        Http::assertSent(function ($request) use ($validToken) {
            if (!str_contains($request->url(), '/messages:send')) {
                return false;
            }
            $msg = $request->data()['message'] ?? [];
            return ($msg['token'] ?? '') === $validToken
                && ($msg['android']['notification']['channel_id'] ?? '') === 'staff_orders'
                && ($msg['data']['url'] ?? '') === '/manage/orders';
        });
    }

    public function test_notifications_select_fcm_channel_only_when_configured_and_token_exists(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        $token = 'fcm_channel_select_token_1234567890abcdef';
        DeviceToken::create([
            'user_id' => $user->id,
            'platform' => 'android',
            'token' => $token,
            'token_hash' => hash('sha256', $token),
        ]);

        $order = new Order([
            'order_number' => 'ORD-FCM-9',
            'status' => 'ready',
            'total_amount' => 180,
        ]);
        $order->id = 9;

        $orderNotif = new OrderStatusNotification($order, 'order_ready');
        $alertNotif = new AppAlertNotification('New Order', 'ORD-FCM-9', 'new_order', '/staff/barista', 'Open', 'new-order-9');

        config([
            'services.fcm.service_account_json' => null,
            'services.fcm.service_account_base64' => null,
            'services.fcm.service_account_path' => null,
        ]);
        $this->assertNotContains(FcmChannel::class, $orderNotif->via($user));
        $this->assertNotContains(FcmChannel::class, $alertNotif->via($user));

        config(['services.fcm.service_account_base64' => $this->fakeFcmCredentialsBase64()]);
        $this->assertContains(FcmChannel::class, $orderNotif->via($user));
        $this->assertContains(FcmChannel::class, $alertNotif->via($user));
        $this->assertSame('new_order', $alertNotif->toFcm($user)['type']);
    }

    public function test_test_push_endpoint_supports_native_channel(): void
    {
        $user = User::factory()->create();
        $user->assignRole('customer');

        $token = 'fcm_test_push_endpoint_token_1234567890';
        DeviceToken::create([
            'user_id' => $user->id,
            'platform' => 'android',
            'token' => $token,
            'token_hash' => hash('sha256', $token),
        ]);

        $mock = $this->createMock(FcmService::class);
        $mock->method('isConfigured')->willReturn(true);
        $mock->expects($this->once())
            ->method('sendToUser')
            ->willReturn(['sent' => 1, 'failed' => 0, 'expired' => 0]);
        $this->app->instance(FcmService::class, $mock);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/notifications/test-push', ['channel' => 'native'])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sent', 1);
    }
}
