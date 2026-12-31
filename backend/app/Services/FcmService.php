<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class FcmService
{
    private const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
    private const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

    public const CHANNEL_STAFF_ORDERS = 'staff_orders';
    public const CHANNEL_ORDERS_UPDATES = 'orders_updates';
    public const CHANNEL_PROMOS_NEWS = 'promos_news';

    /**
     * Resolve Firebase Service Account credentials from env/config.
     *
     * @return array{project_id: string, client_email: string, private_key: string}|null
     */
    public function resolveCredentials(): ?array
    {
        $rawJson = config('services.fcm.service_account_json');
        $rawBase64 = config('services.fcm.service_account_base64');
        $path = config('services.fcm.service_account_path');

        $jsonString = null;

        if (is_string($rawJson) && trim($rawJson) !== '') {
            $jsonString = trim($rawJson);
        } elseif (is_string($rawBase64) && trim($rawBase64) !== '') {
            $decoded = base64_decode(trim($rawBase64), true);
            if ($decoded !== false && trim($decoded) !== '') {
                $jsonString = trim($decoded);
            }
        } elseif (is_string($path) && trim($path) !== '' && is_file($path) && is_readable($path)) {
            $contents = file_get_contents($path);
            if ($contents !== false && trim($contents) !== '') {
                $jsonString = trim($contents);
            }
        }

        if ($jsonString === null) {
            return null;
        }

        $parsed = json_decode($jsonString, true);
        if (!is_array($parsed)) {
            return null;
        }

        $clientEmail = isset($parsed['client_email']) && is_string($parsed['client_email'])
            ? trim($parsed['client_email'])
            : '';
        $privateKey = isset($parsed['private_key']) && is_string($parsed['private_key'])
            ? trim($parsed['private_key'])
            : '';
        $projectId = isset($parsed['project_id']) && is_string($parsed['project_id']) && trim($parsed['project_id']) !== ''
            ? trim($parsed['project_id'])
            : trim((string) config('services.fcm.project_id', ''));

        if ($clientEmail === '' || $privateKey === '' || $projectId === '') {
            return null;
        }

        return [
            'project_id' => $projectId,
            'client_email' => $clientEmail,
            'private_key' => $privateKey,
        ];
    }

    public function isConfigured(): bool
    {
        return $this->resolveCredentials() !== null;
    }

    public function getProjectId(): ?string
    {
        return $this->resolveCredentials()['project_id'] ?? null;
    }

    /**
     * Resolve the Android Notification Channel ID for an FCM payload.
     *
     * @param  array<string, mixed>  $payload
     */
    public function resolveChannelId(array $payload): string
    {
        $type = isset($payload['type']) && is_string($payload['type']) ? $payload['type'] : '';
        $tag = isset($payload['tag']) && is_string($payload['tag']) ? $payload['tag'] : '';

        if (
            in_array($type, ['new_order', 'low_stock', 'contact_submission', 'inquiry_submission'], true)
            || str_starts_with($tag, 'new-order-')
            || str_starts_with($tag, 'contact-')
            || str_starts_with($tag, 'inquiry-')
        ) {
            return self::CHANNEL_STAFF_ORDERS;
        }

        if (
            in_array($type, ['order_status', 'order_ready', 'order_created', 'order_completed', 'order_cancelled'], true)
            || str_starts_with($tag, 'order-')
            || $tag === 'test-push'
            || $tag === 'sysadmin-test-push'
        ) {
            return self::CHANNEL_ORDERS_UPDATES;
        }

        return self::CHANNEL_PROMOS_NEWS;
    }

    /**
     * Send an FCM HTTP v1 notification to all registered native device tokens for a user.
     *
     * @param  array<string, mixed>  $payload
     * @return array{sent: int, failed: int, expired: int}
     */
    public function sendToUser(User $user, array $payload): array
    {
        $stats = ['sent' => 0, 'failed' => 0, 'expired' => 0];

        $credentials = $this->resolveCredentials();
        if ($credentials === null) {
            return $stats;
        }

        $devices = $user->deviceTokens()->get();
        if ($devices->isEmpty()) {
            return $stats;
        }

        $accessToken = $this->fetchAccessToken($credentials);
        if ($accessToken === null) {
            $stats['failed'] = $devices->count();
            return $stats;
        }

        $endpoint = sprintf(
            'https://fcm.googleapis.com/v1/projects/%s/messages:send',
            rawurlencode($credentials['project_id'])
        );

        $channelId = $this->resolveChannelId($payload);
        $title = (string) ($payload['title'] ?? 'Arbiter Coffee Shop');
        $body = (string) ($payload['body'] ?? '');
        $url = (string) ($payload['url'] ?? '/account/notifications');
        $tag = (string) ($payload['tag'] ?? $channelId);
        $type = (string) ($payload['type'] ?? 'info');

        foreach ($devices as $device) {
            try {
                $message = [
                    'message' => [
                        'token' => $device->token,
                        'notification' => [
                            'title' => $title,
                            'body' => $body,
                        ],
                        'data' => [
                            'url' => $url,
                            'tag' => $tag,
                            'type' => $type,
                            'channel_id' => $channelId,
                        ],
                        'android' => [
                            'priority' => 'HIGH',
                            'notification' => [
                                'channel_id' => $channelId,
                                'tag' => $tag,
                                'sound' => 'default',
                            ],
                        ],
                    ],
                ];

                $response = Http::withToken($accessToken)
                    ->acceptJson()
                    ->timeout(10)
                    ->post($endpoint, $message);

                if ($response->successful()) {
                    $stats['sent']++;
                    $device->forceFill(['last_used_at' => now()])->save();
                    continue;
                }

                if ($this->isTokenInvalidResponse($response->status(), $response->json())) {
                    $device->delete();
                    $stats['expired']++;
                    continue;
                }

                Log::warning('FCM push delivery failed', [
                    'user_id' => $user->id,
                    'device_token_id' => $device->id,
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                $stats['failed']++;
            } catch (\Throwable $e) {
                Log::warning('FCM push dispatch error', [
                    'user_id' => $user->id,
                    'device_token_id' => $device->id,
                    'error' => $e->getMessage(),
                ]);
                $stats['failed']++;
            }
        }

        return $stats;
    }

    /**
     * Exchange a signed RS256 service-account JWT for a short-lived Google OAuth2 access token.
     *
     * @param  array{project_id: string, client_email: string, private_key: string}  $credentials
     */
    protected function fetchAccessToken(array $credentials): ?string
    {
        $cacheKey = 'fcm.access_token.' . hash('sha256', $credentials['client_email']);
        $cached = Cache::get($cacheKey);
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }

        $now = time();
        $header = $this->base64UrlEncode((string) json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
        $claimSet = $this->base64UrlEncode((string) json_encode([
            'iss' => $credentials['client_email'],
            'scope' => self::FCM_SCOPE,
            'aud' => self::OAUTH_TOKEN_URL,
            'iat' => $now,
            'exp' => $now + 3600,
        ]));

        $signingInput = "{$header}.{$claimSet}";
        $signature = '';
        $signed = openssl_sign($signingInput, $signature, $credentials['private_key'], OPENSSL_ALGO_SHA256);

        if (!$signed) {
            Log::warning('FCM JWT signing failed: invalid private key');
            return null;
        }

        $jwt = $signingInput . '.' . $this->base64UrlEncode($signature);

        try {
            $response = Http::asForm()
                ->acceptJson()
                ->timeout(10)
                ->post(self::OAUTH_TOKEN_URL, [
                    'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                    'assertion' => $jwt,
                ]);

            if (!$response->successful()) {
                Log::warning('FCM OAuth token exchange failed', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return null;
            }

            $token = $response->json('access_token');
            if (!is_string($token) || $token === '') {
                return null;
            }

            Cache::put($cacheKey, $token, now()->addMinutes(50));

            return $token;
        } catch (\Throwable $e) {
            Log::warning('FCM OAuth token exchange error', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /**
     * @param  mixed  $json
     */
    private function isTokenInvalidResponse(int $status, mixed $json): bool
    {
        if ($status === 404) {
            return true;
        }

        if (!is_array($json)) {
            return false;
        }

        $error = $json['error'] ?? null;
        if (!is_array($error)) {
            return false;
        }

        $details = $error['details'] ?? [];
        if (is_array($details)) {
            foreach ($details as $detail) {
                if (is_array($detail) && ($detail['errorCode'] ?? null) === 'UNREGISTERED') {
                    return true;
                }
            }
        }

        $errorStatus = (string) ($error['status'] ?? '');
        $errorMessage = strtolower((string) ($error['message'] ?? ''));

        if ($errorStatus === 'INVALID_ARGUMENT' && (
            str_contains($errorMessage, 'registration token')
            || str_contains($errorMessage, 'unregistered')
            || str_contains($errorMessage, 'invalid token')
        )) {
            return true;
        }

        return false;
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
