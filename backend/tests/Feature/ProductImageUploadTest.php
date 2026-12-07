<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Tests\TestHelpers;

class ProductImageUploadTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    private const PNG_1X1_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    public function test_admin_can_upload_and_replace_product_image(): void
    {
        Storage::fake('public');

        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $category = Category::factory()->create(['is_active' => true]);

        $firstFile = UploadedFile::fake()->createWithContent(
            'latte.png',
            base64_decode(self::PNG_1X1_BASE64)
        );

        $createResponse = $this->actingAs($admin, 'sanctum')->post('/api/v1/products', [
            'name' => 'Iced Spanish Latte',
            'description' => 'Rich espresso with condensed milk over ice.',
            'price' => 165,
            'category_id' => $category->id,
            'stock_quantity' => 25,
            'is_available' => '1',
            'image' => $firstFile,
        ], ['Accept' => 'application/json']);

        $createResponse->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Iced Spanish Latte');

        $productId = $createResponse->json('data.id');
        $firstImageUrl = (string) $createResponse->json('data.image_url');
        $this->assertStringStartsWith('/storage/products/', $firstImageUrl);

        $firstDiskPath = ltrim(substr($firstImageUrl, strlen('/storage/')), '/');
        Storage::disk('public')->assertExists($firstDiskPath);

        $replacementFile = UploadedFile::fake()->createWithContent(
            'latte-v2.png',
            base64_decode(self::PNG_1X1_BASE64)
        );

        $updateResponse = $this->actingAs($admin, 'sanctum')->post("/api/v1/products/{$productId}", [
            '_method' => 'PUT',
            'name' => 'Iced Spanish Latte Reserve',
            'image' => $replacementFile,
        ], ['Accept' => 'application/json']);

        $updateResponse->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Iced Spanish Latte Reserve');

        $secondImageUrl = (string) $updateResponse->json('data.image_url');
        $this->assertStringStartsWith('/storage/products/', $secondImageUrl);
        $this->assertNotSame($firstImageUrl, $secondImageUrl);

        $secondDiskPath = ltrim(substr($secondImageUrl, strlen('/storage/')), '/');
        Storage::disk('public')->assertExists($secondDiskPath);
        Storage::disk('public')->assertMissing($firstDiskPath);
    }
}
