<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Shift;
use App\Models\SystemConfig;
use App\Models\User;
use Carbon\Carbon;

class StationDutyGateService
{
    public const CONFIG_KEY = 'station_duty_gate';

    public const SHOP_TIMEZONE = 'Asia/Manila';

    public const MODES = ['off', 'clock_in_only', 'clock_in_and_shift'];

    public const DEFAULT_MODE = 'clock_in_only';

    public const DEFAULT_EARLY_GRACE_MINUTES = 15;

    public const DEFAULT_LATE_GRACE_MINUTES = 30;

    public const ADMIN_EXEMPT_ROLES = ['admin', 'super-admin'];

    /**
     * @return array{
     *     mode: string,
     *     early_grace_minutes: int,
     *     late_grace_minutes: int,
     *     exempt_admins: bool,
     *     require_shift_when_unscheduled: bool,
     *     kill_switch_enabled: bool,
     *     effective_mode: string
     * }
     */
    public function getConfig(): array
    {
        $raw = null;
        try {
            $raw = SystemConfig::getValue(self::CONFIG_KEY);
        } catch (\Throwable) {
            $raw = null;
        }

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        $cfg = is_array($raw) ? $raw : [];

        $mode = isset($cfg['mode']) && is_string($cfg['mode']) && in_array($cfg['mode'], self::MODES, true)
            ? $cfg['mode']
            : self::DEFAULT_MODE;

        $earlyGrace = isset($cfg['early_grace_minutes']) && is_numeric($cfg['early_grace_minutes'])
            ? max(0, min(120, (int) round((float) $cfg['early_grace_minutes'])))
            : self::DEFAULT_EARLY_GRACE_MINUTES;

        $lateGrace = isset($cfg['late_grace_minutes']) && is_numeric($cfg['late_grace_minutes'])
            ? max(0, min(180, (int) round((float) $cfg['late_grace_minutes'])))
            : self::DEFAULT_LATE_GRACE_MINUTES;

        $exemptAdmins = array_key_exists('exempt_admins', $cfg) ? (bool) $cfg['exempt_admins'] : true;
        $requireShiftWhenUnscheduled = array_key_exists('require_shift_when_unscheduled', $cfg)
            ? (bool) $cfg['require_shift_when_unscheduled']
            : true;

        $killSwitchEnabled = true;
        try {
            $killSwitchEnabled = app(PlatformStatusService::class)->isEnabled('station_duty_gate_enabled', true);
        } catch (\Throwable) {
            $killSwitchEnabled = true;
        }

        return [
            'mode' => $mode,
            'early_grace_minutes' => $earlyGrace,
            'late_grace_minutes' => $lateGrace,
            'exempt_admins' => $exemptAdmins,
            'require_shift_when_unscheduled' => $requireShiftWhenUnscheduled,
            'kill_switch_enabled' => $killSwitchEnabled,
            'effective_mode' => $killSwitchEnabled ? $mode : 'off',
        ];
    }

    /**
     * Evaluate whether a user is allowed to access a staff station right now.
     *
     * @return array{
     *     allowed: bool,
     *     enforced: bool,
     *     bypassed: bool,
     *     bypass_reason: string|null,
     *     code: string|null,
     *     message: string,
     *     can_clock_in_to_unlock: bool,
     *     station: string,
     *     mode: string,
     *     config: array<string, mixed>,
     *     clock_in: string|null,
     *     clock_out: string|null,
     *     shift: array<string, mixed>|null,
     *     minutes_until_lock: int|null,
     *     geofence: array<string, mixed>
     * }
     */
    public function evaluate(User $user, string $station = 'pos', ?Carbon $now = null): array
    {
        $station = in_array($station, ['pos', 'barista', 'kitchen'], true) ? $station : 'pos';
        $stationLabel = match ($station) {
            'pos' => 'Point of Sale',
            'barista' => 'Barista Queue',
            'kitchen' => 'Kitchen KDS',
            default => 'Staff Station',
        };

        $cfg = $this->getConfig();
        $localNow = ($now ? $now->copy() : Carbon::now(self::SHOP_TIMEZONE))->setTimezone(self::SHOP_TIMEZONE);
        $todayStr = $localNow->toDateString();

        $publicConfig = [
            'mode' => $cfg['mode'],
            'early_grace_minutes' => $cfg['early_grace_minutes'],
            'late_grace_minutes' => $cfg['late_grace_minutes'],
            'exempt_admins' => $cfg['exempt_admins'],
            'require_shift_when_unscheduled' => $cfg['require_shift_when_unscheduled'],
            'kill_switch_enabled' => $cfg['kill_switch_enabled'],
        ];

        $geofence = app(AttendanceGeofenceService::class)->publicConfig();

        $employee = null;
        $attendance = null;
        $selectedShiftPayload = null;
        $matchedShiftWindow = null;
        $hasShiftsToday = false;

        try {
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);
        } catch (\Throwable) {
            $employee = null;
        }

        if ($employee) {
            $attendance = Attendance::query()
                ->where('employee_id', $employee->id)
                ->whereDate('date', $todayStr)
                ->first();

            $shifts = Shift::query()
                ->where('employee_id', $employee->id)
                ->whereDate('date', $todayStr)
                ->whereNotIn('status', ['cancelled'])
                ->orderBy('start_time')
                ->get();

            $hasShiftsToday = $shifts->isNotEmpty();

            if ($hasShiftsToday) {
                $windows = [];
                foreach ($shifts as $shift) {
                    if (!$shift->start_time || !$shift->end_time) {
                        continue;
                    }
                    $start = Carbon::parse($todayStr . ' ' . $shift->start_time->format('H:i:s'), self::SHOP_TIMEZONE);
                    $end = Carbon::parse($todayStr . ' ' . $shift->end_time->format('H:i:s'), self::SHOP_TIMEZONE);
                    if ($end->lessThanOrEqualTo($start)) {
                        $end->addDay();
                    }
                    $windowStart = $start->copy()->subMinutes($cfg['early_grace_minutes']);
                    $windowEnd = $end->copy()->addMinutes($cfg['late_grace_minutes']);
                    $inWindow = $localNow->betweenIncluded($windowStart, $windowEnd);

                    $entry = [
                        'shift' => $shift,
                        'start' => $start,
                        'end' => $end,
                        'window_start' => $windowStart,
                        'window_end' => $windowEnd,
                        'in_window' => $inWindow,
                    ];
                    $windows[] = $entry;
                    if ($inWindow && $matchedShiftWindow === null) {
                        $matchedShiftWindow = $entry;
                    }
                }

                $displayEntry = $matchedShiftWindow;
                if ($displayEntry === null && $windows !== []) {
                    // Nearest upcoming shift today, else the last shift today
                    foreach ($windows as $entry) {
                        if ($entry['start']->greaterThan($localNow)) {
                            $displayEntry = $entry;
                            break;
                        }
                    }
                    if ($displayEntry === null) {
                        $displayEntry = $windows[count($windows) - 1];
                    }
                }

                if ($displayEntry !== null) {
                    /** @var Shift $s */
                    $s = $displayEntry['shift'];
                    $selectedShiftPayload = [
                        'id' => $s->id,
                        'date' => $todayStr,
                        'start_time' => $displayEntry['start']->format('H:i'),
                        'end_time' => $displayEntry['end']->format('H:i'),
                        'start_label' => $displayEntry['start']->format('g:i A'),
                        'end_label' => $displayEntry['end']->format('g:i A'),
                        'window_start_label' => $displayEntry['window_start']->format('g:i A'),
                        'window_end_label' => $displayEntry['window_end']->format('g:i A'),
                        'position' => $s->position,
                        'status' => $s->status,
                    ];
                }
            }
        }

        $clockInIso = $attendance?->clock_in?->toIso8601String();
        $clockOutIso = $attendance?->clock_out?->toIso8601String();

        $build = function (
            bool $allowed,
            bool $enforced,
            bool $bypassed,
            ?string $bypassReason,
            ?string $code,
            string $message,
            bool $canClockInToUnlock,
            ?int $minutesUntilLock = null
        ) use ($station, $cfg, $publicConfig, $clockInIso, $clockOutIso, $selectedShiftPayload, $geofence): array {
            return [
                'allowed' => $allowed,
                'enforced' => $enforced,
                'bypassed' => $bypassed,
                'bypass_reason' => $bypassReason,
                'code' => $code,
                'message' => $message,
                'can_clock_in_to_unlock' => $canClockInToUnlock,
                'station' => $station,
                'mode' => $cfg['effective_mode'],
                'config' => $publicConfig,
                'clock_in' => $clockInIso,
                'clock_out' => $clockOutIso,
                'shift' => $selectedShiftPayload,
                'minutes_until_lock' => $minutesUntilLock,
                'geofence' => $geofence,
            ];
        };

        // 1. System Admin kill-switch
        if (!$cfg['kill_switch_enabled']) {
            return $build(true, false, true, 'kill_switch_paused', null, "{$stationLabel} duty gate is paused by System Admin.", false);
        }

        // 2. Admin setting mode = off
        if ($cfg['mode'] === 'off') {
            return $build(true, false, true, 'gate_off', null, "{$stationLabel} duty gate is disabled.", false);
        }

        // 3. Admin / Super-Admin exemption
        if ($cfg['exempt_admins'] && $user->hasAnyRole(self::ADMIN_EXEMPT_ROLES)) {
            return $build(true, false, true, 'admin_exempt', null, 'Admin bypass active.', false);
        }

        // 4. Employee profile required for enforcement
        if (!$employee) {
            return $build(
                false,
                true,
                false,
                null,
                'NO_EMPLOYEE_PROFILE',
                "{$stationLabel} is locked. No employee profile is linked to your account. Contact your manager.",
                false
            );
        }

        // 5. Shift window check (when mode = clock_in_and_shift)
        if ($cfg['mode'] === 'clock_in_and_shift') {
            if (!$hasShiftsToday && $cfg['require_shift_when_unscheduled']) {
                return $build(
                    false,
                    true,
                    false,
                    null,
                    'NO_SHIFT_TODAY',
                    "{$stationLabel} is locked. You have no scheduled shift today.",
                    false
                );
            }

            if ($hasShiftsToday && $matchedShiftWindow === null) {
                $windowHint = $selectedShiftPayload
                    ? " Your shift is {$selectedShiftPayload['start_label']} – {$selectedShiftPayload['end_label']} (allowed {$selectedShiftPayload['window_start_label']} – {$selectedShiftPayload['window_end_label']})."
                    : '';

                return $build(
                    false,
                    true,
                    false,
                    null,
                    'OUTSIDE_SHIFT_HOURS',
                    "{$stationLabel} is locked because you are outside your scheduled shift hours.{$windowHint}",
                    false
                );
            }
        }

        // 6. Active attendance check
        if (!$attendance || !$attendance->clock_in) {
            return $build(
                false,
                true,
                false,
                null,
                'NOT_CLOCKED_IN',
                "{$stationLabel} is locked. Clock in at the shop to unlock your station.",
                true
            );
        }

        if ($attendance->clock_out) {
            return $build(
                false,
                true,
                false,
                null,
                'ALREADY_CLOCKED_OUT',
                "{$stationLabel} is locked because you have already clocked out for today.",
                false
            );
        }

        // 7. Allowed on-duty
        $minutesUntilLock = null;
        if ($cfg['mode'] === 'clock_in_and_shift' && $matchedShiftWindow !== null) {
            $minutesUntilLock = max(0, (int) floor($localNow->diffInSeconds($matchedShiftWindow['window_end'], false) / 60));
        }

        return $build(
            true,
            true,
            false,
            null,
            null,
            "{$stationLabel} unlocked — on duty.",
            false,
            $minutesUntilLock
        );
    }
}
