<?php

namespace App\Http\Controllers\Api;

use App\Models\SystemConfig;
use App\Http\Middleware\CacheResponse;
use App\Services\AuditLogService;
use Illuminate\Http\Request;

class SystemConfigController extends BaseController
{
    private const PROTECTED_KEYS = [
        'operating_hours',
        'contact_info',
        'delivery_fee',
        'gcash_payment',
        'arbiter_pass_config',
        'attendance_geofence',
        'station_duty_gate',
        'reminder_automation',
        'combo_set_config',
    ];
    /**
     * Get all system configurations
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function index()
    {
        try {
            $configs = SystemConfig::all();

            return $this->sendResponse($configs, 'System configurations retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve configurations', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get specific configuration by key
     *
     * @param string $key
     * @return \Illuminate\Http\JsonResponse
     */
    public function show($key)
    {
        try {
            $config = SystemConfig::where('key', $key)->firstOrFail();

            return $this->sendResponse($config, 'Configuration retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Configuration not found', 404);
        }
    }

    /**
     * Update or create configuration
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request)
    {
        try {
            $request->validate([
                'key' => 'required|string|max:255',
                'value' => 'required',
                'type' => 'sometimes|in:json,string,number,boolean',
                'description' => 'sometimes|string',
            ]);

            $config = SystemConfig::setValue(
                $request->input('key'),
                $request->input('value'),
                $request->input('type', 'json'),
                $request->input('description', '')
            );
            CacheResponse::invalidate();

            app(AuditLogService::class)->record(
                'system',
                'system_config_updated',
                "Updated system configuration key \"{$config->key}\"",
                $request,
                $request->user(),
                SystemConfig::class,
                $config->key,
                ['key' => $config->key, 'type' => $config->type],
                'info'
            );

            return $this->sendResponse($config, 'Configuration updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update configuration', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete configuration
     *
     * @param string $key
     * @return \Illuminate\Http\JsonResponse
     */
    public function destroy($key)
    {
        try {
            if (in_array((string) $key, self::PROTECTED_KEYS, true)) {
                return $this->sendError('This core setting cannot be deleted; edit its value instead.', 422);
            }

            $config = SystemConfig::where('key', $key)->firstOrFail();
            $config->delete();
            CacheResponse::invalidate();

            app(AuditLogService::class)->record(
                'system',
                'system_config_deleted',
                "Deleted system configuration key \"{$key}\"",
                request(),
                request()->user(),
                SystemConfig::class,
                $key,
                ['key' => $key],
                'warning'
            );

            return $this->sendResponse(null, 'Configuration deleted successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to delete configuration', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get operating hours
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getOperatingHours()
    {
        try {
            $hours = SystemConfig::getValue('operating_hours', [
                'monday' => ['open' => '08:00', 'close' => '20:00'],
                'tuesday' => ['open' => '08:00', 'close' => '20:00'],
                'wednesday' => ['open' => '08:00', 'close' => '20:00'],
                'thursday' => ['open' => '08:00', 'close' => '20:00'],
                'friday' => ['open' => '08:00', 'close' => '22:00'],
                'saturday' => ['open' => '09:00', 'close' => '22:00'],
                'sunday' => ['open' => '09:00', 'close' => '20:00'],
            ]);

            return $this->sendResponse($hours, 'Operating hours retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve operating hours', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get contact information
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getContactInfo()
    {
        try {
            $contactInfo = SystemConfig::getValue('contact_info', [
                'phone' => '0977 278 8903',
                'email' => 'arbitercoffee.ph@gmail.com',
                'address' => [
                    'street' => 'Behind House, 146 Bagong Bayan 2',
                    'city' => 'Bongabong',
                    'province' => 'Oriental Mindoro',
                    'postal_code' => '5211',
                    'country' => 'Philippines',
                ],
                'social_media' => [
                    'facebook' => 'https://www.facebook.com/profile.php?id=100085413528378',
                    'instagram' => 'https://instagram.com/arbitercoffee.ph',
                    'tiktok' => 'https://tiktok.com/@arbitercoffee.ph',
                ],
                'map_coordinates' => [
                    'latitude' => 12.751724280270828,
                    'longitude' => 121.48253475276138,
                ],
            ]);

            if (is_array($contactInfo)) {
                $deliveryFee = SystemConfig::getValue('delivery_fee', 50);
                $contactInfo['delivery_fee'] = is_numeric($deliveryFee) ? max(0.0, (float) $deliveryFee) : 50.0;

                $gcash = SystemConfig::getValue('gcash_payment', []);
                if (is_string($gcash) && $gcash !== '') {
                    $decoded = json_decode($gcash, true);
                    $gcash = is_array($decoded) ? $decoded : [];
                }
                $gcashArr = is_array($gcash) ? $gcash : [];
                $contactInfo['gcash_number'] = (isset($gcashArr['number']) && is_string($gcashArr['number']) && trim($gcashArr['number']) !== '')
                    ? trim($gcashArr['number'])
                    : (string) ($contactInfo['phone'] ?? '0977 278 8903');
                $contactInfo['gcash_account_name'] = (isset($gcashArr['account_name']) && is_string($gcashArr['account_name']) && trim($gcashArr['account_name']) !== '')
                    ? trim($gcashArr['account_name'])
                    : 'Cyril Fregian Eson';
            }

            return $this->sendResponse($contactInfo, 'Contact information retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve contact information', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get team members
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getTeamMembers()
    {
        try {
            $team = SystemConfig::getValue('team_members', []);

            return $this->sendResponse(is_array($team) ? $team : [], 'Team members retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve team members', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get company timeline
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getCompanyTimeline()
    {
        try {
            $timeline = SystemConfig::getValue('company_timeline', []);

            return $this->sendResponse(is_array($timeline) ? $timeline : [], 'Company timeline retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve company timeline', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get automated reminder settings and 24-hour dispatch summary.
     */
    public function reminderSummary(\App\Services\ReminderService $reminders)
    {
        return $this->sendResponse($reminders->getRecentSummary(), 'Reminder summary retrieved successfully');
    }

    /**
     * Manually trigger scheduled reminder dispatch (admin only).
     */
    public function runRemindersNow(Request $request, \App\Services\ReminderService $reminders)
    {
        $validated = $request->validate([
            'scope' => 'sometimes|in:all,daily,frequent',
        ]);

        $scope = $validated['scope'] ?? 'all';
        $stats = $reminders->dispatchScheduledReminders($scope);

        app(AuditLogService::class)->record(
            'system_control',
            'reminders_dispatched_manual',
            "Manually ran reminders (scope: {$scope}, sent: {$stats['total_sent']})",
            $request,
            $request->user(),
            null,
            null,
            $stats,
            'info',
        );

        return $this->sendResponse([
            'dispatch' => $stats,
            'summary' => $reminders->getRecentSummary(),
        ], "Reminders executed ({$stats['total_sent']} sent).");
    }
}
