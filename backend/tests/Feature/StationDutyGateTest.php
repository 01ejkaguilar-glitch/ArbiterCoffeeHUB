<?php

namespace Tests\Feature;

use App\Models\Attendance;
use App\Models\Employee;
use App\Models\Shift;
use App\Models\SystemConfig;
use App\Models\User;
use App\Services\PlatformStatusService;
use App\Services\StationDutyGateService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class StationDutyGateTest extends TestCase
{
    use RefreshDatabase;

    protected bool $enforceStationDutyGate = true;

    protected function setUp(): void
    {
        parent::setUp();
        Role::firstOrCreate(['name' => 'kitchen-staff', 'guard_name' => 'web']);
        Cache::flush();
        Cache::forget(PlatformStatusService::CACHE_KEY);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function createStaff(string $role): array
    {
        $user = User::factory()->create();
        $user->assignRole($role);
        $employee = Employee::factory()->create([
            'user_id' => $user->id,
            'position' => $role,
            'status' => 'active',
        ]);

        return [$user, $employee];
    }

    public function test_off_duty_staff_are_blocked_on_pos_barista_and_kitchen_and_audit_logged(): void
    {
        [$barista] = $this->createStaff('barista');
        [$kitchen] = $this->createStaff('kitchen-staff');

        Sanctum::actingAs($barista);

        $this->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'NOT_CLOCKED_IN')
            ->assertJsonPath('errors.station', 'pos')
            ->assertJsonPath('errors.can_clock_in_to_unlock', true);

        $this->getJson('/api/v1/barista/orders/queue')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'NOT_CLOCKED_IN')
            ->assertJsonPath('errors.station', 'barista');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'station_off_duty_blocked',
            'actor_id' => $barista->id,
        ]);

        Sanctum::actingAs($kitchen);
        $this->getJson('/api/v1/kitchen/orders/queue')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'NOT_CLOCKED_IN')
            ->assertJsonPath('errors.station', 'kitchen');
    }

    public function test_duty_status_endpoint_is_accessible_while_off_duty(): void
    {
        [$barista] = $this->createStaff('barista');
        Sanctum::actingAs($barista);

        $this->getJson('/api/v1/employee/duty-status?station=pos')
            ->assertOk()
            ->assertJsonPath('data.allowed', false)
            ->assertJsonPath('data.code', 'NOT_CLOCKED_IN')
            ->assertJsonPath('data.can_clock_in_to_unlock', true)
            ->assertJsonPath('data.station', 'pos');
    }

    public function test_clock_in_unlocks_stations_and_clock_out_relocks_them(): void
    {
        $nowManila = Carbon::create(2027, 1, 2, 10, 0, 0, 'Asia/Manila');
        Carbon::setTestNow($nowManila);

        [$barista, $employee] = $this->createStaff('barista');
        [$kitchen, $kitchenEmp] = $this->createStaff('kitchen-staff');

        Attendance::create([
            'employee_id' => $employee->id,
            'date' => $nowManila->toDateString(),
            'clock_in' => $nowManila->copy()->subMinutes(10),
            'status' => 'present',
        ]);
        Attendance::create([
            'employee_id' => $kitchenEmp->id,
            'date' => $nowManila->toDateString(),
            'clock_in' => $nowManila->copy()->subMinutes(10),
            'status' => 'present',
        ]);

        Sanctum::actingAs($barista);
        $this->getJson('/api/v1/barista/pos/products')->assertOk();
        $this->getJson('/api/v1/barista/orders/queue')->assertOk();

        Sanctum::actingAs($kitchen);
        $this->getJson('/api/v1/kitchen/orders/queue')->assertOk();

        // Clock out barista -> POS & Barista Queue immediately re-lock
        Sanctum::actingAs($barista);
        $this->postJson('/api/v1/employee/attendance/clock-out')->assertOk();

        $this->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'ALREADY_CLOCKED_OUT')
            ->assertJsonPath('errors.can_clock_in_to_unlock', false);

        $this->getJson('/api/v1/barista/orders/queue')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'ALREADY_CLOCKED_OUT');
    }

    public function test_admin_and_super_admin_bypass_unless_exemption_disabled(): void
    {
        [$admin] = $this->createStaff('admin');
        [$superAdmin] = $this->createStaff('super-admin');

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/barista/pos/products')->assertOk();
        $this->getJson('/api/v1/barista/orders/queue')->assertOk();
        $this->getJson('/api/v1/kitchen/orders/queue')->assertOk();

        Sanctum::actingAs($superAdmin);
        $this->getJson('/api/v1/barista/pos/products')->assertOk();

        SystemConfig::setValue(StationDutyGateService::CONFIG_KEY, [
            'mode' => 'clock_in_only',
            'exempt_admins' => false,
        ], 'json');

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'NOT_CLOCKED_IN');
    }

    public function test_shift_hours_mode_enforces_grace_windows_and_manila_date(): void
    {
        SystemConfig::setValue(StationDutyGateService::CONFIG_KEY, [
            'mode' => 'clock_in_and_shift',
            'early_grace_minutes' => 15,
            'late_grace_minutes' => 30,
            'exempt_admins' => true,
            'require_shift_when_unscheduled' => true,
        ], 'json');

        // 2027-01-02 18:00 UTC === 2027-01-03 02:00 Asia/Manila (different calendar date!)
        $utcMoment = Carbon::create(2027, 1, 2, 18, 0, 0, 'UTC');
        Carbon::setTestNow($utcMoment);
        $manilaDate = $utcMoment->copy()->setTimezone('Asia/Manila')->toDateString();
        $this->assertSame('2027-01-03', $manilaDate);

        [$barista, $employee] = $this->createStaff('barista');
        Attendance::create([
            'employee_id' => $employee->id,
            'date' => $manilaDate,
            'clock_in' => $utcMoment->copy()->subMinutes(5),
            'status' => 'present',
        ]);

        // No shift scheduled today -> blocked
        Sanctum::actingAs($barista);
        $this->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'NO_SHIFT_TODAY');

        // If require_shift_when_unscheduled is false -> allowed with active clock-in
        SystemConfig::setValue(StationDutyGateService::CONFIG_KEY, [
            'mode' => 'clock_in_and_shift',
            'early_grace_minutes' => 15,
            'late_grace_minutes' => 30,
            'exempt_admins' => true,
            'require_shift_when_unscheduled' => false,
        ], 'json');
        $this->getJson('/api/v1/barista/pos/products')->assertOk();

        // Restore strict unscheduled rule and add a shift 02:10 - 06:00 Manila
        SystemConfig::setValue(StationDutyGateService::CONFIG_KEY, [
            'mode' => 'clock_in_and_shift',
            'early_grace_minutes' => 15,
            'late_grace_minutes' => 30,
            'exempt_admins' => true,
            'require_shift_when_unscheduled' => true,
        ], 'json');

        Shift::create([
            'employee_id' => $employee->id,
            'date' => $manilaDate,
            'start_time' => Carbon::create(2027, 1, 3, 2, 10, 0, 'Asia/Manila'),
            'end_time' => Carbon::create(2027, 1, 3, 6, 0, 0, 'Asia/Manila'),
            'status' => 'scheduled',
        ]);

        // 02:00 Manila is within 15m early grace of 02:10 -> allowed!
        $this->getJson('/api/v1/barista/pos/products')->assertOk();

        // 06:25 Manila is within 30m late grace of 06:00 -> allowed with ~5 min left!
        Carbon::setTestNow(Carbon::create(2027, 1, 3, 6, 25, 0, 'Asia/Manila'));
        $statusRes = $this->getJson('/api/v1/employee/duty-status?station=pos')
            ->assertOk()
            ->assertJsonPath('data.allowed', true);
        $this->assertLessThanOrEqual(5, $statusRes->json('data.minutes_until_lock'));
        $this->assertGreaterThanOrEqual(4, $statusRes->json('data.minutes_until_lock'));

        // 06:35 Manila is past late grace -> locked!
        Carbon::setTestNow(Carbon::create(2027, 1, 3, 6, 35, 0, 'Asia/Manila'));
        $this->getJson('/api/v1/barista/pos/products')
            ->assertStatus(403)
            ->assertJsonPath('errors.code', 'OUTSIDE_SHIFT_HOURS');
    }

    public function test_kill_switch_and_off_mode_disable_gate(): void
    {
        [$barista] = $this->createStaff('barista');
        Sanctum::actingAs($barista);

        // Initially blocked
        $this->getJson('/api/v1/barista/pos/products')->assertStatus(403);

        // System Admin kill switch pauses gate
        app(PlatformStatusService::class)->updateFlag('station_duty_gate_enabled', false);
        $this->getJson('/api/v1/barista/pos/products')->assertOk();

        // Re-enable kill switch, set mode = off
        app(PlatformStatusService::class)->updateFlag('station_duty_gate_enabled', true);
        $this->getJson('/api/v1/barista/pos/products')->assertStatus(403);

        SystemConfig::setValue(StationDutyGateService::CONFIG_KEY, ['mode' => 'off'], 'json');
        $this->getJson('/api/v1/barista/pos/products')->assertOk();
    }
}
