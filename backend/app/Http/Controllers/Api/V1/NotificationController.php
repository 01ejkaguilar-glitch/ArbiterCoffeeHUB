<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\PushSubscription;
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
     * Return current user's Web Push subscription status.
     */
    public function subscriptionStatus(Request $request): JsonResponse
    {
        $count = $request->user()->pushSubscriptions()->count();

        return response()->json([
            'success' => true,
            'data' => [
                'subscribed' => $count > 0,
                'count' => $count,
                'vapid_configured' => (bool) config('services.vapid.public_key'),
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
     * Send a test Web Push alert to the authenticated user's subscribed devices.
     */
    public function sendTestPush(Request $request, WebPushService $webPush): JsonResponse
    {
        if (!$webPush->isConfigured()) {
            return response()->json([
                'success' => false,
                'message' => 'Web Push VAPID keys are not configured on the server.',
            ], 503);
        }

        if (!$request->user()->pushSubscriptions()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'No active push subscription found for your account.',
            ], 422);
        }

        $stats = $webPush->sendToUser($request->user(), [
            'title' => 'Arbiter Coffee Shop',
            'body' => 'Device notifications are active on this browser!',
            'url' => '/account/notifications',
            'tag' => 'test-push',
        ]);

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