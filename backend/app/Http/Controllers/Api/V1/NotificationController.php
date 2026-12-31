<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\DeviceToken;
use App\Models\PushSubscription;
use App\Services\FcmService;
use App\Services\OrderAlertService;
use App\Services\WebPushService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class NotificationController extends Controller
{
    /**
     * Get VAPID public key for push notifications
     */
    public function getVapidKey(): JsonResponse
    {
        try {
            $vapidPublicKey = config('services.vapid.public_key');

            if (!$vapidPublicKey) {
                return response()->json([
                    'error' => 'VAPID public key not configured'
                ], 500);
            }

            return response()->json([
                'publicKey' => $vapidPublicKey
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'error' => 'Failed to retrieve VAPID key'
            ], 500);
        }
    }

    /**
     * Get all notifications for the authenticated user.
     * Uses Laravel's built-in database notifications.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $notifications = $user->notifications()
            ->orderBy('created_at', 'desc')
            ->take(100)
            ->get()
            ->map(function ($n) {
                $payload = $n->data;
                if (is_string($payload)) {
                    $decoded = json_decode($payload, true);
                    $payload = is_array($decoded) ? $decoded : [];
                } elseif (!is_array($payload)) {
                    $payload = [];
                }

                return [
                    'id'        => $n->id,
                    'title'     => isset($payload['title']) && is_string($payload['title']) ? $payload['title'] : 'Notification',
                    'message'   => isset($payload['message']) && is_string($payload['message']) ? $payload['message'] : '',
                    'type'      => isset($payload['type']) && is_string($payload['type']) ? $payload['type'] : 'info',
                    'data'      => is_array($payload['data'] ?? null) ? $payload['data'] : [],
                    'action'    => is_array($payload['action'] ?? null) ? $payload['action'] : null,
                    'read'      => !is_null($n->read_at),
                    'createdAt' => $n->created_at?->toIso8601String() ?? now()->toIso8601String(),
                ];
            })
            ->values();

        return response()->json([
            'success' => true,
            'data'    => $notifications,
        ]);
    }

    /**
     * Mark a single notification as read.
     */
    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $notification = $request->user()
            ->notifications()
            ->where('id', $id)
            ->first();

        if (!$notification) {
            return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        }

        $notification->markAsRead();

        return response()->json(['success' => true]);
    }

    /**
     * Mark all notifications as read.
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications->markAsRead();

        return response()->json(['success' => true]);
    }

    /**
     * Delete a single notification.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $deleted = $request->user()
            ->notifications()
            ->where('id', $id)
            ->delete();

        if (!$deleted) {
            return response()->json(['success' => false, 'message' => 'Notification not found'], 404);
        }

        return response()->json(['success' => true]);
    }

    /**
     * Clear all notifications.
     */
    public function clearAll(Request $request): JsonResponse
    {
        $request->user()->notifications()->delete();

        return response()->json(['success' => true]);
    }

    /**
     * Return current user's Web Push and native FCM subscription status.
     */
    public function subscriptionStatus(Request $request, FcmService $fcm): JsonResponse
    {
        $user = $request->user();
        $count = $user->pushSubscriptions()->count();
        $nativeCount = $user->deviceTokens()->count();

        return response()->json([
            'success' => true,
            'data' => [
                'subscribed' => $count > 0,
                'count' => $count,
                'vapid_configured' => (bool) config('services.vapid.public_key'),
                'native_subscribed' => $nativeCount > 0,
                'native_count' => $nativeCount,
                'fcm_configured' => $fcm->isConfigured(),
            ],
        ]);
    }

    /**
     * Register or update a native mobile push token (FCM) for the authenticated user.
     */
    public function registerDeviceToken(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => 'required|string|min:20|max:512',
            'platform' => 'nullable|in:android,ios',
            'device_name' => 'nullable|string|max:120',
            'app_version' => 'nullable|string|max:32',
        ]);

        $token = trim($validated['token']);
        $platform = $validated['platform'] ?? 'android';
        $tokenHash = hash('sha256', $token);

        $device = DeviceToken::updateOrCreate(
            ['token_hash' => $tokenHash],
            [
                'user_id' => $request->user()->id,
                'platform' => $platform,
                'token' => $token,
                'device_name' => $validated['device_name'] ?? (substr((string) $request->userAgent(), 0, 120) ?: null),
                'app_version' => $validated['app_version'] ?? null,
                'last_used_at' => now(),
            ],
        );

        return response()->json([
            'success' => true,
            'message' => 'Device push token registered.',
            'data' => [
                'id' => $device->id,
                'subscribed' => true,
                'platform' => $device->platform,
            ],
        ], 201);
    }

    /**
     * Remove a native mobile push token (FCM) for the authenticated user.
     */
    public function unregisterDeviceToken(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => 'required|string|max:512',
        ]);

        $tokenHash = hash('sha256', trim($validated['token']));

        $deleted = $request->user()
            ->deviceTokens()
            ->where('token_hash', $tokenHash)
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'Device push token removed.',
            'data' => [
                'deleted' => $deleted > 0,
            ],
        ]);
    }

    /**
     * Save or update a browser Web Push subscription for the authenticated user.
     */
    public function subscribe(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'endpoint' => 'required|url|max:1000',
            'keys' => 'required|array',
            'keys.p256dh' => 'required|string|max:512',
            'keys.auth' => 'required|string|max:256',
            'content_encoding' => 'nullable|string|max:32',
        ]);

        $endpointHash = hash('sha256', $validated['endpoint']);

        $subscription = PushSubscription::updateOrCreate(
            ['endpoint_hash' => $endpointHash],
            [
                'user_id' => $request->user()->id,
                'endpoint' => $validated['endpoint'],
                'p256dh' => $validated['keys']['p256dh'],
                'auth' => $validated['keys']['auth'],
                'content_encoding' => $validated['content_encoding'] ?? 'aes128gcm',
                'user_agent' => substr((string) $request->userAgent(), 0, 255) ?: null,
            ],
        );

        return response()->json([
            'success' => true,
            'message' => 'Push subscription saved.',
            'data' => [
                'id' => $subscription->id,
                'subscribed' => true,
            ],
        ], 201);
    }

    /**
     * Remove a browser Web Push subscription for the authenticated user.
     */
    public function unsubscribe(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'endpoint' => 'required|string|max:1000',
        ]);

        $endpointHash = hash('sha256', $validated['endpoint']);

        $deleted = $request->user()
            ->pushSubscriptions()
            ->where('endpoint_hash', $endpointHash)
            ->delete();

        return response()->json([
            'success' => true,
            'message' => 'Push subscription removed.',
            'data' => [
                'deleted' => $deleted > 0,
            ],
        ]);
    }

    /**
     * Send a test push alert to the authenticated user's subscribed browser and/or native devices.
     */
    public function sendTestPush(Request $request, WebPushService $webPush, FcmService $fcm): JsonResponse
    {
        $validated = $request->validate([
            'channel' => 'nullable|in:all,web,native',
        ]);
        $channel = $validated['channel'] ?? 'all';
        $user = $request->user();

        $wantsWeb = in_array($channel, ['all', 'web'], true);
        $wantsNative = in_array($channel, ['all', 'native'], true);

        $webConfigured = $wantsWeb && $webPush->isConfigured();
        $nativeConfigured = $wantsNative && $fcm->isConfigured();

        if ($channel === 'native' && !$nativeConfigured) {
            return response()->json([
                'success' => false,
                'message' => 'Android push notifications (FCM) are not configured on the server yet.',
            ], 503);
        }

        if ($channel === 'web' && !$webConfigured) {
            return response()->json([
                'success' => false,
                'message' => 'Web Push VAPID keys are not configured on the server.',
            ], 503);
        }

        if (!$webConfigured && !$nativeConfigured) {
            return response()->json([
                'success' => false,
                'message' => 'Push notifications are not configured on the server.',
            ], 503);
        }

        $hasWebSub = $wantsWeb && $user->pushSubscriptions()->exists();
        $hasNativeSub = $wantsNative && $user->deviceTokens()->exists();

        if ($channel === 'native' && !$hasNativeSub) {
            return response()->json([
                'success' => false,
                'message' => 'No active Android push registration found for your account.',
            ], 422);
        }

        if ($channel === 'web' && !$hasWebSub) {
            return response()->json([
                'success' => false,
                'message' => 'No active push subscription found for your account.',
            ], 422);
        }

        if (!$hasWebSub && !$hasNativeSub) {
            return response()->json([
                'success' => false,
                'message' => 'No active push subscription found for your account.',
            ], 422);
        }

        $stats = ['sent' => 0, 'failed' => 0, 'expired' => 0];

        if ($webConfigured && $hasWebSub) {
            $webStats = $webPush->sendToUser($user, [
                'title' => 'Arbiter Coffee Shop',
                'body' => 'Device notifications are active on this browser!',
                'url' => '/account/notifications',
                'tag' => 'test-push',
            ]);
            $stats['sent'] += $webStats['sent'];
            $stats['failed'] += $webStats['failed'];
            $stats['expired'] += $webStats['expired'];
        }

        if ($nativeConfigured && $hasNativeSub) {
            $nativeStats = $fcm->sendToUser($user, [
                'title' => 'Arbiter Coffee Shop',
                'body' => 'Device notifications are active on this Android device!',
                'url' => '/account/notifications',
                'tag' => 'test-push',
                'type' => 'order_status',
            ]);
            $stats['sent'] += $nativeStats['sent'];
            $stats['failed'] += $nativeStats['failed'];
            $stats['expired'] += $nativeStats['expired'];
        }

        return response()->json([
            'success' => true,
            'message' => $stats['sent'] > 0
                ? 'Test notification sent.'
                : 'Test notification attempted, but no device accepted it.',
            'data' => $stats,
        ]);
    }

    /**
     * Get operational order alert preferences for the authenticated user.
     */
    public function getPreferences(Request $request, OrderAlertService $orderAlerts): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $orderAlerts->getPreferencesPayloadForUser($request->user()),
        ]);
    }

    /**
     * Update operational order alert preferences for the authenticated user.
     */
    public function updatePreferences(Request $request, OrderAlertService $orderAlerts): JsonResponse
    {
        $validated = $request->validate([
            'enabled' => 'sometimes|boolean',
            'online_orders' => 'sometimes|boolean',
            'pos_orders' => 'sometimes|boolean',
            'station_filter' => 'sometimes|in:smart,all',
            'loyalty_and_vip' => 'sometimes|boolean',
            'announcements_and_promos' => 'sometimes|boolean',
            'featured_origins' => 'sometimes|boolean',
            'staff_reminders' => 'sometimes|boolean',
            'quiet_hours_enabled' => 'sometimes|boolean',
            'quiet_hours_start' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'quiet_hours_end' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Alert preferences saved.',
            'data' => $orderAlerts->updatePreferencesForUser($request->user(), $validated),
        ]);
    }
}