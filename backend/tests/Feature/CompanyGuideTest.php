<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use App\Services\CompanyGuideService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CompanyGuideTest extends TestCase
{
    use RefreshDatabase;

    protected bool $enforceStationDutyGate = true;

    public function test_off_duty_staff_can_read_default_company_guide(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');
        Employee::factory()->create(['user_id' => $barista->id, 'status' => 'active']);

        Sanctum::actingAs($barista);

        $this->getJson('/api/v1/employee/company-guide')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(6, 'data.quick_reminders')
            ->assertJsonCount(11, 'data.sop_rules')
            ->assertJsonPath('data.sop_rules.0.num', 1)
            ->assertJsonPath('data.role_handbook.title', 'Barista — Arbiter Coffee Shop');
    }

    public function test_admin_can_update_company_guide_and_rules_renumber_sequentially(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $barista = User::factory()->create();
        $barista->assignRole('barista');

        Sanctum::actingAs($admin);

        $payload = [
            'quick_reminders' => [
                ['label' => 'Opening', 'text' => 'Purge espresso groupheads before first shot.'],
            ],
            'sop_rules' => [
                ['num' => 99, 'title' => 'Water & Milk', 'points' => ['Keep homemade milk under 24h.']],
                ['num' => 5, 'title' => 'Closing Cleanup', 'points' => ['Empty hoppers & wipe steam wands.']],
            ],
            'role_handbook' => [
                'title' => 'Lead Barista',
                'location' => 'Bongabong',
                'summary' => 'Updated role summary.',
                'responsibilities' => ['Lead daily bar calibration.'],
                'requirements' => ['Strong specialty coffee curiosity.'],
            ],
        ];

        $this->putJson('/api/v1/admin/company-guide', $payload)
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.quick_reminders.0.label', 'Opening')
            ->assertJsonPath('data.sop_rules.0.num', 1)
            ->assertJsonPath('data.sop_rules.1.num', 2)
            ->assertJsonPath('data.role_handbook.title', 'Lead Barista');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'company_guide_updated',
            'actor_id' => $admin->id,
        ]);

        // Off-duty barista immediately sees the updated SOPs
        Sanctum::actingAs($barista);
        $this->getJson('/api/v1/employee/company-guide')
            ->assertOk()
            ->assertJsonCount(1, 'data.quick_reminders')
            ->assertJsonCount(2, 'data.sop_rules')
            ->assertJsonPath('data.sop_rules.1.title', 'Closing Cleanup');
    }

    public function test_non_admin_cannot_update_guide_and_key_is_protected_from_deletion(): void
    {
        $barista = User::factory()->create();
        $barista->assignRole('barista');
        Sanctum::actingAs($barista);

        $this->putJson('/api/v1/admin/company-guide', app(CompanyGuideService::class)->defaults())
            ->assertStatus(403);

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        Sanctum::actingAs($admin);

        $this->deleteJson('/api/v1/admin/system/config/' . CompanyGuideService::CONFIG_KEY)
            ->assertStatus(422);
    }
}
