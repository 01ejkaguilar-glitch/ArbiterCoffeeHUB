<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\User;
use App\Services\AttendanceGeofenceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class AttendanceGeofenceTest extends TestCase
{
    use RefreshDatabase;

    private function createStaff(string $role = 'barista'): array
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);

        $user = User::factory()->create();
        $user->assignRole($role);
        $employee = Employee::factory()->create(['user_id' => $user->id]);

        return [$user, $employee];
    }

    public function test_clock_in_at_shop_pin_succeeds_and_returns_geofence_config(): void
    {
        [$user] = $this->createStaff('barista');
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/employee/attendance')
            ->assertOk()
            ->assertJsonPath('data.geofence.enabled', true)
            ->assertJsonPath('data.geofence.radius_meters', 1000)
            ->assertJsonPath('data.geofence.shop_latitude', AttendanceGeofenceService::DEFAULT_SHOP_LATITUDE)
            ->assertJsonPath('data.geofence.shop_longitude', AttendanceGeofenceService::DEFAULT_SHOP_LONGITUDE);

        $this->postJson('/api/v1/employee/attendance/clock-in', [
            'latitude' => 12.7515873,
            'longitude' => 121.4825682,
            'accuracy' => 12,
        ])->assertOk()
            ->assertJsonPath('data.status', 'present')
            ->assertJsonPath('data.clock_in_distance_meters', 0)
            ->assertJsonPath('data.clock_in_accuracy_meters', 12);
    }

    public function test_clock_in_within_one_km_radius_succeeds(): void
    {
        [$user] = $this->createStaff('barista');
        Sanctum::actingAs($user);

        $res = $this->postJson('/api/v1/employee/attendance/clock-in', [
            'latitude' => 12.7570,
            'longitude' => 121.4826,
            'accuracy' => 18,
        ])->assertOk();

        $distance = (int) $res->json('data.clock_in_distance_meters');
        $this->assertGreaterThan(500, $distance);
        $this->assertLessThanOrEqual(1000, $distance);
    }

    public function test_clock_in_outside_one_km_is_blocked_and_audit_logged(): void
    {
        [$user, $employee] = $this->createStaff('barista');
        Sanctum::actingAs($user);

        $res = $this->postJson('/api/v1/employee/attendance/clock-in', [
            'latitude' => 12.7650,
            'longitude' => 121.4826,
            'accuracy' => 20,
        ])->assertStatus(403)
            ->assertJsonPath('errors.code', 'OUTSIDE_GEOFENCE');

        $this->assertGreaterThan(1000, (int) $res->json('errors.distance_meters'));
        $this->assertDatabaseMissing('attendances', ['employee_id' => $employee->id]);

        $this->assertTrue(
            AuditLog::where('action', 'clock_in_geofence_blocked')
                ->where('subject_id', (string) $employee->id)
                ->exists()
        );
    }

    public function test_clock_in_without_coordinates_returns_422(): void
    {
        [$user, $employee] = $this->createStaff('barista');
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/employee/attendance/clock-in', [])
            ->assertStatus(422);

        $this->assertDatabaseMissing('attendances', ['employee_id' => $employee->id]);
    }

    public function test_manager_can_still_mark_attendance_manually_without_gps(): void
    {
        [$manager] = $this->createStaff('admin');
        [, $employee] = $this->createStaff('barista');
        Sanctum::actingAs($manager);

        $this->postJson('/api/v1/workforce/attendance/mark', [
            'employee_id' => $employee->id,
            'date' => now()->toDateString(),
            'status' => 'present',
            'clock_in' => '09:00',
        ])->assertOk();

        $this->assertDatabaseHas('attendances', [
            'employee_id' => $employee->id,
            'status' => 'present',
            'clock_in_distance_meters' => null,
        ]);
    }
}
