<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Models\Employee;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EmployeeControllerTest extends TestCase
{
    use RefreshDatabase;

    protected $user;
    protected $manager;

    protected function setUp(): void
    {
        parent::setUp();

        // Create roles
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
        \Spatie\Permission\Models\Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'web']);
        \Spatie\Permission\Models\Role::firstOrCreate(['name' => 'workforce-manager', 'guard_name' => 'web']);
        \Spatie\Permission\Models\Role::firstOrCreate(['name' => 'barista', 'guard_name' => 'web']);
        \Spatie\Permission\Models\Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => 'web']);
        \Spatie\Permission\Models\Role::firstOrCreate(['name' => 'customer', 'guard_name' => 'web']);
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();

        // Create a manager user
        $this->manager = User::factory()->create();
        $this->manager->assignRole('workforce-manager');

        // Create a regular employee user
        $this->user = User::factory()->create();
        $this->user->assignRole('barista');

        Sanctum::actingAs($this->manager);
    }

    public function test_manager_can_list_employees()
    {
        Employee::factory()->count(3)->create();

        $response = $this->getJson('/api/v1/workforce/employees');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'data' => [
                        '*' => [
                            'id',
                            'user_id',
                            'employee_number',
                            'position',
                            'department',
                            'hire_date',
                            'salary'
                        ]
                    ],
                    'current_page',
                    'per_page',
                    'total'
                ]
            ]);
    }

    public function test_users_with_employee_roles_are_automatically_registered_as_employees()
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');
        $kitchen = User::factory()->create();
        $kitchen->assignRole('kitchen-staff');
        $customer = User::factory()->create();
        $customer->assignRole('customer');
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $response = $this->getJson('/api/v1/workforce/employees');

        $response->assertStatus(200)
            ->assertJsonPath('success', true);

        $userIds = collect($response->json('data.data'))->pluck('user_id')->all();
        $this->assertContains($this->manager->id, $userIds);
        $this->assertContains($this->user->id, $userIds);
        $this->assertContains($barista->id, $userIds);
        $this->assertContains($kitchen->id, $userIds);
        $this->assertNotContains($customer->id, $userIds);
        $this->assertNotContains($admin->id, $userIds);
    }

    public function test_manual_employee_creation_endpoint_is_removed()
    {
        $candidate = User::factory()->create();
        $candidate->assignRole('customer');

        $this->postJson('/api/v1/workforce/employees', [
            'user_id' => $candidate->id,
            'position' => 'Barista',
            'hire_date' => '2024-01-01',
            'role' => 'barista',
        ])->assertStatus(405);
    }

    public function test_updating_user_role_syncs_employee_record_automatically()
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $user = User::factory()->create();
        $user->assignRole('customer');

        // Promote customer -> kitchen-staff
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/users/{$user->id}", ['role' => 'kitchen-staff'])
            ->assertOk();

        $this->assertDatabaseHas('employees', [
            'user_id' => $user->id,
            'position' => 'Kitchen Staff',
            'status' => 'active',
        ]);

        // Change kitchen-staff -> barista
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/users/{$user->id}", ['role' => 'barista'])
            ->assertOk();

        $this->assertDatabaseHas('employees', [
            'user_id' => $user->id,
            'position' => 'Barista',
            'status' => 'active',
        ]);

        // Demote barista -> customer (employee record marked terminated & excluded from roster)
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/admin/users/{$user->id}", ['role' => 'customer'])
            ->assertOk();

        $this->assertDatabaseHas('employees', [
            'user_id' => $user->id,
            'status' => 'terminated',
        ]);

        Sanctum::actingAs($this->manager);
        $list = $this->getJson('/api/v1/workforce/employees')->assertOk();
        $userIds = collect($list->json('data.data'))->pluck('user_id')->all();
        $this->assertNotContains($user->id, $userIds);
    }

    public function test_manager_can_view_employee()
    {
        $employee = Employee::factory()->create();

        $response = $this->getJson("/api/v1/workforce/employees/{$employee->id}");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'id',
                    'user_id',
                    'employee_number',
                    'position',
                    'department',
                    'hire_date',
                    'salary'
                ]
            ]);
    }

    public function test_manager_can_update_employee()
    {
        $employee = Employee::factory()->create();

        $updateData = [
            'position' => 'Senior Barista',
            'department' => 'Premium Coffee',
            'salary' => 30000.00,
            'status' => 'active'
        ];

        $response = $this->putJson("/api/v1/workforce/employees/{$employee->id}", $updateData);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'position' => 'Senior Barista',
                    'department' => 'Premium Coffee',
                    'salary' => 30000.00
                ]
            ]);

        $this->assertDatabaseHas('employees', array_merge(['id' => $employee->id], $updateData));
    }

    public function test_manager_can_delete_employee()
    {
        $employee = Employee::factory()->create();

        $response = $this->deleteJson("/api/v1/workforce/employees/{$employee->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Employee deleted successfully'
            ]);

        $this->assertDatabaseMissing('employees', ['id' => $employee->id]);
        $this->assertDatabaseHas('users', ['id' => $employee->user_id, 'deleted_at' => null]);
    }

    public function test_employee_statistics_are_returned()
    {
        Employee::factory()->count(5)->create(['status' => 'active']);
        Employee::factory()->count(2)->create(['status' => 'terminated']);

        $response = $this->getJson('/api/v1/workforce/employees/statistics');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'total_employees',
                    'active_employees',
                    'on_leave'
                ]
            ]);

        $stats = $response->json('data');
        // Includes the 2 setup users (workforce-manager + barista) auto-synced as active employees
        $this->assertEquals(9, $stats['total_employees']);
        $this->assertEquals(7, $stats['active_employees']);
        $this->assertEquals(0, $stats['on_leave']); // No employees on leave in this test
    }

    public function test_regular_employee_cannot_access_employee_management()
    {
        Sanctum::actingAs($this->user); // Switch to regular employee

        $response = $this->getJson('/api/v1/workforce/employees');

        $response->assertStatus(403);
    }

    public function test_role_synced_employee_can_clock_in_and_access_shifts_tasks_and_leaves_without_manual_setup()
    {
        $staff = User::factory()->create();
        $staff->assignRole('kitchen-staff');

        Sanctum::actingAs($staff);

        // Clock in auto-creates the Employee record
        $this->postJson('/api/v1/employee/attendance/clock-in', [
            'latitude' => 12.7515873,
            'longitude' => 121.4825682,
        ])
            ->assertOk();

        $this->assertDatabaseHas('employees', [
            'user_id' => $staff->id,
            'position' => 'Kitchen Staff',
            'status' => 'active',
        ]);

        // All self-service and kitchen endpoints resolve the synced Employee seamlessly
        $this->getJson('/api/v1/employee/attendance')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->getJson('/api/v1/employee/shifts')
            ->assertOk();

        $this->getJson('/api/v1/employee/tasks')
            ->assertOk();

        $this->postJson('/api/v1/workforce/leave-requests', [
            'type' => 'vacation',
            'start_date' => now()->addDays(5)->toDateString(),
            'end_date' => now()->addDays(6)->toDateString(),
            'reason' => 'Family trip',
        ])->assertStatus(201);

        $this->getJson('/api/v1/kitchen/shift/current')
            ->assertOk();

        $this->getJson('/api/v1/kitchen/tasks/today')
            ->assertOk();

        // Attendance summary reflects the synced roster and today's clock-in
        Sanctum::actingAs($this->manager);
        $summary = $this->getJson('/api/v1/workforce/attendance/summary')->assertOk();
        $this->assertGreaterThanOrEqual(1, $summary->json('data.present_today'));
        $this->assertEquals(3, $summary->json('data.total_employees'));
    }
}
