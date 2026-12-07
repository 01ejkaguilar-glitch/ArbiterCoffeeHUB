<?php

namespace App\Services;

use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

class WebPushService
{
    public function isConfigured(): bool
    {
        return !empty(config('services.vapid.public_key'))
            && !empty(config('services.vapid.private_key'));
    }

    /**
     * Send a Web Push payload to all stored browser subscriptions for a user.
     *
     * @param  array<string, mixed>  $payload
     * @return array{sent: int, failed: int, expired: int}
     */
    public function sendToUser(User $user, array $payload): array
    {
        $stats = ['sent' => 0, 'failed' => 0, 'expired' => 0];

        if (!$this->isConfigured()) {
            return $stats;
        }

        $subscriptions = $user->pushSubscriptions()->get();
        if ($subscriptions->isEmpty()) {
            return $stats;
        }

        try {
            $webPush = new WebPush([
                'VAPID' => [
                    'subject' => (string) config('services.vapid.subject', 'mailto:arbitercoffee.ph@gmail.com'),
                    'publicKey' => (string) config('services.vapid.public_key'),
                    'privateKey' => (string) config('services.vapid.private_key'),
                ],
            ]);

            $encodedPayload = json_encode($payload, JSON_THROW_ON_ERROR);

            foreach ($subscriptions as $sub) {
                $subscription = Subscription::create([
                    'endpoint' => $sub->endpoint,
                    'publicKey' => $sub->p256dh,
                    'authToken' => $sub->auth,
                    'contentEncoding' => $sub->content_encoding ?: 'aes128gcm',
                ]);

                $webPush->queueNotification($subscription, $encodedPayload);
            }

            foreach ($webPush->flush() as $report) {
                if ($report->isSuccess()) {
                    $stats['sent']++;
                    continue;
                }

                if ($report->isSubscriptionExpired()) {
                    PushSubscription::where('endpoint_hash', hash('sha256', $report->getEndpoint()))->delete();
                    $stats['expired']++;
                    continue;
                }

                Log::warning('Web Push delivery failed', [
                    'user_id' => $user->id,
                    'endpoint' => $report->getEndpoint(),
                    'reason' => $report->getReason(),
                ]);
                $stats['failed']++;
            }
        } catch (\Throwable $e) {
            Log::warning('Web Push dispatch error', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);
        }

        return $stats;
    }
}
