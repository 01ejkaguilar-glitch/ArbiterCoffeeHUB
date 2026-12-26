<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\GoogleTokenVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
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
        config([
            'services.google.client_id' => self::TEST_CLIENT_ID,
            'services.google.client_secret' => null,
            'services.google.redirect_uris' => ['https://arbitercoffeeshop.com/auth/google/callback'],
        ]);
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

    public function test_google_login_with_access_token_fetches_and_saves_people_profile_fields(): void
    {
        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response([
                'aud' => self::TEST_CLIENT_ID,
                'sub' => 'google-sub-people-1',
                'email' => 'people.new@example.com',
                'email_verified' => 'true',
                'expires_in' => '3599',
            ]),
            'https://people.googleapis.com/v1/people/me*' => Http::response([
                'names' => [
                    ['displayName' => 'Maria Santos', 'metadata' => ['primary' => true]],
                ],
                'photos' => [
                    ['url' => 'https://lh3.googleusercontent.com/a/maria-photo', 'metadata' => ['primary' => true]],
                ],
                'birthdays' => [
                    ['date' => ['month' => 5, 'day' => 14], 'metadata' => ['primary' => true, 'source' => ['type' => 'PROFILE']]],
                    ['date' => ['year' => 1995, 'month' => 5, 'day' => 14], 'metadata' => ['source' => ['type' => 'ACCOUNT']]],
                ],
                'phoneNumbers' => [
                    ['canonicalForm' => '+639171234567', 'value' => '0917 123 4567', 'metadata' => ['primary' => true]],
                ],
                'addresses' => [
                    [
                        'formattedValue' => "123 Rizal St\nBongabong, Oriental Mindoro\nPhilippines",
                        'metadata' => ['primary' => true],
                    ],
                ],
            ]),
        ]);

        $this->postJson('/api/v1/auth/google', ['access_token' => 'ya29.valid-test-token'])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', 'people.new@example.com')
            ->assertJsonPath('data.user.name', 'Maria Santos')
            ->assertJsonPath('data.user.profile_picture', 'https://lh3.googleusercontent.com/a/maria-photo');

        $user = User::where('email', 'people.new@example.com')->firstOrFail();
        $profile = $user->customerProfile()->firstOrFail();
        $this->assertSame('+639171234567', $profile->phone);
        $this->assertSame('1995-05-14', $profile->birthday?->format('Y-m-d'));
        $this->assertSame('123 Rizal St, Bongabong, Oriental Mindoro, Philippines', $profile->address);
        $this->assertSame('https://lh3.googleusercontent.com/a/maria-photo', $profile->profile_picture);
    }

    public function test_google_login_with_access_token_does_not_overwrite_existing_profile_fields(): void
    {
        $user = User::factory()->create([
            'email' => 'existing.people@example.com',
            'google_id' => 'google-sub-people-2',
        ]);
        $user->assignRole('customer');
        $user->customerProfile()->create([
            'profile_picture' => '/storage/profiles/custom-avatar.png',
            'phone' => '09998887777',
            'birthday' => '1990-01-20',
            'address' => '',
        ]);

        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response([
                'aud' => self::TEST_CLIENT_ID,
                'sub' => 'google-sub-people-2',
                'email' => 'existing.people@example.com',
                'email_verified' => true,
                'expires_in' => 3599,
            ]),
            'https://people.googleapis.com/v1/people/me*' => Http::response([
                'names' => [['displayName' => 'Existing People', 'metadata' => ['primary' => true]]],
                'photos' => [['url' => 'https://lh3.googleusercontent.com/a/new-google-photo', 'metadata' => ['primary' => true]]],
                'birthdays' => [['date' => ['year' => 1998, 'month' => 9, 'day' => 9], 'metadata' => ['primary' => true]]],
                'phoneNumbers' => [['canonicalForm' => '+639170001111', 'metadata' => ['primary' => true]]],
                'addresses' => [['formattedValue' => '456 Mabini St, Bongabong', 'metadata' => ['primary' => true]]],
            ]),
        ]);

        $this->postJson('/api/v1/auth/google', ['access_token' => 'ya29.existing-token'])
            ->assertOk()
            ->assertJsonPath('data.user.profile_picture', '/storage/profiles/custom-avatar.png');

        $profile = $user->customerProfile()->firstOrFail();
        $this->assertSame('/storage/profiles/custom-avatar.png', $profile->profile_picture);
        $this->assertSame('09998887777', $profile->phone);
        $this->assertSame('1990-01-20', $profile->birthday?->format('Y-m-d'));
        $this->assertSame('456 Mabini St, Bongabong', $profile->address);
    }

    public function test_google_login_with_access_token_rejects_mismatched_audience(): void
    {
        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response([
                'aud' => 'some-other-client-id.apps.googleusercontent.com',
                'sub' => 'google-sub-bad-aud',
                'email' => 'bad.aud@example.com',
                'email_verified' => 'true',
                'expires_in' => '3599',
            ]),
        ]);

        $this->postJson('/api/v1/auth/google', ['access_token' => 'ya29.confused-deputy'])
            ->assertStatus(401)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_with_access_token_falls_back_to_userinfo_when_people_api_fails(): void
    {
        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response([
                'aud' => self::TEST_CLIENT_ID,
                'sub' => 'google-sub-fallback',
                'email' => 'fallback@example.com',
                'email_verified' => 'true',
                'expires_in' => '3599',
            ]),
            'https://people.googleapis.com/v1/people/me*' => Http::response([
                'error' => ['status' => 'PERMISSION_DENIED', 'message' => 'SERVICE_DISABLED'],
            ], 403),
            'https://openidconnect.googleapis.com/v1/userinfo*' => Http::response([
                'name' => 'Fallback User',
                'picture' => 'https://lh3.googleusercontent.com/a/fallback-pic',
            ]),
        ]);

        $this->postJson('/api/v1/auth/google', ['access_token' => 'ya29.fallback-token'])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.name', 'Fallback User')
            ->assertJsonPath('data.user.profile_picture', 'https://lh3.googleusercontent.com/a/fallback-pic');

        $user = User::where('email', 'fallback@example.com')->firstOrFail();
        $profile = $user->customerProfile()->firstOrFail();
        $this->assertNull($profile->phone);
        $this->assertNull($profile->birthday);
        $this->assertNull($profile->address);
    }

    public function test_people_api_extractors_handle_partial_birthdays_phones_and_multiline_addresses(): void
    {
        $verifier = new GoogleTokenVerifier();

        // Skips yearless PROFILE birthday in favor of complete ACCOUNT birthday
        $birthday = $verifier->extractBirthday([
            'birthdays' => [
                ['date' => ['month' => 2, 'day' => 10], 'metadata' => ['primary' => true, 'source' => ['type' => 'PROFILE']]],
                ['date' => ['year' => 2001, 'month' => 2, 'day' => 30], 'metadata' => ['source' => ['type' => 'ACCOUNT']]],
                ['date' => ['year' => 1997, 'month' => 11, 'day' => 3], 'metadata' => ['source' => ['type' => 'ACCOUNT']]],
            ],
        ]);
        $this->assertSame('1997-11-03', $birthday);

        // Prefers canonicalForm and caps > 20 char numbers cleanly
        $phone = $verifier->extractPhoneNumber([
            'phoneNumbers' => [
                ['value' => '0917 000 0000', 'metadata' => ['primary' => false]],
                ['canonicalForm' => '+63 917 123 4567 ext 999', 'value' => '+63 917 123 4567', 'metadata' => ['primary' => true]],
            ],
        ]);
        $this->assertSame('+639171234567999', $phone);
        $this->assertLessThanOrEqual(20, strlen($phone));

        // Rejects too-short phone numbers
        $this->assertNull($verifier->extractPhoneNumber([
            'phoneNumbers' => [['value' => '123-45', 'metadata' => ['primary' => true]]],
        ]));

        // Converts multiline address into normalized single line
        $address = $verifier->extractAddress([
            'addresses' => [
                ['formattedValue' => "Blk 4 Lot 2,\n\nPoblacion,\r\nBongabong, , Oriental Mindoro," , 'metadata' => ['primary' => true]],
            ],
        ]);
        $this->assertSame('Blk 4 Lot 2, Poblacion, Bongabong, Oriental Mindoro', $address);

        // Joins structured address fields when formattedValue is absent
        $structured = $verifier->extractAddress([
            'addresses' => [
                [
                    'streetAddress' => '100 Main Rd',
                    'city' => 'Bongabong',
                    'region' => 'Oriental Mindoro',
                    'postalCode' => '5211',
                    'country' => 'Philippines',
                ],
            ],
        ]);
        $this->assertSame('100 Main Rd, Bongabong, Oriental Mindoro, 5211, Philippines', $structured);
    }

    public function test_providers_endpoint_reports_redirect_mode_when_client_secret_configured(): void
    {
        $this->getJson('/api/v1/auth/providers')
            ->assertOk()
            ->assertJsonPath('data.google.mode', 'popup')
            ->assertJsonPath('data.google.redirect_uri', null);

        config(['services.google.client_secret' => 'test-google-secret']);

        $this->getJson('/api/v1/auth/providers')
            ->assertOk()
            ->assertJsonPath('data.google.mode', 'redirect')
            ->assertJsonPath('data.google.redirect_uri', 'https://arbitercoffeeshop.com/auth/google/callback');
    }

    public function test_google_login_with_authorization_code_returns_503_when_client_secret_missing(): void
    {
        config(['services.google.client_secret' => null]);

        $this->postJson('/api/v1/auth/google', [
            'code' => '4/test-auth-code',
            'redirect_uri' => 'https://arbitercoffeeshop.com/auth/google/callback',
        ])
            ->assertStatus(503)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_with_authorization_code_rejects_unlisted_redirect_uri(): void
    {
        config(['services.google.client_secret' => 'test-google-secret']);

        $this->postJson('/api/v1/auth/google', [
            'code' => '4/test-auth-code',
            'redirect_uri' => 'https://evil.example.com/callback',
        ])
            ->assertStatus(401)
            ->assertJsonPath('success', false);
    }

    public function test_google_login_with_authorization_code_exchanges_code_and_saves_people_profile(): void
    {
        config(['services.google.client_secret' => 'test-google-secret']);

        $verifierString = str_repeat('a', 43);

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'ya29.code-exchange-token',
                'expires_in' => 3599,
                'token_type' => 'Bearer',
            ]),
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response([
                'aud' => self::TEST_CLIENT_ID,
                'sub' => 'google-sub-redirect-1',
                'email' => 'redirect.user@example.com',
                'email_verified' => 'true',
                'expires_in' => '3599',
            ]),
            'https://people.googleapis.com/v1/people/me*' => Http::response([
                'names' => [['displayName' => 'Redirect User', 'metadata' => ['primary' => true]]],
                'photos' => [['url' => 'https://lh3.googleusercontent.com/a/redirect-photo', 'metadata' => ['primary' => true]]],
                'birthdays' => [['date' => ['year' => 1996, 'month' => 7, 'day' => 21], 'metadata' => ['primary' => true]]],
                'phoneNumbers' => [['canonicalForm' => '+639181234567', 'metadata' => ['primary' => true]]],
                'addresses' => [['formattedValue' => "Poblacion\nBongabong, Oriental Mindoro", 'metadata' => ['primary' => true]]],
            ]),
        ]);

        $this->postJson('/api/v1/auth/google', [
            'code' => '4/valid-auth-code',
            'redirect_uri' => 'https://arbitercoffeeshop.com/auth/google/callback',
            'code_verifier' => $verifierString,
        ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', 'redirect.user@example.com')
            ->assertJsonPath('data.user.name', 'Redirect User')
            ->assertJsonPath('data.user.profile_picture', 'https://lh3.googleusercontent.com/a/redirect-photo');

        Http::assertSent(function ($request) use ($verifierString) {
            return $request->url() === 'https://oauth2.googleapis.com/token'
                && $request['code'] === '4/valid-auth-code'
                && $request['redirect_uri'] === 'https://arbitercoffeeshop.com/auth/google/callback'
                && $request['code_verifier'] === $verifierString
                && $request['client_secret'] === 'test-google-secret'
                && $request['grant_type'] === 'authorization_code';
        });

        $user = User::where('email', 'redirect.user@example.com')->firstOrFail();
        $profile = $user->customerProfile()->firstOrFail();
        $this->assertSame('+639181234567', $profile->phone);
        $this->assertSame('1996-07-21', $profile->birthday?->format('Y-m-d'));
        $this->assertSame('Poblacion, Bongabong, Oriental Mindoro', $profile->address);
        $this->assertSame('https://lh3.googleusercontent.com/a/redirect-photo', $profile->profile_picture);
    }

    public function test_google_login_with_authorization_code_returns_401_on_invalid_grant(): void
    {
        config(['services.google.client_secret' => 'test-google-secret']);

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'error' => 'invalid_grant',
                'error_description' => 'Bad Request',
            ], 400),
        ]);

        $this->postJson('/api/v1/auth/google', [
            'code' => '4/expired-auth-code',
            'redirect_uri' => 'https://arbitercoffeeshop.com/auth/google/callback',
        ])
            ->assertStatus(401)
            ->assertJsonPath('success', false);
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
