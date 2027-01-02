<?php

namespace App\Http\Controllers\Api;

use App\Models\Attendance;
use App\Models\Employee;
use App\Models\User;
use App\Services\AttendanceGeofenceService;
use App\Services\AuditLogService;
use App\Services\EmployeeRoleSyncService;
use App\Services\StationDutyGateService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Carbon\Carbon;

class AttendanceController extends BaseController
{
    /**
     * Get attendance records
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function index(Request $request)
    {
        try {
            $query = Attendance::with(['employee.user.roles']);

            // Filter by employee
            if ($request->has('employee_id')) {
                $query->where('employee_id', $request->input('employee_id'));
            } else {
                app(EmployeeRoleSyncService::class)->syncAll();
                $query->whereIn('employee_id', EmployeeRoleSyncService::rosterQuery()->select('id'));
            }

            // Filter by specific date or date range
            if ($request->filled('date')) {
                $query->whereDate('date', $request->input('date'));
            }
            if ($request->has('start_date')) {
                $query->whereDate('date', '>=', $request->input('start_date'));
            }
            if ($request->has('end_date')) {
                $query->whereDate('date', '<=', $request->input('end_date'));
            }

            // Filter by status
            if ($request->has('status')) {
                $query->where('status', $request->input('status'));
            }

            $attendances = $query->orderBy('date', 'desc')->paginate(50);

            return $this->sendResponse($attendances, 'Attendance records retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve attendance records', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Clock in
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function clockIn(Request $request)
    {
        try {
            $user = Auth::user();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            if (!$employee) {
                return $this->sendError('Employee profile not found', 404);
            }

            $todayStr = Carbon::now('Asia/Manila')->toDateString();

            // Check if already clocked in today
            /** @var \Illuminate\Database\Eloquent\Builder<Attendance> $attendanceQuery */
            $attendanceQuery = Attendance::query();
            /** @var Attendance|null $attendance */
            $attendance = $attendanceQuery
                ->where('employee_id', $employee->id)
                ->whereDate('date', $todayStr)
                ->first();

            if ($attendance && $attendance->clock_in) {
                return $this->sendError('Already clocked in today', 400);
            }

            $geofence = app(AttendanceGeofenceService::class);
            $geoCfg = $geofence->getConfig();
            $clockInMeta = [
                'clock_in_latitude' => null,
                'clock_in_longitude' => null,
                'clock_in_distance_meters' => null,
                'clock_in_accuracy_meters' => null,
            ];

            if ($geoCfg['enabled']) {
                $missingMsg = 'Location access is required to clock in. Please enable GPS/location services and try again.';
                try {
                    $validated = $request->validate(
                        [
                            'latitude' => 'required|numeric|between:-90,90',
                            'longitude' => 'required|numeric|between:-180,180',
                            'accuracy' => 'nullable|numeric|min:0|max:100000',
                        ],
                        [
                            'latitude.required' => $missingMsg,
                            'longitude.required' => $missingMsg,
                            'latitude.numeric' => $missingMsg,
                            'longitude.numeric' => $missingMsg,
                        ]
                    );
                } catch (ValidationException $e) {
                    return $this->sendValidationError($e->errors(), $missingMsg);
                }

                $eval = $geofence->evaluate(
                    (float) $validated['latitude'],
                    (float) $validated['longitude'],
                    isset($validated['accuracy']) ? (float) $validated['accuracy'] : null
                );

                if (!$eval['allowed']) {
                    $radiusLabel = $geofence->formatDistance($eval['radius_meters']);
                    $distLabel = $geofence->formatDistance($eval['distance_meters']);

                    try {
                        app(AuditLogService::class)->record(
                            'security',
                            'clock_in_geofence_blocked',
                            "Blocked clock-in for {$user->email}: {$distLabel} from {$eval['shop_name']} (limit {$radiusLabel})",
                            $request,
                            $user,
                            Employee::class,
                            $employee->id,
                            [
                                'employee_id' => $employee->id,
                                'distance_meters' => $eval['distance_meters'],
                                'radius_meters' => $eval['radius_meters'],
                                'latitude' => (float) $validated['latitude'],
                                'longitude' => (float) $validated['longitude'],
                                'accuracy_meters' => $eval['accuracy_meters'],
                            ],
                            'warning'
                        );
                    } catch (\Throwable) {
                        // Never mask the geofence denial if audit logging fails
                    }

                    return $this->sendError(
                        "You must be within {$radiusLabel} of {$eval['shop_name']} to clock in. You are currently {$distLabel} away.",
                        403,
                        [
                            'code' => 'OUTSIDE_GEOFENCE',
                            'distance_meters' => $eval['distance_meters'],
                            'radius_meters' => $eval['radius_meters'],
                            'shop_latitude' => $eval['shop_latitude'],
                            'shop_longitude' => $eval['shop_longitude'],
                        ]
                    );
                }

                $clockInMeta = [
                    'clock_in_latitude' => (float) $validated['latitude'],
                    'clock_in_longitude' => (float) $validated['longitude'],
                    'clock_in_distance_meters' => $eval['distance_meters'],
                    'clock_in_accuracy_meters' => $eval['accuracy_meters'],
                ];
            }

            // Create or update attendance
            if (!$attendance) {
                $attendance = Attendance::create(array_merge([
                    'employee_id' => $employee->id,
                    'date' => $todayStr,
                    'clock_in' => now(),
                    'status' => 'present',
                ], $clockInMeta));
            } else {
                $attendance->clock_in = now();
                $attendance->status = 'present';
                $attendance->fill($clockInMeta);
                $attendance->save();
            }

            return $this->sendResponse($attendance, 'Clocked in successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to clock in', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Clock out
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function clockOut(Request $request)
    {
        try {
            $user = Auth::user();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            if (!$employee) {
                return $this->sendError('Employee profile not found', 404);
            }

            $todayStr = Carbon::now('Asia/Manila')->toDateString();

            /** @var \Illuminate\Database\Eloquent\Builder<Attendance> $attendanceQuery */
            $attendanceQuery = Attendance::query();
            /** @var Attendance|null $attendance */
            $attendance = $attendanceQuery
                ->where('employee_id', $employee->id)
                ->whereDate('date', $todayStr)
                ->first();

            if (!$attendance || !$attendance->clock_in) {
                return $this->sendError('Must clock in first', 400);
            }

            if ($attendance->clock_out) {
                return $this->sendError('Already clocked out today', 400);
            }

            $attendance->clock_out = now();
            $attendance->save();

            return $this->sendResponse($attendance, 'Clocked out successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to clock out', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Mark attendance manually (for managers)
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function markAttendance(Request $request)
    {
        try {
            $request->validate([
                'employee_id' => 'required|exists:employees,id',
                'date' => 'required|date',
                'status' => 'required|in:present,absent,late,half_day,on_leave',
                'clock_in' => 'nullable|date_format:H:i',
                'clock_out' => 'nullable|date_format:H:i',
                'notes' => 'nullable|string|max:500',
            ]);

            $dateStr = Carbon::parse($request->input('date'))->format('Y-m-d');
            /** @var \Illuminate\Database\Eloquent\Builder<Attendance> $attendanceQuery */
            $attendanceQuery = Attendance::query();
            /** @var Attendance|null $attendance */
            $attendance = $attendanceQuery
                ->where('employee_id', $request->input('employee_id'))
                ->whereDate('date', $dateStr)
                ->first();

            $payload = [
                'employee_id' => $request->input('employee_id'),
                'date' => $dateStr,
                'clock_in' => $request->input('clock_in') ? Carbon::parse($dateStr . ' ' . $request->input('clock_in')) : null,
                'clock_out' => $request->input('clock_out') ? Carbon::parse($dateStr . ' ' . $request->input('clock_out')) : null,
                'status' => $request->input('status'),
                'notes' => $request->input('notes'),
            ];

            if ($attendance) {
                $attendance->update($payload);
            } else {
                $attendance = Attendance::create($payload);
            }

            $attendance->load('employee.user');

            return $this->sendResponse($attendance, 'Attendance marked successfully');

        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to mark attendance', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get attendance summary
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getSummary(Request $request)
    {
        try {
            // If no parameters provided, return today's summary for all employees
            if (!$request->has('employee_id') && !$request->has('month')) {
                app(EmployeeRoleSyncService::class)->syncAll();
                $today = Carbon::now('Asia/Manila')->startOfDay();
                $rosterIds = EmployeeRoleSyncService::rosterQuery()->select('id');

                /** @var \Illuminate\Database\Eloquent\Builder<Attendance> $attendanceQuery */
                $attendanceQuery = Attendance::query();
                $attendances = $attendanceQuery
                    ->whereDate('date', $today->toDateString())
                    ->whereIn('employee_id', $rosterIds)
                    ->get();

                $summary = [
                    'present_today' => $attendances->where('status', 'present')->count(),
                    'absent_today' => $attendances->where('status', 'absent')->count(),
                    'late_today' => $attendances->where('status', 'late')->count(),
                    'total_employees' => EmployeeRoleSyncService::rosterQuery()->count(),
                    'on_leave_today' => $attendances->where('status', 'on_leave')->count(),
                    'half_day_today' => $attendances->where('status', 'half_day')->count(),
                ];

                return $this->sendResponse($summary, 'Today\'s attendance summary retrieved successfully');
            }

            // Original validation for specific employee/month summary
            $request->validate([
                'employee_id' => 'required|exists:employees,id',
                'month' => 'required|date_format:Y-m',
            ]);

            $startDate = Carbon::parse($request->input('month') . '-01')->startOfMonth();
            $endDate = $startDate->copy()->endOfMonth();

            $attendances = Attendance::where('employee_id', $request->input('employee_id'))
                ->whereBetween('date', [$startDate, $endDate])
                ->get();

            $summary = [
                'total_days' => $attendances->count(),
                'present' => $attendances->where('status', 'present')->count(),
                'absent' => $attendances->where('status', 'absent')->count(),
                'late' => $attendances->where('status', 'late')->count(),
                'half_day' => $attendances->where('status', 'half_day')->count(),
                'on_leave' => $attendances->where('status', 'on_leave')->count(),
                'total_hours' => round($attendances->sum('hours_worked'), 2),
            ];

            return $this->sendResponse($summary, 'Attendance summary retrieved successfully');

        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve attendance summary', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get authenticated employee's attendance status (today + recent history)
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getMyAttendance(Request $request)
    {
        try {
            $user = $request->user();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            $geofenceConfig = app(AttendanceGeofenceService::class)->publicConfig();

            if (!$employee) {
                if ($user && $user->hasAnyRole(['admin', 'super-admin'])) {
                    return $this->sendResponse([
                        'today' => null,
                        'history' => [],
                        'stats' => [
                            'present' => 0,
                            'late' => 0,
                            'absent' => 0,
                            'total_hours' => 0,
                        ],
                        'geofence' => $geofenceConfig,
                    ], 'My attendance retrieved successfully');
                }
                return $this->sendError('Employee record not found', 404);
            }

            $today = Carbon::now('Asia/Manila')->startOfDay();
            $todayStr = $today->toDateString();
            $startOfMonthStr = $today->copy()->startOfMonth()->toDateString();

            // Today's record
            $todayRecord = Attendance::query()
                ->where('employee_id', $employee->id)
                ->whereDate('date', $todayStr)
                ->first();

            // Recent history – last 14 days (excluding today)
            $history = Attendance::query()
                ->where('employee_id', $employee->id)
                ->whereDate('date', '<', $todayStr)
                ->orderBy('date', 'desc')
                ->limit(14)
                ->get();

            // Monthly stats for current month
            $monthRecords = Attendance::query()
                ->where('employee_id', $employee->id)
                ->whereDate('date', '>=', $startOfMonthStr)
                ->whereDate('date', '<=', $todayStr)
                ->get();

            $stats = [
                'present'     => $monthRecords->where('status', 'present')->count(),
                'late'        => $monthRecords->where('status', 'late')->count(),
                'absent'      => $monthRecords->where('status', 'absent')->count(),
                'total_hours' => round($monthRecords->sum('hours_worked'), 1),
            ];

            return $this->sendResponse([
                'today'    => $todayRecord,
                'history'  => $history,
                'stats'    => $stats,
                'geofence' => $geofenceConfig,
            ], 'My attendance retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve attendance', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Evaluate the authenticated user's on-duty access status for POS, Barista Queue, or Kitchen KDS.
     *
     * @param Request $request
     * @param StationDutyGateService $gate
     * @return \Illuminate\Http\JsonResponse
     */
    public function getDutyStatus(Request $request, StationDutyGateService $gate)
    {
        $station = strtolower(trim((string) $request->query('station', 'pos')));
        if (!in_array($station, ['pos', 'barista', 'kitchen'], true)) {
            $station = 'pos';
        }

        return $this->sendResponse(
            $gate->evaluate($request->user(), $station),
            'Duty status retrieved successfully'
        );
    }

    /**
     * Update attendance record
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request, $id)
    {
        try {
            // Only managers and admins can update attendance records
            /** @var User|null $user */
            $user = Auth::user();

            if (!$user || !\App\Http\Middleware\EnsureRolePermission::allows($user, 'manage employees', ['manager', 'workforce-manager', 'admin', 'super-admin'])) {
                return $this->sendError('Unauthorized', 403);
            }

            $attendance = Attendance::find($id);

            if (!$attendance) {
                return $this->sendError('Attendance record not found', 404);
            }

            // Only allow updates if not yet approved (to maintain audit integrity)
            if ($attendance->status === 'approved') {
                return $this->sendError('Cannot update approved attendance record', 400);
            }

            $request->validate([
                'employee_id' => 'sometimes|exists:employees,id',
                'date' => 'sometimes|date',
                'status' => 'sometimes|in:present,absent,late,half_day,on_leave',
                'clock_in' => 'nullable|date_format:H:i',
                'clock_out' => 'nullable|date_format:H:i',
                'notes' => 'nullable|string|max:500',
            ]);

            if ($request->has('employee_id')) {
                $attendance->employee_id = $request->input('employee_id');
            }

            if ($request->has('date')) {
                $attendance->date = $request->input('date');
            }

            if ($request->has('status')) {
                $attendance->status = $request->input('status');
            }

            if ($request->has('clock_in')) {
                $attendance->clock_in = $request->input('clock_in') ?
                    Carbon::parse($attendance->date . ' ' . $request->input('clock_in')) : null;
            }

            if ($request->has('clock_out')) {
                $attendance->clock_out = $request->input('clock_out') ?
                    Carbon::parse($attendance->date . ' ' . $request->input('clock_out')) : null;
            }

            if ($request->has('notes')) {
                $attendance->notes = $request->input('notes');
            }

            $attendance->save();

            $attendance->load('employee.user');

            return $this->sendResponse($attendance, 'Attendance record updated successfully');

        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update attendance record', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete attendance record
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function destroy($id)
    {
        try {
            // Only managers and admins can delete attendance records
            /** @var User|null $user */
            $user = Auth::user();

            if (!$user || !\App\Http\Middleware\EnsureRolePermission::allows($user, 'manage employees', ['manager', 'workforce-manager', 'admin', 'super-admin'])) {
                return $this->sendError('Unauthorized', 403);
            }

            $attendance = Attendance::find($id);

            if (!$attendance) {
                return $this->sendError('Attendance record not found', 404);
            }

            // Only allow deletion if not yet approved (to maintain audit integrity)
            if ($attendance->status === 'approved') {
                return $this->sendError('Cannot delete approved attendance record', 400);
            }

            $attendance->delete();

            return $this->sendResponse([], 'Attendance record deleted successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to delete attendance record', 500, ['error' => $e->getMessage()]);
        }
    }
}