<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Product;
use App\Models\Category;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Tests\TestHelpers;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    /**
     * Setup the test environment
     */
    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
    }

    /**
     * Test user registration
     */
    public function test_user_can_register(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ]);

        $response->assertStatus(201)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'user' => ['id', 'name', 'email'],
                    'token',
                    'expires_in',
                ],
                'message',
            ]);

        $this->assertDatabaseHas('users', [
            'email' => 'test@example.com',
        ]);
    }

    /**
     * Test user login
     */
    public function test_user_can_login(): void
    {
        $user = User::factory()->create([
            'email' => 'test@example.com',
            'password' => bcrypt('Password123!'),
        ]);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'test@example.com',
            'password' => 'Password123!',
        ]);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'user',
                    'token',
                    'expires_in',
                ],
            ]);
    }

    /**
     * Test login with invalid credentials
     */
    public function test_login_fails_with_invalid_credentials(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'nonexistent@example.com',
            'password' => 'wrongpassword',
        ]);

        $response->assertStatus(401);
    }

    /**
     * Test authenticated user can logout
     */
    public function test_user_can_logout(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ])->postJson('/api/v1/auth/logout');

        $response->assertStatus(200);
    }

    /**
     * Test user can refresh token
     */
    public function test_user_can_refresh_token(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ])->postJson('/api/v1/auth/refresh-token');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'token',
                    'expires_in',
                ],
                'message',
            ]);

        // Verify the new token is different from the old one
        $newToken = $response->json('data.token');
        $this->assertNotEquals($token, $newToken);
    }

    /**
     * Test user can refresh expired token
     */
    public function test_user_can_refresh_expired_token(): void
    {
        $user = User::factory()->create();

        // Create a token that expired 1 day ago
        $token = $user->createToken('test-token', ['*'], now()->subDay())->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ])->postJson('/api/v1/auth/refresh-token');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'token',
                    'expires_in',
                ],
                'message',
            ]);

        // Verify the new token is different from the old one
        $newToken = $response->json('data.token');
        $this->assertNotEquals($token, $newToken);

        // Verify the new token is valid
        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_id' => $user->id,
            'token' => hash('sha256', $newToken),
        ]);
    }

    /**
     * Test user registration succeeds with a valid local PH phone number (09...)
     */
    public function test_user_can_register_with_local_ph_phone(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Local Phone User',
            'email' => 'localphone@example.com',
            'phone' => '09772788903',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $user = User::where('email', 'localphone@example.com')->firstOrFail();
        $this->assertDatabaseHas('customer_profiles', [
            'user_id' => $user->id,
            'phone' => '09772788903',
        ]);
    }

    /**
     * Test user registration succeeds with a valid +63 PH phone number
     */
    public function test_user_can_register_with_international_ph_phone(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Intl Phone User',
            'email' => 'intlphone@example.com',
            'phone' => '+639772788903',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true);

        $user = User::where('email', 'intlphone@example.com')->firstOrFail();
        $this->assertDatabaseHas('customer_profiles', [
            'user_id' => $user->id,
            'phone' => '+639772788903',
        ]);
    }

    /**
     * Test user registration returns 422 (not 500) with an invalid phone number
     */
    public function test_register_rejects_invalid_phone_with_422(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Invalid Phone User',
            'email' => 'invalidphone@example.com',
            'phone' => '12345',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['phone']);

        $this->assertDatabaseMissing('users', [
            'email' => 'invalidphone@example.com',
        ]);
    }
}
