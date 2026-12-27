<?php

namespace App\Http\Controllers\Api;

use App\Models\Employee;
use App\Services\EmployeeRoleSyncService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class EmployeeController extends BaseController
{
    /**
     * Get all employees
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function index(Request $request)
    {
        try {
            app(EmployeeRoleSyncService::class)->syncAll();

            $query = EmployeeRoleSyncService::rosterQuery()->with('user.roles');

            // Filter by status
            if ($request->has('status')) {
                $query->where('status', $request->input('status'));
            }

            // Filter by position
            if ($request->has('position')) {
                $query->where('position', $request->input('position'));
            }

            // Filter by department
            if ($request->has('department')) {
                $query->where('department', $request->input('department'));
            }

            $perPage = min(max((int) $request->input('per_page', 20), 1), 100);
            $employees = $query->orderBy('employee_number', 'asc')->paginate($perPage);

            return $this->sendResponse($employees, 'Employees retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve employees', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get single employee
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function show($id)
    {
        try {
            $employee = Employee::with(['user', 'attendances', 'shifts', 'tasks'])->findOrFail($id);

            return $this->sendResponse($employee, 'Employee retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Employee not found', 404, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update employee
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request, $id)
    {
        try {
            $employee = Employee::findOrFail($id);

            $request->validate([
                'name'                    => 'sometimes|string|max:255',
                'email'                   => 'sometimes|email|unique:users,email,' . $employee->user_id,
                'phone'                   => 'nullable|string|max:20',
                'position'                => 'string|max:100',
                'department'              => 'nullable|string|max:100',
                'salary'                  => 'nullable|numeric|min:0',
                'hire_date'               => 'nullable|date',
                'status'                  => 'in:active,on_leave,suspended,terminated,inactive',
                'emergency_contact_name'  => 'nullable|string|max:255',
                'emergency_contact_phone' => 'nullable|string|max:20',
            ]);

            DB::beginTransaction();
            $employee->update($request->only([
                'position',
                'department',
                'hire_date',
                'salary',
                'status',
                'emergency_contact_name',
                'emergency_contact_phone',
            ]));

            // Update user info if provided
            if ($request->has('name') || $request->has('phone') || $request->has('email')) {
                $employee->user->update($request->only(['name', 'phone', 'email']));
            }

            DB::commit();

            $employee->load('user');

            return $this->sendResponse($employee, 'Employee updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            DB::rollBack();
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->sendError('Failed to update employee', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete employee
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function destroy($id)
    {
        try {
            DB::beginTransaction();

            $employee = Employee::findOrFail($id);

            // Remove employee record without deleting the underlying registered user account
            $employee->delete();

            DB::commit();

            return $this->sendResponse(null, 'Employee deleted successfully');
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->sendError('Failed to delete employee', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get employee statistics
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getStatistics()
    {
        try {
            app(EmployeeRoleSyncService::class)->syncAll();

            $roster = EmployeeRoleSyncService::rosterQuery();

            $stats = [
                'total_employees' => (clone $roster)->count(),
                'active_employees' => (clone $roster)->where('status', 'active')->count(),
                'on_leave' => (clone $roster)->where('status', 'on_leave')->count(),
                'by_position' => (clone $roster)->select(['position', DB::raw('count(*) as count')])
                    ->groupBy('position')
                    ->get(),
                'by_department' => (clone $roster)->select(['department', DB::raw('count(*) as count')])
                    ->whereNotNull('department')
                    ->groupBy('department')
                    ->get(),
            ];

            return $this->sendResponse($stats, 'Employee statistics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve statistics', 500, ['error' => $e->getMessage()]);
        }
    }
}
