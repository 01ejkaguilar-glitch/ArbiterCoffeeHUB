<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\FacebookTokenVerifier;
use App\Services\GoogleTokenVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Mockery;
use Tests\TestCase;

class SocialAccountLinkingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.google.client_id' => 'test-google-client-id',
            'services.google.client_secret' => 'test-google-secret',
            'services.google.redirect_uris' => ['https://arbitercoffeeshop.com/auth/google/callback'],
            'services.facebook.client_id' => '1212375037993667',
            'services.facebook.client_secret' => 'test-fb-secret',
            'services.facebook.redirect_uris' => ['https://arbitercoffeeshop.com/auth/facebook/callback'],
            'app.frontend_url' => 'https://arbitercoffeeshop.com',
        ]);
    }

    public function test_email_user_can_link_different_google_email_and_sign_in_with_google(): void
    {
        $user = User::factory()->create([
            'email' => 'work@arbiter.ph',
            'password' => Hash::make('StrongPass1!'),
            'has_password' => true,
        ]);
        $user->assignRole('customer');
        Sanctum::actingAs($user, ['*']);

        $googleMock = Mockery::mock(GoogleTokenVerifier::class);
        $googleMock->shouldReceive('verify')
            ->twice()
            ->with('fake-google-id-token')
            ->andReturn([
                'sub' => 'google-sub-999',
                'email' => 'personal@gmail.com',
                'name' => 'Personal Gmail',
                'picture' => 'https://lh3.googleusercontent.com/avatar.png',
            ]);
        $this->app->instance(GoogleTokenVerifier::class, $googleMock);

        $this->postJson('/api/v1/auth/link/google', [
            'credential' => 'fake-google-id-token',
        ])->assertOk()
            ->assertJsonPath('data.google.linked', true)
            ->assertJsonPath('data.google.email', 'personal@gmail.com')
            ->assertJsonPath('data.has_password', true);

        $this->assertSame('google-sub-999', $user->fresh()->google_id);
        $this->assertSame('personal@gmail.com', $user->fresh()->google_email);

        // Sign in with that linked Google account resolves the exact original Arbiter account
        $this->postJson('/api/v1/auth/google', [
            'credential' => 'fake-google-id-token',
        ])->assertOk()
            ->assertJsonPath('data.user.id', $user->id)
            ->assertJsonPath('data.user.email', 'work@arbiter.ph');
    }

    public function test_email_user_can_link_phone_only_facebook_account_and_sign_in_with_facebook(): void
    {
        $user = User::factory()->create([
            'email' => 'member@arbiter.ph',
            'password' => Hash::make('StrongPass1!'),
            'has_password' => true,
        ]);
        $user->assignRole('customer');
        Sanctum::actingAs($user, ['*']);

        $fbMock = Mockery::mock(FacebookTokenVerifier::class);
        $fbMock->shouldReceive('verifyAccessTokenAndFetchProfile')
            ->twice()
            ->with('fb-access-token')
            ->andReturn([
                'id' => 'fb-uid-555',
                'email' => null,
                'name' => 'Juan Dela Cruz',
                'picture' => 'https://graph.facebook.com/fb-uid-555/picture',
            ]);
        $this->app->instance(FacebookTokenVerifier::class, $fbMock);

        $this->postJson('/api/v1/auth/link/facebook', [
            'access_token' => 'fb-access-token',
        ])->assertOk()
            ->assertJsonPath('data.facebook.linked', true)
            ->assertJsonPath('data.facebook.name', 'Juan Dela Cruz')
            ->assertJsonPath('data.facebook.email', null);

        $this->assertSame('fb-uid-555', $user->fresh()->facebook_id);

        // Subsequent Facebook sign-in resolves the same user even without an FB email
        $this->postJson('/api/v1/auth/facebook', [
            'access_token' => 'fb-access-token',
        ])->assertOk()
            ->assertJsonPath('data.user.id', $user->id)
            ->assertJsonPath('data.user.email', 'member@arbiter.ph');
    }

    public function test_linking_already_claimed_social_account_returns_conflict(): void
    {
        User::factory()->create([
            'email' => 'owner@arbiter.ph',
            'google_id' => 'google-taken-1',
            'facebook_id' => 'fb-taken-1',
        ]);

        $other = User::factory()->create(['email' => 'other@arbiter.ph']);
        $other->assignRole('customer');
        Sanctum::actingAs($other, ['*']);

        $googleMock = Mockery::mock(GoogleTokenVerifier::class);
        $googleMock->shouldReceive('verify')->once()->andReturn([
            'sub' => 'google-taken-1',
            'email' => 'owner@gmail.com',
            'name' => 'Owner',
            'picture' => null,
        ]);
        $this->app->instance(GoogleTokenVerifier::class, $googleMock);

        $fbMock = Mockery::mock(FacebookTokenVerifier::class);
        $fbMock->shouldReceive('verifyAccessTokenAndFetchProfile')->once()->andReturn([
            'id' => 'fb-taken-1',
            'email' => 'owner@fb.com',
            'name' => 'Owner FB',
            'picture' => null,
        ]);
        $this->app->instance(FacebookTokenVerifier::class, $fbMock);

        $this->postJson('/api/v1/auth/link/google', ['credential' => 'tok'])->assertStatus(409);
        $this->postJson('/api/v1/auth/link/facebook', ['access_token' => 'tok'])->assertStatus(409);
    }

    public function test_google_only_user_cannot_unlink_until_setting_password(): void
    {
        $googleMock = Mockery::mock(GoogleTokenVerifier::class);
        $googleMock->shouldReceive('verify')->once()->andReturn([
            'sub' => 'google-only-sub',
            'email' => 'solo@gmail.com',
            'name' => 'Solo Google',
            'picture' => null,
        ]);
        $this->app->instance(GoogleTokenVerifier::class, $googleMock);

        $loginRes = $this->postJson('/api/v1/auth/google', ['credential' => 'solo-token']);
        $loginRes->assertOk()
            ->assertJsonPath('data.user.has_password', false);

        $token = (string) $loginRes->json('data.token');

        // Cannot unlink the only sign-in method
        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson('/api/v1/auth/link/google')
            ->assertStatus(422);

        // Can set an Arbiter password without current_password
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson('/api/v1/customer/change-password', [
                'password' => 'NewStrong1!',
                'password_confirmation' => 'NewStrong1!',
            ])->assertOk()
            ->assertJsonPath('data.has_password', true);

        // Now unlinking Google succeeds cleanly
        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson('/api/v1/auth/link/google')
            ->assertOk()
            ->assertJsonPath('data.google.linked', false)
            ->assertJsonPath('data.has_password', true);
    }

    public function test_facebook_signup_requires_email_for_new_accounts(): void
    {
        $fbMock = Mockery::mock(FacebookTokenVerifier::class);
        $fbMock->shouldReceive('verifyAccessTokenAndFetchProfile')
            ->with('fb-no-email')
            ->once()
            ->andReturn([
                'id' => 'fb-no-email-id',
                'email' => null,
                'name' => 'Phone Only User',
                'picture' => null,
            ]);
        $fbMock->shouldReceive('verifyAccessTokenAndFetchProfile')
            ->with('fb-with-email')
            ->once()
            ->andReturn([
                'id' => 'fb-with-email-id',
                'email' => 'newfb@example.com',
                'name' => 'Email FB User',
                'picture' => null,
            ]);
        $this->app->instance(FacebookTokenVerifier::class, $fbMock);

        $this->postJson('/api/v1/auth/facebook', ['access_token' => 'fb-no-email'])
            ->assertStatus(422);

        $this->postJson('/api/v1/auth/facebook', ['access_token' => 'fb-with-email'])
            ->assertOk()
            ->assertJsonPath('data.user.email', 'newfb@example.com')
            ->assertJsonPath('data.user.has_password', false);
    }

    public function test_meta_data_deletion_callback_verifies_signature_and_detaches_facebook_link(): void
    {
        $user = User::factory()->create([
            'email' => 'del@arbiter.ph',
            'facebook_id' => 'fb-delete-me',
            'facebook_email' => 'del@fb.com',
            'facebook_name' => 'Delete Me',
        ]);

        // Reject invalid signature
        $this->postJson('/api/v1/webhooks/facebook/data-deletion', [
            'signed_request' => 'bad.payload',
        ])->assertStatus(400);

        $payload = json_encode([
            'algorithm' => 'HMAC-SHA256',
            'user_id' => 'fb-delete-me',
            'issued_at' => time(),
        ]);
        $encodedPayload = rtrim(strtr(base64_encode((string) $payload), '+/', '-_'), '=');
        $sig = hash_hmac('sha256', $encodedPayload, 'test-fb-secret', true);
        $encodedSig = rtrim(strtr(base64_encode($sig), '+/', '-_'), '=');
        $signedRequest = "{$encodedSig}.{$encodedPayload}";

        $res = $this->postJson('/api/v1/webhooks/facebook/data-deletion', [
            'signed_request' => $signedRequest,
        ]);

        $res->assertOk()
            ->assertJsonStructure(['url', 'confirmation_code']);
        $this->assertStringStartsWith('FB-DEL-', (string) $res->json('confirmation_code'));

        $fresh = $user->fresh();
        $this->assertNull($fresh->facebook_id);
        $this->assertNull($fresh->facebook_email);
        $this->assertNull($fresh->facebook_name);
    }
}
