<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tests\TestHelpers;

class CoffeeBeanImageUploadTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    private const PNG_1X1_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_admin_can_upload_and_replace_coffee_bean_image(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $firstFile = UploadedFile::fake()->createWithContent(
            'brazil.png',
            base64_decode(self::PNG_1X1_BASE64)
        );

        $createResponse = $this->actingAs($admin, 'sanctum')->post('/api/v1/admin/coffee-beans', [
            'name' => 'Brazil',
            'origin_country' => 'Brazil',
            'region' => 'Minas Gerais',
            'elevation' => '900 - 1350 M',
            'variety' => 'Bourbon',
            'processing_method' => 'Natural',
            'producer' => 'Medium Roast · Single Origin',
            'tasting_notes' => 'Malty Chocolate, Nutty, Sweet Cocoa, Cereal.',
            'stock_quantity' => 9999,
            'is_featured' => '1',
            'image' => $firstFile,
        ], ['Accept' => 'application/json']);

        $createResponse->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Brazil')
            ->assertJsonPath('data.origin_country', 'Brazil')
            ->assertJsonPath('data.elevation', '900 - 1350 M')
            ->assertJsonPath('data.variety', 'Bourbon')
            ->assertJsonPath('data.processing_method', 'Natural')
            ->assertJsonPath('data.producer', 'Medium Roast · Single Origin')
            ->assertJsonPath('data.tasting_notes', 'Malty Chocolate, Nutty, Sweet Cocoa, Cereal.');

        $beanId = $createResponse->json('data.id');
        $firstImageUrl = (string) $createResponse->json('data.image_url');
        $this->assertStringStartsWith('/storage/coffee-beans/', $firstImageUrl);

        $firstDiskPath = ltrim(substr($firstImageUrl, strlen('/storage/')), '/');
        Storage::disk('public')->assertExists($firstDiskPath);

        $replacementFile = UploadedFile::fake()->createWithContent(
            'brazil-v2.png',
            base64_decode(self::PNG_1X1_BASE64)
        );

        $updateResponse = $this->actingAs($admin, 'sanctum')->post("/api/v1/admin/coffee-beans/{$beanId}", [
            '_method' => 'PUT',
            'name' => 'Brazil Reserve',
            'variety' => 'Yellow Bourbon',
            'image' => $replacementFile,
        ], ['Accept' => 'application/json']);

        $updateResponse->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Brazil Reserve')
            ->assertJsonPath('data.variety', 'Yellow Bourbon');

        $secondImageUrl = (string) $updateResponse->json('data.image_url');
        $this->assertStringStartsWith('/storage/coffee-beans/', $secondImageUrl);
        $this->assertNotSame($firstImageUrl, $secondImageUrl);

        $secondDiskPath = ltrim(substr($secondImageUrl, strlen('/storage/')), '/');
        Storage::disk('public')->assertExists($secondDiskPath);
        Storage::disk('public')->assertMissing($firstDiskPath);
    }
}
