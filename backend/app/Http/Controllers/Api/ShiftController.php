<?php

namespace App\Http\Controllers\Api;

use App\Models\Shift;
use App\Models\Employee;
use App\Services\EmployeeRoleSyncService;
use App\Events\ShiftStarted;
use Illuminate\Http\Request;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;

class ShiftController extends BaseController
{
    use CacheTaggingTrait;

    // Cache TTL in seconds
    const CACHE_TTL = 300; // 5 minutes (shift data changes infrequently)

    /**
     * Get shifts
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function index(Request $request)
    {
        try {
            // Create cache key based on request parameters
            $cacheKey = 'shifts_list_' . md5(json_encode($request->all()));

            // Try to get from cache with hit/miss tracking
            $shifts = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($request) {
                $query = Shift::with(['employee.user.roles']);

                // Filter by employee
                if ($request->has('employee_id')) {
                    $query->where('employee_id', $request->input('employee_id'));
                }

                // Filter by date range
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

                return $query->orderBy('date', 'asc')->orderBy('start_time', 'asc')->paginate(50);
            }, ['shifts']);

            return $this->sendResponse($shifts, 'Shifts retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve shifts', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get single shift
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function show($id)
    {
        try {
            // Create cache key for individual shift
            $cacheKey = 'shift_' . $id;

            $shift = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($id) {
                return Shift::with(['employee.user'])->findOrFail($id);
            }, ['shifts']);

            return $this->sendResponse($shift, 'Shift retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Shift not found', 404, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create new shift
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function store(Request $request)
    {
        try {
            $request->validate([
                'employee_id' => 'required|exists:employees,id',
                'date' => 'required|date',
                'start_time' => 'required|date_format:H:i',
                'end_time' => 'required|date_format:H:i|after:start_time',
                'position' => 'nullable|string|max:100',
                'notes' => 'nullable|string|max:500',
            ]);

            // Check for overlapping shifts
            $startDateTime = Carbon::parse($request->input('date') . ' ' . $request->input('start_time'));
            $endDateTime = Carbon::parse($request->input('date') . ' ' . $request->input('end_time'));

            $overlap = Shift::where('employee_id', $request->input('employee_id'))
                ->where('date', $request->input('date'))
                ->where('status', '!=', 'cancelled')
                ->where(function($query) use ($startDateTime, $endDateTime) {
                    $query->whereBetween('start_time', [$startDateTime, $endDateTime])
                        ->orWhereBetween('end_time', [$startDateTime, $endDateTime])
                        ->orWhere(function($q) use ($startDateTime, $endDateTime) {
                            $q->where('start_time', '<=', $startDateTime)
                              ->where('end_time', '>=', $endDateTime);
                        });
                })
                ->exists();

            if ($overlap) {
                return $this->sendError('Shift overlaps with existing shift for this employee', 400);
            }

            $shift = Shift::create([
                'employee_id' => $request->input('employee_id'),
                'date' => $request->input('date'),
                'start_time' => $startDateTime,
                'end_time' => $endDateTime,
                'position' => $request->input('position'),
                'notes' => $request->input('notes'),
            ]);

            $shift->load('employee.user');

            if ($shift->employee?->user) {
                try {
                    $shift->employee->user->notify(new \App\Notifications\AppAlertNotification(
                        title: 'New Shift Scheduled',
                        message: sprintf(
                            'Shift on %s from %s to %s.',
                            Carbon::parse($shift->date)->format('M j, Y'),
                            Carbon::parse($shift->start_time)->format('g:i A'),
                            Carbon::parse($shift->end_time)->format('g:i A'),
                        ),
                        type: 'shift_assigned',
                        actionUrl: '/staff/me',
                        actionLabel: 'View Shift',
                        tag: 'shift-' . $shift->id,
                        data: ['shift_id' => $shift->id],
                    ));
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('Failed to notify employee of new shift', [
                        'shift_id' => $shift->id,
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            // Clear shift cache when creating new shift
            $this->clearTaggedCache(['shifts']);

            return $this->sendResponse($shift, 'Shift created successfully', 201);

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to create shift', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update shift
     *
     * @param \Illuminate\Http\Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request, $id)
    {
        try {
            $request->validate([
                'employee_id' => 'sometimes|exists:employees,id',
                'date' => 'sometimes|date',
                'start_time' => 'date_format:H:i',
                'end_time' => 'date_format:H:i|after:start_time',
                'position' => 'nullable|string|max:100',
                'status' => 'in:scheduled,confirmed,completed,cancelled',
                'notes' => 'nullable|string|max:500',
            ]);

            $shift = Shift::findOrFail($id);

            $targetEmployeeId = $request->input('employee_id', $shift->employee_id);
            $targetDate = Carbon::parse($request->input('date', $shift->date->toDateString()));
            $targetStartTime = $request->input('start_time', $shift->start_time->format('H:i'));
            $targetEndTime = $request->input('end_time', $shift->end_time->format('H:i'));

            // Check for overlapping shifts when any scheduling field changes
            $overlap = Shift::where('employee_id', $targetEmployeeId)
                ->where('date', $targetDate->toDateString())
                ->where('status', '!=', 'cancelled')
                ->where('id', '!=', $shift->id)
                ->where(function($query) use ($targetDate, $targetStartTime, $targetEndTime) {
                    $startDateTime = Carbon::parse($targetDate->toDateString() . ' ' . $targetStartTime);
                    $endDateTime = Carbon::parse($targetDate->toDateString() . ' ' . $targetEndTime);

                    $query->whereBetween('start_time', [$startDateTime, $endDateTime])
                        ->orWhereBetween('end_time', [$startDateTime, $endDateTime])
                        ->orWhere(function($q) use ($startDateTime, $endDateTime) {
                            $q->where('start_time', '<=', $startDateTime)
                              ->where('end_time', '>=', $endDateTime);
                        });
                })
                ->exists();

            if ($overlap) {
                return $this->sendError('Shift overlaps with existing shift for this employee', 400);
            }

            $shift->employee_id = $targetEmployeeId;
            $shift->date = $targetDate->toDateString();
            $shift->start_time = Carbon::parse($targetDate->toDateString() . ' ' . $targetStartTime);
            $shift->end_time = Carbon::parse($targetDate->toDateString() . ' ' . $targetEndTime);
            $shift->fill($request->only(['position', 'status', 'notes']));
            $shift->save();

            // Broadcast ShiftStarted event when status changes to 'confirmed'
            if ($request->has('status') && $request->input('status') === 'confirmed') {
                event(new ShiftStarted($shift));
            }

            $shift->load('employee.user');

            // Clear shift cache when updating shift
            $this->clearTaggedCache(['shifts']);

            return $this->sendResponse($shift, 'Shift updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update shift', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete shift
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function destroy($id)
    {
        try {
            $shift = Shift::findOrFail($id);
            $shift->delete();

            // Clear shift cache when deleting shift
            $this->clearTaggedCache(['shifts']);

            return $this->sendResponse(null, 'Shift deleted successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to delete shift', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get weekly schedule
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getWeeklySchedule(Request $request)
    {
        try {
            $request->validate([
                'week_start' => 'required|date',
            ]);

            // Create cache key for weekly schedule
            $cacheKey = 'weekly_schedule_' . $request->input('week_start');

            $schedule = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($request) {
                app(EmployeeRoleSyncService::class)->syncAll();
                $startDate = Carbon::parse($request->input('week_start'))->startOfWeek();
                $endDate = $startDate->copy()->endOfWeek();

                $shifts = Shift::with(['employee.user.roles'])
                    ->whereIn('employee_id', EmployeeRoleSyncService::rosterQuery()->select('id'))
                    ->whereBetween('date', [$startDate, $endDate])
                    ->where('status', '!=', 'cancelled')
                    ->orderBy('date', 'asc')
                    ->orderBy('start_time', 'asc')
                    ->get();

                // Group by date
                return $shifts->groupBy(function($shift) {
                    return $shift->date;
                });
            }, ['shifts']);

            return $this->sendResponse($schedule, 'Weekly schedule retrieved successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve weekly schedule', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get the authenticated barista's own shifts
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getMyShifts(Request $request)
    {
        try {
            $user = $request->user();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            if (!$employee) {
                if ($user && $user->hasAnyRole(['admin', 'super-admin'])) {
                    return $this->sendResponse([], 'My shifts retrieved successfully');
                }
                return $this->sendError('Employee record not found', 404);
            }

            // Create cache key for user's shifts
            $cacheKey = 'my_shifts_' . $employee->id . '_' . md5(json_encode($request->all()));

            $shifts = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($request, $employee) {
                $query = Shift::where('employee_id', $employee->id);

                // Optional month/year filter
                if ($request->has('month') && $request->has('year')) {
                    $query->whereMonth('date', $request->input('month'))
                          ->whereYear('date', $request->input('year'));
                }

                return $query->orderBy('date', 'asc')
                            ->orderBy('start_time', 'asc')
                            ->get();
            }, ['shifts']);

            return $this->sendResponse($shifts, 'My shifts retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve shifts', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get employee upcoming shifts
     *
     * @param int $employeeId
     * @return \Illuminate\Http\JsonResponse
     */
    public function getEmployeeShifts($employeeId)
    {
        try {
            // Create cache key for employee's upcoming shifts
            $cacheKey = 'employee_upcoming_shifts_' . $employeeId;

            $shifts = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($employeeId) {
                return Shift::where('employee_id', $employeeId)
                    ->where('date', '>=', now())
                    ->where('status', '!=', 'cancelled')
                    ->orderBy('date', 'asc')
                    ->orderBy('start_time', 'asc')
                    ->get();
            }, ['shifts']);

            return $this->sendResponse($shifts, 'Employee shifts retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve employee shifts', 500, ['error' => $e->getMessage()]);
        }
    }
}