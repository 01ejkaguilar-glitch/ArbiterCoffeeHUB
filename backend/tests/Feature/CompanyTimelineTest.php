<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tests\TestHelpers;

class CompanyTimelineTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_non_admin_cannot_modify_company_timeline(): void
    {
        $customer = User::factory()->create();
        $customer->assignRole('customer');

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/admin/company-timeline', [
                'year' => 2026,
                'title' => 'Unauthorized',
                'description' => 'Should be forbidden.',
            ])
            ->assertStatus(403);

        $this->actingAs($customer, 'sanctum')
            ->putJson('/api/v1/admin/company-timeline', [
                'timeline' => [
                    ['year' => 2026, 'title' => 'Unauthorized', 'description' => 'Blocked'],
                ],
            ])
            ->assertStatus(403);
    }

    private function fakePngUpload(string $name): UploadedFile
    {
        $tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
        return UploadedFile::fake()->createWithContent($name, $tinyPng);
    }

    public function test_admin_can_crud_upload_image_reorder_and_delete_milestones(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $image1 = $this->fakePngUpload('opening.png');
        $createRes = $this->actingAs($admin, 'sanctum')
            ->post('/api/v1/admin/company-timeline', [
                'year' => 2023,
                'date_label' => 'April 2023',
                'category' => 'opening',
                'highlight' => 'Grand Opening',
                'title' => 'BB2 Shop Opening',
                'description' => 'Opened our doors in Bongabong.',
                'image' => $image1,
            ])
            ->assertOk()
            ->assertJsonPath('data.date_label', 'April 2023')
            ->assertJsonPath('data.category', 'opening')
            ->assertJsonPath('data.highlight', 'Grand Opening');

        $firstId = (int) $createRes->json('data.id');
        $firstUrl = (string) $createRes->json('data.image_url');
        $this->assertStringStartsWith('/storage/timeline/', $firstUrl);
        $firstPath = substr($firstUrl, strlen('/storage/'));
        $this->assertTrue(Storage::disk('public')->exists($firstPath));

        $secondRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/company-timeline', [
                'year' => 2026,
                'date_label' => 'December 2026',
                'category' => 'digital',
                'highlight' => 'Android App + VIP',
                'title' => 'Arbiter Pass & App Launch',
                'description' => 'Launched digital VIP pass and native Android app.',
            ])
            ->assertOk();
        $secondId = (int) $secondRes->json('data.id');

        // Replace photo via POST /admin/company-timeline/{id}
        $image2 = $this->fakePngUpload('relaunch.png');
        $updateRes = $this->actingAs($admin, 'sanctum')
            ->post("/api/v1/admin/company-timeline/{$firstId}", [
                'year' => 2023,
                'date_label' => 'Apr 2023',
                'category' => 'award',
                'highlight' => 'Updated Highlight',
                'title' => 'BB2 Grand Opening',
                'description' => 'Updated opening milestone copy.',
                'image' => $image2,
            ])
            ->assertOk()
            ->assertJsonPath('data.id', $firstId)
            ->assertJsonPath('data.category', 'award')
            ->assertJsonPath('data.highlight', 'Updated Highlight');

        $secondUrl = (string) $updateRes->json('data.image_url');
        $secondPath = substr($secondUrl, strlen('/storage/'));
        $this->assertFalse(Storage::disk('public')->exists($firstPath));
        $this->assertTrue(Storage::disk('public')->exists($secondPath));

        // Bulk reorder so second milestone comes first
        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/company-timeline', [
                'timeline' => [
                    [
                        'id' => $secondId,
                        'year' => 2026,
                        'date_label' => 'December 2026',
                        'category' => 'digital',
                        'highlight' => 'Android App + VIP',
                        'title' => 'Arbiter Pass & App Launch',
                        'description' => 'Launched digital VIP pass and native Android app.',
                        'image_url' => '',
                        'order' => 1,
                    ],
                    [
                        'id' => $firstId,
                        'year' => 2023,
                        'date_label' => 'Apr 2023',
                        'category' => 'award',
                        'highlight' => 'Updated Highlight',
                        'title' => 'BB2 Grand Opening',
                        'description' => 'Updated opening milestone copy.',
                        'image_url' => $secondUrl,
                        'order' => 2,
                    ],
                ],
            ])
            ->assertOk();

        // Public endpoint returns sorted order
        $this->getJson('/api/v1/company-timeline')
            ->assertOk()
            ->assertJsonPath('data.0.id', $secondId)
            ->assertJsonPath('data.1.id', $firstId);

        // Delete removes stored image file
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/admin/company-timeline/{$firstId}")
            ->assertOk();
        $this->assertFalse(Storage::disk('public')->exists($secondPath));

        $this->getJson('/api/v1/company-timeline')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }
}
