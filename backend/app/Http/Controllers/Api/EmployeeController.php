<?php

namespace App\Http\Controllers\Api;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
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
            $query = Employee::with('user');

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
     * Get active registered users who are not yet linked to an employee record.
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function availableUsers(Request $request)
    {
        try {
            /** @var User $actor */
            $actor = Auth::user();

            $query = User::with('roles')
                ->whereNull('deleted_at')
                ->whereNotIn('id', Employee::select('user_id'));

            if (!$actor->hasRole('super-admin')) {
                $query->whereDoesntHave('roles', function ($q) {
                    $q->where('name', 'super-admin');
                });
            }

            if ($request->filled('search')) {
                $search = $request->input('search');
                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                      ->orWhere('email', 'like', "%{$search}%");
                });
            }

            $users = $query->orderBy('name', 'asc')
                ->get()
                ->map(function (User $u) {
                    $roleNames = $u->getRoleNames()->values()->all();
                    return [
                        'id' => $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                        'role' => $roleNames[0] ?? 'customer',
                        'roles' => $roleNames,
                    ];
                })
                ->values();

            return $this->sendResponse($users, 'Available registered users retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve available users', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create new employee from an existing registered user
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function store(Request $request)
    {
        try {
            $request->validate([
                'user_id' => 'required|integer|exists:users,id,deleted_at,NULL|unique:employees,user_id',
                'position' => 'required|string|max:100',
                'department' => 'nullable|string|max:100',
                'hire_date' => 'required|date',
                'salary' => 'nullable|numeric|min:0',
                'emergency_contact_name' => 'nullable|string|max:255',
                'emergency_contact_phone' => 'nullable|string|max:20',
                'role' => 'required|in:barista,kitchen-staff,workforce-manager,admin',
            ]);

            /** @var User $actor */
            $actor = Auth::user();
            $user = User::findOrFail($request->input('user_id'));

            if ($user->hasRole('super-admin') && !$actor->hasRole('super-admin')) {
                return $this->sendForbidden('Only a super-admin can modify a super-admin account.');
            }

            if ($request->input('role') === 'admin' && !$actor->hasAnyRole(['admin', 'super-admin'])) {
                return $this->sendForbidden('Only an admin can assign the admin role.');
            }

            DB::beginTransaction();

            $previousRoles = $user->getRoleNames()->sort()->values()->all();
            $newRole = $request->input('role');
            $roleChanged = false;
            if ($user->id !== $actor->id) {
                $user->syncRoles([$newRole]);
                $roleChanged = $previousRoles !== [$newRole];
            }

            // Generate employee number safely regardless of prefix/hyphen format
            $latestEmployee = Employee::latest('id')->first();
            $lastNumeric = 0;
            if ($latestEmployee && preg_match('/(\d+)$/', (string) $latestEmployee->employee_number, $matches)) {
                $lastNumeric = (int) $matches[1];
            }
            $employeeNumber = 'EMP' . str_pad($lastNumeric + 1, 5, '0', STR_PAD_LEFT);

            // Create employee record
            $employee = Employee::create([
                'user_id' => $user->id,
                'employee_number' => $employeeNumber,
                'position' => $request->input('position'),
                'department' => $request->input('department'),
                'hire_date' => $request->input('hire_date'),
                'salary' => $request->input('salary'),
                'emergency_contact_name' => $request->input('emergency_contact_name'),
                'emergency_contact_phone' => $request->input('emergency_contact_phone'),
            ]);

            if ($roleChanged) {
                $user->tokens()->delete();
            }

            DB::commit();

            $employee->load('user.roles');

            return $this->sendResponse($employee, 'Employee created successfully', 201);

        } catch (\Illuminate\Validation\ValidationException $e) {
            DB::rollBack();
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->sendError('Failed to create employee', 500, ['error' => $e->getMessage()]);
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
            $stats = [
                'total_employees' => Employee::count(),
                'active_employees' => Employee::where('status', 'active')->count(),
                'on_leave' => Employee::where('status', 'on_leave')->count(),
                'by_position' => Employee::select(['position', DB::raw('count(*) as count')])
                    ->groupBy('position')
                    ->get(),
                'by_department' => Employee::select(['department', DB::raw('count(*) as count')])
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
