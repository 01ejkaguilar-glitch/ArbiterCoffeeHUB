<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tests\TestHelpers;

class AnnouncementPostTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    private const PNG_1X1_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_admin_can_create_update_and_fetch_multi_photo_announcement_with_layout(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $photo0 = UploadedFile::fake()->createWithContent('one.png', base64_decode(self::PNG_1X1_BASE64));
        $photo1 = UploadedFile::fake()->createWithContent('two.png', base64_decode(self::PNG_1X1_BASE64));
        $photo2 = UploadedFile::fake()->createWithContent('three.png', base64_decode(self::PNG_1X1_BASE64));

        // Create with 3 photos reordered via photo_manifest: [new:1, new:0, new:2]
        $createRes = $this->actingAs($admin, 'sanctum')->post('/api/v1/announcements', [
            'title' => 'Japanese-Inspired Menu Launch',
            'content' => 'Pairing savory bites with your favorite single-origin pour-over.',
            'category' => 'promo',
            'layout' => 'frame',
            'is_published' => '1',
            'published_at' => now()->toIso8601String(),
            'new_images' => [$photo0, $photo1, $photo2],
            'photo_manifest' => json_encode(['new:1', 'new:0', 'new:2']),
        ], ['Accept' => 'application/json']);

        $createRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.layout', 'frame');

        $id = $createRes->json('data.id');
        $createdImages = $createRes->json('data.images');
        $this->assertIsArray($createdImages);
        $this->assertCount(3, $createdImages);
        $this->assertSame($createdImages[0], $createRes->json('data.featured_image'));

        foreach ($createdImages as $url) {
            $this->assertStringStartsWith('/storage/announcements/', $url);
            Storage::disk('public')->assertExists(ltrim(substr($url, strlen('/storage/')), '/'));
        }

        // Update via POST + _method=PUT: keep createdImages[2], remove [0] & [1], add 1 new photo first, switch layout to columns
        $replacementPhoto = UploadedFile::fake()->createWithContent('four.png', base64_decode(self::PNG_1X1_BASE64));

        $updateRes = $this->actingAs($admin, 'sanctum')->post("/api/v1/announcements/{$id}", [
            '_method' => 'PUT',
            'title' => 'Japanese-Inspired Menu (Updated)',
            'layout' => 'columns',
            'new_images' => [$replacementPhoto],
            'photo_manifest' => json_encode(['new:0', 'existing:' . $createdImages[2]]),
        ], ['Accept' => 'application/json']);

        $updateRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.title', 'Japanese-Inspired Menu (Updated)')
            ->assertJsonPath('data.layout', 'columns');

        $updatedImages = $updateRes->json('data.images');
        $this->assertCount(2, $updatedImages);
        $this->assertSame($updatedImages[0], $updateRes->json('data.featured_image'));
        $this->assertSame($createdImages[2], $updatedImages[1]);
        $this->assertNotSame($createdImages[0], $updatedImages[0]);

        // Kept and new exist; removed files are deleted from disk
        Storage::disk('public')->assertExists(ltrim(substr($updatedImages[0], strlen('/storage/')), '/'));
        Storage::disk('public')->assertExists(ltrim(substr($createdImages[2], strlen('/storage/')), '/'));
        Storage::disk('public')->assertMissing(ltrim(substr($createdImages[0], strlen('/storage/')), '/'));
        Storage::disk('public')->assertMissing(ltrim(substr($createdImages[1], strlen('/storage/')), '/'));

        // Public feed returns images and layout
        $publicRes = $this->getJson('/api/v1/announcements');
        $publicRes->assertOk()
            ->assertJsonPath('data.data.0.id', $id)
            ->assertJsonPath('data.data.0.layout', 'columns')
            ->assertJsonPath('data.data.0.images', $updatedImages);
    }
}
