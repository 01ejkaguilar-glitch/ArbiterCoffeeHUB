<?php

namespace App\Http\Controllers\Api;

use App\Models\SystemConfig;
use App\Http\Middleware\CacheResponse;
use App\Services\AuditLogService;
use App\Services\CompanyGuideService;
use App\Services\OperatingHoursService;
use Illuminate\Http\Request;

class SystemConfigController extends BaseController
{
    private const PROTECTED_KEYS = [
        'operating_hours',
        'operating_hours_overrides',
        'contact_info',
        'delivery_fee',
        'gcash_payment',
        'arbiter_pass_config',
        'attendance_geofence',
        'station_duty_gate',
        'reminder_automation',
        'combo_set_config',
        'company_guide',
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
    public function getOperatingHours(OperatingHoursService $hours)
    {
        try {
            return $this->sendResponse($hours->getPublicPayload(), 'Operating hours retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve operating hours', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Save advance temporary/holiday operating hours overrides and optionally publish an announcement.
     */
    public function updateOperatingHoursOverrides(Request $request, OperatingHoursService $hours)
    {
        try {
            $validated = $request->validate([
                'overrides' => 'required|array|max:60',
                'overrides.*.id' => 'nullable|string|max:64',
                'overrides.*.label' => 'required|string|max:120',
                'overrides.*.start_date' => 'required|date_format:Y-m-d',
                'overrides.*.end_date' => 'required|date_format:Y-m-d|after_or_equal:overrides.*.start_date',
                'overrides.*.is_open' => 'required|boolean',
                'overrides.*.open' => 'nullable|date_format:H:i',
                'overrides.*.close' => 'nullable|date_format:H:i',
                'overrides.*.note' => 'nullable|string|max:300',
                'announce_override_id' => 'nullable|string|max:64',
            ]);

            foreach ($validated['overrides'] as $idx => $item) {
                if (!empty($item['is_open'])) {
                    $open = trim((string) ($item['open'] ?? ''));
                    $close = trim((string) ($item['close'] ?? ''));
                    if ($open === '' || $close === '') {
                        return $this->sendValidationError([
                            "overrides.{$idx}.open" => ['Opening and closing times are required for custom hours.'],
                        ]);
                    }
                    if ($close <= $open) {
                        return $this->sendValidationError([
                            "overrides.{$idx}.close" => ['Closing time must be later than opening time.'],
                        ]);
                    }
                }
            }

            $saved = $hours->saveOverrides($validated['overrides']);

            $announcement = null;
            $announceId = trim((string) ($validated['announce_override_id'] ?? ''));
            if ($announceId !== '') {
                $target = collect($saved)->first(fn (array $o) => $o['id'] === $announceId);
                if ($target) {
                    $announcement = $hours->publishAnnouncementForOverride($target, $request->user());
                }
            }

            app(AuditLogService::class)->record(
                'system',
                'operating_hours_overrides_updated',
                sprintf(
                    'Updated temporary operating hours schedule (%d entries%s)',
                    count($saved),
                    $announcement ? ', announcement published' : ''
                ),
                $request,
                $request->user(),
                SystemConfig::class,
                OperatingHoursService::OVERRIDES_KEY,
                [
                    'count' => count($saved),
                    'announcement_id' => $announcement?->id,
                ],
                'info'
            );

            return $this->sendResponse([
                'overrides' => $saved,
                'announcement' => $announcement,
            ], $announcement
                ? 'Temporary schedule saved and announcement published.'
                : 'Temporary operating hours saved successfully.');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to save temporary operating hours', 500, ['error' => $e->getMessage()]);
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
     * Get the editable Company Guide (quick reminders, bar SOPs, and barista role handbook).
     */
    public function getCompanyGuide(CompanyGuideService $guide)
    {
        return $this->sendResponse($guide->getGuide(), 'Company guide retrieved successfully');
    }

    /**
     * Update the Company Guide (admin settings).
     */
    public function updateCompanyGuide(Request $request, CompanyGuideService $guide)
    {
        try {
            $validated = $request->validate([
                'quick_reminders' => 'required|array|max:30',
                'quick_reminders.*.label' => 'required|string|max:80',
                'quick_reminders.*.text' => 'required|string|max:400',
                'sop_rules' => 'required|array|min:1|max:50',
                'sop_rules.*.title' => 'required|string|max:140',
                'sop_rules.*.points' => 'required|array|min:1|max:30',
                'sop_rules.*.points.*' => 'required|string|max:500',
                'role_handbook' => 'required|array',
                'role_handbook.title' => 'required|string|max:140',
                'role_handbook.location' => 'nullable|string|max:180',
                'role_handbook.summary' => 'required|string|max:1200',
                'role_handbook.responsibilities' => 'required|array|max:40',
                'role_handbook.responsibilities.*' => 'required|string|max:400',
                'role_handbook.requirements' => 'required|array|max:40',
                'role_handbook.requirements.*' => 'required|string|max:400',
            ]);

            $saved = $guide->saveGuide($validated);

            app(AuditLogService::class)->record(
                'system',
                'company_guide_updated',
                sprintf(
                    'Updated Company Guide (%d reminders, %d SOP rules)',
                    count($saved['quick_reminders']),
                    count($saved['sop_rules'])
                ),
                $request,
                $request->user(),
                SystemConfig::class,
                CompanyGuideService::CONFIG_KEY,
                [
                    'reminders_count' => count($saved['quick_reminders']),
                    'sop_rules_count' => count($saved['sop_rules']),
                ],
                'info'
            );

            return $this->sendResponse($saved, 'Company guide updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update company guide', 500, ['error' => $e->getMessage()]);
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
