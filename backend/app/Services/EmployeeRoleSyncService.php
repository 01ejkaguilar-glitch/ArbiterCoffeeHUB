<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class EmployeeRoleSyncService
{
    public const EMPLOYEE_ROLES = [
        'barista',
        'kitchen-staff',
        'workforce-manager',
    ];

    public const ROLE_DEFAULTS = [
        'barista' => [
            'position' => 'Barista',
            'department' => 'Coffee Bar',
        ],
        'kitchen-staff' => [
            'position' => 'Kitchen Staff',
            'department' => 'Kitchen',
        ],
        'workforce-manager' => [
            'position' => 'Workforce Manager',
            'department' => 'Operations',
        ],
    ];

    /**
     * Query builder scoped to employees backed by active users holding an employee role.
     *
     * @return Builder<Employee>
     */
    public static function rosterQuery(): Builder
    {
        return Employee::whereHas('user', function (Builder $userQuery) {
            $userQuery->whereNull('deleted_at')
                ->whereHas('roles', function (Builder $roleQuery) {
                    $roleQuery->whereIn('name', self::EMPLOYEE_ROLES);
                });
        });
    }

    /**
     * Resolve an Employee record for a user, auto-syncing from their role if eligible.
     */
    public function resolveForUser(?User $user): ?Employee
    {
        if (!$user) {
            return null;
        }

        $employee = Employee::where('user_id', $user->id)->first();
        if ($employee && $employee->status !== 'terminated') {
            return $employee;
        }

        return $this->syncUser($user);
    }

    /**
     * Sync a single user's Employee record with their current role and active state.
     */
    public function syncUser(User $user): ?Employee
    {
        $user->load('roles');

        $employeeRole = $user->getRoleNames()
            ->first(fn (string $role) => in_array($role, self::EMPLOYEE_ROLES, true));

        $employee = Employee::where('user_id', $user->id)->first();

        if (!$user->trashed() && $employeeRole !== null) {
            $defaults = self::ROLE_DEFAULTS[$employeeRole];

            if (!$employee) {
                return Employee::create([
                    'user_id' => $user->id,
                    'employee_number' => $this->nextEmployeeNumber(),
                    'position' => $defaults['position'],
                    'department' => $defaults['department'],
                    'hire_date' => now()->toDateString(),
                    'status' => 'active',
                ]);
            }

            if ($employee->status === 'terminated') {
                $employee->status = 'active';
            }

            $defaultPositions = array_column(self::ROLE_DEFAULTS, 'position');
            if (!$employee->position || in_array($employee->position, $defaultPositions, true)) {
                $employee->position = $defaults['position'];
                $employee->department = $defaults['department'];
            }

            if ($employee->isDirty()) {
                $employee->save();
            }

            return $employee;
        }

        if ($employee && $employee->status !== 'terminated') {
            $employee->status = 'terminated';
            $employee->save();
        }

        return null;
    }

    /**
     * Ensure every active user with an employee role has an active Employee record,
     * and deactivate any Employee records whose user is deleted or no longer holds one.
     */
    public function syncAll(): void
    {
        $eligibleUsers = User::with('roles')
            ->whereNull('deleted_at')
            ->whereHas('roles', function (Builder $roleQuery) {
                $roleQuery->whereIn('name', self::EMPLOYEE_ROLES);
            })
            ->get();

        foreach ($eligibleUsers as $user) {
            $existing = Employee::where('user_id', $user->id)->first();
            if (!$existing) {
                $this->syncUser($user);
            }
        }

        $eligibleUserIds = $eligibleUsers->pluck('id')->all();

        Employee::where('status', '!=', 'terminated')
            ->when(
                count($eligibleUserIds) > 0,
                fn (Builder $q) => $q->whereNotIn('user_id', $eligibleUserIds),
            )
            ->update(['status' => 'terminated']);
    }

    private function nextEmployeeNumber(): string
    {
        $latestEmployee = Employee::latest('id')->first();
        $lastNumeric = 0;

        if ($latestEmployee && preg_match('/(\d+)$/', (string) $latestEmployee->employee_number, $matches)) {
            $lastNumeric = (int) $matches[1];
        }

        return 'EMP' . str_pad((string) ($lastNumeric + 1), 5, '0', STR_PAD_LEFT);
    }
}
