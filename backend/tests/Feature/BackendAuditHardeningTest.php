<?php

namespace Tests\Feature;

use App\Models\InventoryItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BackendAuditHardeningTest extends TestCase
{
    use RefreshDatabase;

    public function test_barista_add_coffee_bean_stores_image_on_public_disk_with_safe_filename_and_validates_file_type(): void
    {
        Storage::fake('public');

        $barista = User::factory()->create();
        $barista->assignRole('barista');
        Sanctum::actingAs($barista, ['*']);

        // Reject non-image upload with 422 (not 500)
        $badFile = UploadedFile::fake()->create('evil.php', 10, 'application/x-php');
        $this->postJson('/api/v1/barista/beans', [
            'name' => 'Bad Bean',
            'origin_country' => 'Ethiopia',
            'image' => $badFile,
        ])->assertStatus(422);

        // Store valid image on public disk with generated name (no GD extension required)
        $rawClientName = 'My Unsafe Bean Name.png';
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
        $image = UploadedFile::fake()->createWithContent($rawClientName, $pngBytes);

        $response = $this->postJson('/api/v1/barista/beans', [
            'name' => 'Guji Natural',
            'origin_country' => 'Ethiopia',
            'stock_quantity' => 10,
            'image' => $image,
        ]);

        $response->assertCreated();
        $imageUrl = (string) $response->json('data.image_url');
        $this->assertStringStartsWith('/storage/coffee-beans/', $imageUrl);
        $this->assertStringNotContainsString($rawClientName, $imageUrl);

        $relativePath = ltrim(str_replace('/storage/', '', $imageUrl), '/');
        Storage::disk('public')->assertExists($relativePath);
    }

    public function test_inventory_endpoints_hide_404_exception_details_and_use_validated_fields(): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        Sanctum::actingAs($admin, ['*']);

        // 404 must not expose raw ModelNotFoundException message or errors bag
        $notFound = $this->getJson('/api/v1/workforce/inventory/999999');
        $notFound->assertStatus(404)
            ->assertJson(['success' => false, 'message' => 'Inventory item not found'])
            ->assertJsonMissingPath('errors');

        // Store ignores unexpected fields and persists validated attributes
        $store = $this->postJson('/api/v1/workforce/inventory', [
            'name' => 'Oat Milk',
            'type' => 'bar',
            'quantity' => 5,
            'unit' => 'L',
            'reorder_level' => 2,
            'unexpected_field' => 'ignored',
        ]);

        $store->assertCreated();
        $itemId = (int) $store->json('data.id');
        $this->assertSame('Oat Milk', $store->json('data.name'));
        $this->assertEquals(5.0, (float) $store->json('data.quantity'));

        // Update cannot overwrite quantity directly
        $this->putJson("/api/v1/workforce/inventory/{$itemId}", [
            'name' => 'Barista Oat Milk',
            'quantity' => 999,
        ])->assertOk();

        $item = InventoryItem::findOrFail($itemId);
        $this->assertSame('Barista Oat Milk', $item->name);
        $this->assertEquals(5.0, (float) $item->quantity);

        // Stock adjustment runs under lockForUpdate transaction
        $this->postJson("/api/v1/workforce/inventory/{$itemId}/adjust", [
            'type' => 'restock',
            'quantity' => 3,
            'notes' => 'Morning delivery',
        ])->assertOk();

        $this->assertEquals(8.0, (float) $item->fresh()->quantity);
    }

    public function test_api_performance_monitor_hides_timing_and_memory_headers_when_debug_is_false(): void
    {
        config(['app.debug' => false]);

        $response = $this->getJson('/api/v1/health');
        $response->assertOk();
        $this->assertTrue($response->headers->has('X-Request-ID'));
        $this->assertFalse($response->headers->has('X-Response-Time'));
        $this->assertFalse($response->headers->has('X-Memory-Usage'));
    }

    public function test_fast_queries_do_not_trigger_slow_query_warning(): void
    {
        config([
            'database.slow_query_threshold' => 200,
            'app.debug' => false,
        ]);

        Log::shouldReceive('channel')->with('performance')->never();

        // Fast query well under 200ms threshold must not log a warning
        DB::select('SELECT 1');
        $this->assertTrue(true);
    }
}
