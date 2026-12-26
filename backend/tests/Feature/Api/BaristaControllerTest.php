<?php

namespace Tests\Feature\Api;

use App\Models\User;
use App\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BaristaControllerTest extends TestCase
{
    use RefreshDatabase;

    protected $barista;

    protected function setUp(): void
    {
        parent::setUp();

        // Create roles
        \Spatie\Permission\Models\Role::firstOrCreate(['name' => 'barista']);

        // Create a barista user
        $this->barista = User::factory()->create();
        $this->barista->assignRole('barista');

        Sanctum::actingAs($this->barista);
    }

    public function test_barista_can_get_performance_metrics()
    {
        // Create some test orders assigned to the barista
        Order::factory()->count(3)->create([
            'barista_id' => $this->barista->id,
            'status' => 'completed',
            'prepared_at' => now(),
        ]);

        Order::factory()->count(2)->create([
            'barista_id' => $this->barista->id,
            'status' => 'pending',
        ]);

        $response = $this->getJson('/api/v1/barista/performance?period=today');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'orders_completed',
                    'total_orders',
                    'avg_preparation_time',
                    'customer_ratings',
                    'period',
                ],
                'message'
            ])
            ->assertJson([
                'success' => true,
                'data' => [
                    'orders_completed' => 3,
                    'total_orders' => 5,
                    'customer_ratings' => null,
                    'period' => 'today',
                ]
            ]);

        // Once feedback ratings exist, customer_ratings reflects the real average
        \App\Models\Contact::create([
            'name' => 'Guest',
            'email' => 'guest@example.com',
            'inquiry_type' => 'feedback',
            'subject' => 'Great coffee - 5/5',
            'message' => 'Loved it!',
            'status' => 'pending',
        ]);
        \App\Models\Contact::create([
            'name' => 'Guest 2',
            'email' => 'guest2@example.com',
            'inquiry_type' => 'feedback',
            'subject' => 'Good - 3/5',
            'message' => 'Nice service',
            'status' => 'pending',
        ]);

        $this->getJson('/api/v1/barista/performance?period=today')
            ->assertOk()
            ->assertJsonPath('data.customer_ratings', 4);
    }

    public function test_barista_dashboard_computes_real_average_preparation_time()
    {
        $this->getJson('/api/v1/barista/dashboard')
            ->assertOk()
            ->assertJsonPath('data.average_preparation_time', 'No data yet');

        Order::factory()->create([
            'barista_id' => $this->barista->id,
            'status' => 'completed',
            'created_at' => now()->subMinutes(10),
            'prepared_at' => now()->subMinutes(2),
        ]);

        $this->getJson('/api/v1/barista/dashboard')
            ->assertOk()
            ->assertJsonPath('data.average_preparation_time', '8 min');
    }
}