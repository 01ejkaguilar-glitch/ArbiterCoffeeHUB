<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\GoogleTokenVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;
use Tests\TestHelpers;

class GoogleAuthTest extends TestCase
{
    use RefreshDatabase, TestHelpers;

    private const TEST_CLIENT_ID = '1234567890-abcdef.apps.googleusercontent.com';

    // RFC 7517 Appendix A.1 sample RSA JWK (public parameters only)
    private const SAMPLE_RSA_JWK = [
        'kty' => 'RSA',
        'n' => '0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qMQvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJzKnqDKgw',
        'e' => 'AQAB',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->setupRolesAndPermissions();
        config(['services.google.client_id' => self::TEST_CLIENT_ID]);
    }

    public function test_providers_endpoint_reports_disabled_when_client_id_unset(): void
    {
        config(['services.google.client_id' => null]);

        $this->getJson('/api/v1/auth/providers')
            ->assertOk()
            ->assertJson([
                'success' => true,
                'data' => [
                    'google' => [
                        'enabled' => false,
                        'client_id' => null,
                    ],
                ],
            ]);
    }

    public function test_providers_endpoint_reports_enabled_when_client_id_set(): void
    {
        $this->getJson('/api/v1/auth/providers')
            ->assertOk()
            ->assertJson([
                'success' => true,
                'data' => [
                    'google' => [
                        'enabled' => true,
                        'client_id' => self::TEST_CLIENT_ID,
                    ],
                ],
            ]);
    }

    public function test_google_login_returns_503_when_unconfigured(): void
    {
        config(['services.google.client_id' => '']);

        $this->postJson('/api/v1/auth/google', ['credential' => 'dummy-token'])
            ->assertStatus(503)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_returns_401_on_invalid_credential(): void
    {
        $mock = $this->createMock(GoogleTokenVerifier::class);
        $mock->method('verify')->willThrowException(new InvalidArgumentException('Invalid Google ID token format.'));
        $this->app->instance(GoogleTokenVerifier::class, $mock);

        $this->postJson('/api/v1/auth/google', ['credential' => 'bad-token'])
            ->assertStatus(401)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_creates_new_customer_user_and_returns_token(): void
    {
        $this->bindFakeVerifier([
            'sub' => 'google-sub-1001',
            'email' => 'new.google@example.com',
            'name' => 'Google New User',
            'picture' => 'https://example.com/photo.jpg',
        ]);

        $response = $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token']);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', 'new.google@example.com')
            ->assertJsonPath('data.user.name', 'Google New User')
            ->assertJsonPath('data.user.role', 'customer')
            ->assertJsonPath('data.user.profile_picture', 'https://example.com/photo.jpg')
            ->assertJsonStructure([
                'data' => ['user' => ['id', 'name', 'email', 'role', 'roles', 'profile_picture'], 'token', 'expires_in'],
            ]);

        $user = User::where('email', 'new.google@example.com')->firstOrFail();
        $this->assertSame('google-sub-1001', $user->google_id);
        $this->assertNotNull($user->email_verified_at);
        $this->assertTrue($user->hasRole('customer'));
        $this->assertDatabaseHas('customer_profiles', [
            'user_id' => $user->id,
            'profile_picture' => 'https://example.com/photo.jpg',
        ]);
    }

    public function test_google_login_syncs_avatar_for_existing_user_and_returns_in_auth_user(): void
    {
        $user = User::factory()->create([
            'email' => 'avatar@example.com',
            'google_id' => 'google-sub-avatar',
        ]);
        $user->assignRole('customer');

        $this->bindFakeVerifier([
            'sub' => 'google-sub-avatar',
            'email' => 'avatar@example.com',
            'name' => 'Avatar User',
            'picture' => 'https://lh3.googleusercontent.com/a/sample-avatar',
        ]);

        $loginRes = $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token'])
            ->assertOk()
            ->assertJsonPath('data.user.profile_picture', 'https://lh3.googleusercontent.com/a/sample-avatar');

        $token = $loginRes->json('data.token');

        $this->assertDatabaseHas('customer_profiles', [
            'user_id' => $user->id,
            'profile_picture' => 'https://lh3.googleusercontent.com/a/sample-avatar',
        ]);

        $this->withHeaders(['Authorization' => 'Bearer ' . $token])
            ->getJson('/api/v1/auth/user')
            ->assertOk()
            ->assertJsonPath('data.user.profile_picture', 'https://lh3.googleusercontent.com/a/sample-avatar');
    }

    public function test_google_login_preserves_custom_uploaded_profile_picture(): void
    {
        $user = User::factory()->create([
            'email' => 'custompic@example.com',
            'google_id' => 'google-sub-custompic',
        ]);
        $user->assignRole('customer');
        $user->customerProfile()->create([
            'profile_picture' => '/storage/profiles/custom.jpg',
        ]);

        $this->bindFakeVerifier([
            'sub' => 'google-sub-custompic',
            'email' => 'custompic@example.com',
            'name' => 'Custom Pic User',
            'picture' => 'https://lh3.googleusercontent.com/a/google-pic',
        ]);

        $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token'])
            ->assertOk()
            ->assertJsonPath('data.user.profile_picture', '/storage/profiles/custom.jpg');

        $this->assertDatabaseHas('customer_profiles', [
            'user_id' => $user->id,
            'profile_picture' => '/storage/profiles/custom.jpg',
        ]);
    }

    public function test_verifier_sanitize_picture_validates_https_and_length(): void
    {
        $verifier = new GoogleTokenVerifier();

        $valid = 'https://lh3.googleusercontent.com/a/example-photo=s96-c';
        $this->assertSame($valid, $verifier->sanitizePicture($valid));
        $this->assertNull($verifier->sanitizePicture('http://lh3.googleusercontent.com/a/insecure'));
        $this->assertNull($verifier->sanitizePicture('javascript:alert(1)'));
        $this->assertNull($verifier->sanitizePicture('https://lh3.googleusercontent.com/' . str_repeat('a', 240)));
        $this->assertNull($verifier->sanitizePicture(null));
        $this->assertNull($verifier->sanitizePicture(''));
    }

    public function test_google_login_links_existing_user_by_email_case_insensitive(): void
    {
        $user = User::factory()->create([
            'email' => 'Existing.User@Example.com',
            'google_id' => null,
            'email_verified_at' => null,
        ]);
        $user->assignRole('customer');

        $this->bindFakeVerifier([
            'sub' => 'google-sub-2002',
            'email' => 'existing.user@example.com',
            'name' => 'Existing User',
            'picture' => null,
        ]);

        $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token'])
            ->assertOk()
            ->assertJsonPath('data.user.id', $user->id);

        $user->refresh();
        $this->assertSame('google-sub-2002', $user->google_id);
        $this->assertNotNull($user->email_verified_at);
    }

    public function test_google_login_returns_409_when_email_linked_to_different_google_account(): void
    {
        $user = User::factory()->create([
            'email' => 'linked@example.com',
            'google_id' => 'google-sub-original',
        ]);
        $user->assignRole('customer');

        $this->bindFakeVerifier([
            'sub' => 'google-sub-other',
            'email' => 'linked@example.com',
            'name' => 'Linked User',
            'picture' => null,
        ]);

        $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token'])
            ->assertStatus(409)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_enforces_account_lockout(): void
    {
        $user = User::factory()->create([
            'email' => 'locked@example.com',
            'google_id' => 'google-sub-locked',
            'locked_until' => now()->addMinutes(15),
        ]);
        $user->assignRole('customer');

        $this->bindFakeVerifier([
            'sub' => 'google-sub-locked',
            'email' => 'locked@example.com',
            'name' => 'Locked User',
            'picture' => null,
        ]);

        $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token'])
            ->assertStatus(423)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_requires_2fa_when_enabled(): void
    {
        $user = User::factory()->create([
            'email' => 'twofa@example.com',
            'google_id' => 'google-sub-2fa',
            'two_factor_enabled' => true,
            'two_factor_confirmed_at' => now(),
            'two_factor_secret' => 'JBSWY3DPEHPK3PXP',
        ]);
        $user->assignRole('customer');

        $this->bindFakeVerifier([
            'sub' => 'google-sub-2fa',
            'email' => 'twofa@example.com',
            'name' => 'TwoFA User',
            'picture' => null,
        ]);

        $this->postJson('/api/v1/auth/google', ['credential' => 'valid-token'])
            ->assertOk()
            ->assertJsonPath('data.requires_2fa', true)
            ->assertJsonStructure(['data' => ['requires_2fa', 'temp_token', 'expires_in']]);
    }

    public function test_verifier_jwk_to_pem_outputs_valid_rsa_public_key(): void
    {
        $verifier = new GoogleTokenVerifier();
        $pem = $verifier->jwkToPem(self::SAMPLE_RSA_JWK);

        $key = openssl_pkey_get_public($pem);
        $this->assertNotFalse($key, 'Generated PEM must be a valid OpenSSL public key.');

        $details = openssl_pkey_get_details($key);
        $this->assertSame(OPENSSL_KEYTYPE_RSA, $details['type']);
    }

    public function test_verifier_rejects_malformed_jwt_and_non_rs256_algorithm(): void
    {
        $verifier = new GoogleTokenVerifier();

        try {
            $verifier->verify('not-a-jwt', self::TEST_CLIENT_ID);
            $this->fail('Expected InvalidArgumentException for malformed JWT.');
        } catch (InvalidArgumentException $e) {
            $this->assertStringContainsString('format', $e->getMessage());
        }

        $header = rtrim(strtr(base64_encode(json_encode(['alg' => 'HS256', 'kid' => 'k1'])), '+/', '-_'), '=');
        $payload = rtrim(strtr(base64_encode(json_encode(['sub' => '1'])), '+/', '-_'), '=');
        $sig = rtrim(strtr(base64_encode('signature'), '+/', '-_'), '=');

        try {
            $verifier->verify("{$header}.{$payload}.{$sig}", self::TEST_CLIENT_ID);
            $this->fail('Expected InvalidArgumentException for non-RS256 JWT.');
        } catch (InvalidArgumentException $e) {
            $this->assertStringContainsString('algorithm', $e->getMessage());
        }
    }

    public function test_verifier_validate_claims_rejects_bad_iss_aud_exp_and_unverified_email(): void
    {
        $verifier = new GoogleTokenVerifier();
        $base = [
            'iss' => 'https://accounts.google.com',
            'aud' => self::TEST_CLIENT_ID,
            'exp' => time() + 3600,
            'sub' => 'google-sub-1',
            'email' => 'user@example.com',
            'email_verified' => true,
        ];

        $verifier->validateClaims($base, self::TEST_CLIENT_ID);
        $this->assertTrue(true);

        $cases = [
            ['iss' => 'https://evil.example.com'],
            ['aud' => 'wrong-client-id'],
            ['exp' => time() - 120],
            ['email_verified' => false],
        ];

        foreach ($cases as $override) {
            try {
                $verifier->validateClaims(array_merge($base, $override), self::TEST_CLIENT_ID);
                $this->fail('Expected InvalidArgumentException for override: ' . json_encode($override));
            } catch (InvalidArgumentException) {
                $this->assertTrue(true);
            }
        }
    }

    /**
     * @param  array{sub: string, email: string, name: string, picture: string|null}  $claims
     */
    private function bindFakeVerifier(array $claims): void
    {
        $mock = $this->createMock(GoogleTokenVerifier::class);
        $mock->method('verify')->willReturn($claims);
        $this->app->instance(GoogleTokenVerifier::class, $mock);
    }
}
