<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;

class GoogleTokenVerifier
{
    private const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
    private const JWKS_CACHE_KEY = 'google_oauth_jwks';
    private const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
    private const TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
    private const PEOPLE_ME_URL = 'https://people.googleapis.com/v1/people/me';
    private const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
    private const ALLOWED_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
    private const CLOCK_SKEW_SECONDS = 60;

    /**
     * Verify a Google Identity Services RS256 ID token and return normalized claims.
     *
     * @return array{sub: string, email: string, name: string, picture: string|null}
     *
     * @throws InvalidArgumentException
     */
    public function verify(string $idToken, ?string $expectedClientId = null): array
    {
        $clientId = trim((string) ($expectedClientId ?? config('services.google.client_id')));
        if ($clientId === '') {
            throw new InvalidArgumentException('Google Sign-In is not configured.');
        }

        $parts = explode('.', $idToken);
        if (count($parts) !== 3) {
            throw new InvalidArgumentException('Invalid Google ID token format.');
        }

        [$headerB64, $payloadB64, $signatureB64] = $parts;

        $header = $this->decodeJsonPart($headerB64, 'header');
        $payload = $this->decodeJsonPart($payloadB64, 'payload');
        $signature = $this->base64UrlDecode($signatureB64);

        if ($signature === false || $signature === '') {
            throw new InvalidArgumentException('Invalid Google ID token signature encoding.');
        }

        if (($header['alg'] ?? null) !== 'RS256') {
            throw new InvalidArgumentException('Unsupported Google ID token signing algorithm.');
        }

        $kid = $header['kid'] ?? null;
        if (!is_string($kid) || $kid === '') {
            throw new InvalidArgumentException('Google ID token is missing key identifier.');
        }

        $this->validateClaims($payload, $clientId);

        $jwk = $this->findJwk($kid);
        if ($jwk === null) {
            throw new InvalidArgumentException('Unable to match Google signing key.');
        }

        $pem = $this->jwkToPem($jwk);
        $signedData = "{$headerB64}.{$payloadB64}";

        $verified = openssl_verify($signedData, $signature, $pem, OPENSSL_ALGO_SHA256);
        if ($verified !== 1) {
            throw new InvalidArgumentException('Google ID token signature verification failed.');
        }

        $email = strtolower(trim((string) $payload['email']));
        $name = trim((string) ($payload['name'] ?? ''));
        if ($name === '') {
            $name = trim((string) (($payload['given_name'] ?? '') . ' ' . ($payload['family_name'] ?? '')));
        }
        if ($name === '') {
            $name = strstr($email, '@', true) ?: 'Arbiter Guest';
        }

        return [
            'sub' => (string) $payload['sub'],
            'email' => $email,
            'name' => $name,
            'picture' => $this->sanitizePicture($payload['picture'] ?? null),
        ];
    }

    /**
     * Verify a Google OAuth2 access token via tokeninfo and fetch extended profile fields from Google People API.
     *
     * Falls back to the OpenID Connect userinfo endpoint for name/picture if People API is unavailable.
     *
     * @return array{sub: string, email: string, name: string, picture: string|null, phone: string|null, birthday: string|null, address: string|null}
     *
     * @throws InvalidArgumentException
     */
    public function verifyAccessTokenAndFetchProfile(string $accessToken, ?string $expectedClientId = null): array
    {
        $clientId = trim((string) ($expectedClientId ?? config('services.google.client_id')));
        if ($clientId === '') {
            throw new InvalidArgumentException('Google Sign-In is not configured.');
        }

        $token = trim($accessToken);
        if ($token === '') {
            throw new InvalidArgumentException('Google access token is required.');
        }

        $tokenInfoResponse = Http::timeout(10)->get(self::TOKENINFO_URL, [
            'access_token' => $token,
        ]);

        $tokenInfo = $tokenInfoResponse->json();
        if (!$tokenInfoResponse->successful() || !is_array($tokenInfo)) {
            throw new InvalidArgumentException('Invalid or expired Google access token.');
        }

        $audience = $tokenInfo['aud'] ?? $tokenInfo['azp'] ?? null;
        if (!is_string($audience) || !hash_equals($clientId, $audience)) {
            throw new InvalidArgumentException('Google access token audience does not match.');
        }

        $expiresIn = $tokenInfo['expires_in'] ?? null;
        if (!is_numeric($expiresIn) || (int) $expiresIn <= 0) {
            throw new InvalidArgumentException('Google access token has expired.');
        }

        $sub = $tokenInfo['sub'] ?? null;
        if (!is_string($sub) || trim($sub) === '') {
            throw new InvalidArgumentException('Google access token is missing subject.');
        }

        $rawEmail = $tokenInfo['email'] ?? null;
        if (!is_string($rawEmail) || trim($rawEmail) === '') {
            throw new InvalidArgumentException('Google access token is missing email.');
        }

        $emailVerified = $tokenInfo['email_verified'] ?? false;
        if ($emailVerified !== true && $emailVerified !== 'true') {
            throw new InvalidArgumentException('Google email address must be verified.');
        }

        $email = strtolower(trim($rawEmail));
        $profile = $this->fetchPeopleProfile($token, $email);

        return [
            'sub' => trim($sub),
            'email' => $email,
            'name' => $profile['name'],
            'picture' => $profile['picture'],
            'phone' => $profile['phone'],
            'birthday' => $profile['birthday'],
            'address' => $profile['address'],
        ];
    }

    /**
     * Exchange a Google OAuth2 authorization code (with optional PKCE verifier) and fetch profile details.
     *
     * @param  list<string>|null  $allowedRedirectUris
     * @return array{sub: string, email: string, name: string, picture: string|null, phone: string|null, birthday: string|null, address: string|null}
     *
     * @throws InvalidArgumentException
     */
    public function exchangeAuthorizationCodeAndFetchProfile(
        string $code,
        string $redirectUri,
        ?string $codeVerifier = null,
        ?string $expectedClientId = null,
        ?string $expectedClientSecret = null,
        ?array $allowedRedirectUris = null
    ): array {
        $clientId = trim((string) ($expectedClientId ?? config('services.google.client_id')));
        $clientSecret = trim((string) ($expectedClientSecret ?? config('services.google.client_secret')));
        $allowedUris = $allowedRedirectUris ?? config('services.google.redirect_uris', []);

        if ($clientId === '' || $clientSecret === '') {
            throw new InvalidArgumentException('Google redirect sign-in is not configured.');
        }

        $trimmedCode = trim($code);
        if ($trimmedCode === '') {
            throw new InvalidArgumentException('Google authorization code is required.');
        }

        $normalizedRedirectUri = rtrim(trim($redirectUri), '/');
        $normalizedAllowed = array_map(
            static fn ($uri): string => rtrim(trim((string) $uri), '/'),
            is_array($allowedUris) ? $allowedUris : []
        );

        if ($normalizedRedirectUri === '' || !in_array($normalizedRedirectUri, $normalizedAllowed, true)) {
            throw new InvalidArgumentException('Google redirect URI is not allowed.');
        }

        $formParams = [
            'code' => $trimmedCode,
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'redirect_uri' => trim($redirectUri),
            'grant_type' => 'authorization_code',
        ];

        $trimmedVerifier = trim((string) ($codeVerifier ?? ''));
        if ($trimmedVerifier !== '') {
            $formParams['code_verifier'] = $trimmedVerifier;
        }

        $tokenResponse = Http::asForm()->timeout(10)->post(self::TOKEN_ENDPOINT, $formParams);
        $tokenData = $tokenResponse->json();

        if (!$tokenResponse->successful() || !is_array($tokenData)) {
            Log::warning('Google OAuth token exchange failed.', [
                'status' => $tokenResponse->status(),
                'error' => is_array($tokenData) ? ($tokenData['error'] ?? null) : null,
            ]);
            throw new InvalidArgumentException('Invalid or expired Google authorization code.');
        }

        $idToken = isset($tokenData['id_token']) && is_string($tokenData['id_token'])
            ? trim($tokenData['id_token'])
            : '';
        $accessToken = isset($tokenData['access_token']) && is_string($tokenData['access_token'])
            ? trim($tokenData['access_token'])
            : '';

        if ($idToken !== '') {
            $idClaims = $this->verify($idToken, $clientId);

            if ($accessToken !== '') {
                $profile = $this->fetchPeopleProfile(
                    $accessToken,
                    $idClaims['email'],
                    $idClaims['name'],
                    $idClaims['picture']
                );
            } else {
                $profile = [
                    'name' => $idClaims['name'],
                    'picture' => $idClaims['picture'],
                    'phone' => null,
                    'birthday' => null,
                    'address' => null,
                ];
            }

            return [
                'sub' => $idClaims['sub'],
                'email' => $idClaims['email'],
                'name' => $profile['name'],
                'picture' => $profile['picture'],
                'phone' => $profile['phone'],
                'birthday' => $profile['birthday'],
                'address' => $profile['address'],
            ];
        }

        if ($accessToken !== '') {
            return $this->verifyAccessTokenAndFetchProfile($accessToken, $clientId);
        }

        throw new InvalidArgumentException('Google token response was missing required tokens.');
    }

    /**
     * Fetch profile details from Google People API, falling back to OIDC userinfo for name/picture.
     *
     * @return array{name: string, picture: string|null, phone: string|null, birthday: string|null, address: string|null}
     */
    private function fetchPeopleProfile(
        string $accessToken,
        string $email,
        string $fallbackName = '',
        ?string $fallbackPicture = null
    ): array {
        $name = $fallbackName;
        $picture = $fallbackPicture;
        $phone = null;
        $birthday = null;
        $address = null;
        $peopleLoaded = false;

        try {
            $peopleResponse = Http::withToken($accessToken)->timeout(10)->get(self::PEOPLE_ME_URL, [
                'personFields' => 'names,emailAddresses,photos,birthdays,phoneNumbers,addresses',
            ]);

            $person = $peopleResponse->json();
            if ($peopleResponse->successful() && is_array($person)) {
                $extractedName = $this->extractPrimaryName($person);
                if ($extractedName !== '') {
                    $name = $extractedName;
                }
                $extractedPicture = $this->sanitizePicture($this->extractPrimaryPhoto($person));
                if ($extractedPicture !== null) {
                    $picture = $extractedPicture;
                }
                $birthday = $this->extractBirthday($person);
                $phone = $this->extractPhoneNumber($person);
                $address = $this->extractAddress($person);
                $peopleLoaded = true;
            } else {
                Log::warning('Google People API request returned non-success status; falling back to userinfo.', [
                    'status' => $peopleResponse->status(),
                ]);
            }
        } catch (\Throwable $e) {
            Log::warning('Google People API request failed; falling back to userinfo.', [
                'error' => $e->getMessage(),
            ]);
        }

        if (!$peopleLoaded || $name === '' || $picture === null) {
            try {
                $userinfoResponse = Http::withToken($accessToken)->timeout(10)->get(self::USERINFO_URL);
                $userinfo = $userinfoResponse->json();
                if ($userinfoResponse->successful() && is_array($userinfo)) {
                    if ($name === '') {
                        $candidate = trim((string) ($userinfo['name'] ?? ''));
                        if ($candidate === '') {
                            $candidate = trim((string) (($userinfo['given_name'] ?? '') . ' ' . ($userinfo['family_name'] ?? '')));
                        }
                        $name = $candidate;
                    }
                    if ($picture === null) {
                        $picture = $this->sanitizePicture($userinfo['picture'] ?? null);
                    }
                }
            } catch (\Throwable $e) {
                Log::warning('Google userinfo fallback request failed.', [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        if ($name === '') {
            $name = strstr($email, '@', true) ?: 'Arbiter Guest';
        }

        return [
            'name' => $name,
            'picture' => $picture,
            'phone' => $phone,
            'birthday' => $birthday,
            'address' => $address,
        ];
    }

    /**
     * Extract primary display name from a Google People API person resource.
     *
     * @param  array<string, mixed>  $person
     */
    public function extractPrimaryName(array $person): string
    {
        $names = $person['names'] ?? null;
        if (!is_array($names)) {
            return '';
        }

        $fallback = '';
        foreach ($names as $entry) {
            if (!is_array($entry)) {
                continue;
            }

            $value = trim((string) ($entry['displayName'] ?? ''));
            if ($value === '') {
                $value = trim((string) (($entry['givenName'] ?? '') . ' ' . ($entry['familyName'] ?? '')));
            }

            if ($value === '') {
                continue;
            }

            if (($entry['metadata']['primary'] ?? false) === true) {
                return $value;
            }

            if ($fallback === '') {
                $fallback = $value;
            }
        }

        return $fallback;
    }

    /**
     * Extract primary non-default photo URL from a Google People API person resource.
     *
     * @param  array<string, mixed>  $person
     */
    public function extractPrimaryPhoto(array $person): ?string
    {
        $photos = $person['photos'] ?? null;
        if (!is_array($photos)) {
            return null;
        }

        $fallback = null;
        foreach ($photos as $entry) {
            if (!is_array($entry)) {
                continue;
            }

            if (($entry['metadata']['default'] ?? false) === true || ($entry['default'] ?? false) === true) {
                continue;
            }

            $url = isset($entry['url']) && is_string($entry['url']) ? trim($entry['url']) : '';
            if ($url === '') {
                continue;
            }

            if (($entry['metadata']['primary'] ?? false) === true) {
                return $url;
            }

            if ($fallback === null) {
                $fallback = $url;
            }
        }

        return $fallback;
    }

    /**
     * Extract a complete YYYY-MM-DD birthday from a Google People API person resource.
     *
     * @param  array<string, mixed>  $person
     */
    public function extractBirthday(array $person): ?string
    {
        $birthdays = $person['birthdays'] ?? null;
        if (!is_array($birthdays)) {
            return null;
        }

        $currentYear = (int) date('Y');
        $primaryDate = null;
        $accountDate = null;
        $firstValidDate = null;

        foreach ($birthdays as $entry) {
            if (!is_array($entry) || !isset($entry['date']) || !is_array($entry['date'])) {
                continue;
            }

            $date = $entry['date'];
            $year = $date['year'] ?? null;
            $month = $date['month'] ?? null;
            $day = $date['day'] ?? null;

            if (!is_int($year) || !is_int($month) || !is_int($day)) {
                continue;
            }

            if ($year < 1900 || $year > $currentYear || !checkdate($month, $day, $year)) {
                continue;
            }

            $formatted = sprintf('%04d-%02d-%02d', $year, $month, $day);

            if (($entry['metadata']['primary'] ?? false) === true && $primaryDate === null) {
                $primaryDate = $formatted;
            } elseif (($entry['metadata']['source']['type'] ?? null) === 'ACCOUNT' && $accountDate === null) {
                $accountDate = $formatted;
            } elseif ($firstValidDate === null) {
                $firstValidDate = $formatted;
            }
        }

        return $primaryDate ?? $accountDate ?? $firstValidDate;
    }

    /**
     * Extract a normalized phone number (<= 20 chars, >= 7 digits) from a Google People API person resource.
     *
     * @param  array<string, mixed>  $person
     */
    public function extractPhoneNumber(array $person): ?string
    {
        $phones = $person['phoneNumbers'] ?? null;
        if (!is_array($phones)) {
            return null;
        }

        $fallback = null;
        foreach ($phones as $entry) {
            if (!is_array($entry)) {
                continue;
            }

            $raw = $entry['canonicalForm'] ?? $entry['value'] ?? null;
            if (!is_string($raw)) {
                continue;
            }

            $clean = trim(preg_replace('/\s+/', ' ', $raw) ?? '');
            if ($clean === '') {
                continue;
            }

            if (strlen($clean) > 20) {
                $clean = substr(preg_replace('/[^+0-9]/', '', $clean) ?? '', 0, 20);
            }

            if (preg_match_all('/\d/', $clean) < 7) {
                continue;
            }

            if (($entry['metadata']['primary'] ?? false) === true) {
                return $clean;
            }

            if ($fallback === null) {
                $fallback = $clean;
            }
        }

        return $fallback;
    }

    /**
     * Extract a single-line delivery address (<= 500 chars) from a Google People API person resource.
     *
     * @param  array<string, mixed>  $person
     */
    public function extractAddress(array $person): ?string
    {
        $addresses = $person['addresses'] ?? null;
        if (!is_array($addresses)) {
            return null;
        }

        $fallback = null;
        foreach ($addresses as $entry) {
            if (!is_array($entry)) {
                continue;
            }

            $raw = '';
            if (isset($entry['formattedValue']) && is_string($entry['formattedValue'])) {
                $raw = $entry['formattedValue'];
            } else {
                $parts = [];
                foreach (['streetAddress', 'extendedAddress', 'city', 'region', 'postalCode', 'country'] as $field) {
                    $part = isset($entry[$field]) && is_string($entry[$field]) ? trim($entry[$field]) : '';
                    if ($part !== '') {
                        $parts[] = $part;
                    }
                }
                $raw = implode(', ', $parts);
            }

            $normalized = preg_replace('/\r?\n+/', ', ', $raw) ?? '';
            $normalized = preg_replace('/\s*,\s*/', ', ', $normalized) ?? '';
            $normalized = preg_replace('/(?:,\s*){2,}/', ', ', $normalized) ?? '';
            $normalized = preg_replace('/\s+/', ' ', $normalized) ?? '';
            $normalized = trim($normalized, " \t\n\r\0\x0B,");

            if ($normalized === '') {
                continue;
            }

            $normalized = mb_substr($normalized, 0, 500);

            if (($entry['metadata']['primary'] ?? false) === true) {
                return $normalized;
            }

            if ($fallback === null) {
                $fallback = $normalized;
            }
        }

        return $fallback;
    }

    /**
     * Allow only https:// avatar URLs that fit in customer_profiles.profile_picture (VARCHAR 255).
     */
    public function sanitizePicture(mixed $raw): ?string
    {
        if (!is_string($raw)) {
            return null;
        }

        $url = trim($raw);
        if ($url === '' || strlen($url) > 255 || !str_starts_with($url, 'https://')) {
            return null;
        }

        if (filter_var($url, FILTER_VALIDATE_URL) === false) {
            return null;
        }

        return $url;
    }

    /**
     * Validate standard Google ID token claims (iss, aud, exp, sub, email, email_verified).
     *
     * @param  array<string, mixed>  $payload
     */
    public function validateClaims(array $payload, string $clientId): void
    {
        $issuer = $payload['iss'] ?? null;
        if (!is_string($issuer) || !in_array($issuer, self::ALLOWED_ISSUERS, true)) {
            throw new InvalidArgumentException('Invalid Google ID token issuer.');
        }

        $audience = $payload['aud'] ?? null;
        if (!is_string($audience) || !hash_equals($clientId, $audience)) {
            throw new InvalidArgumentException('Google ID token audience does not match.');
        }

        $exp = $payload['exp'] ?? null;
        if (!is_numeric($exp) || ((int) $exp + self::CLOCK_SKEW_SECONDS) <= time()) {
            throw new InvalidArgumentException('Google ID token has expired.');
        }

        $sub = $payload['sub'] ?? null;
        if (!is_string($sub) || trim($sub) === '') {
            throw new InvalidArgumentException('Google ID token is missing subject.');
        }

        $email = $payload['email'] ?? null;
        if (!is_string($email) || trim($email) === '') {
            throw new InvalidArgumentException('Google ID token is missing email.');
        }

        $emailVerified = $payload['email_verified'] ?? false;
        if ($emailVerified !== true && $emailVerified !== 'true') {
            throw new InvalidArgumentException('Google email address must be verified.');
        }
    }

    /**
     * Convert an RSA JWK array (kty=RSA, n, e) into a PEM-encoded SubjectPublicKeyInfo key.
     *
     * @param  array<string, mixed>  $jwk
     */
    public function jwkToPem(array $jwk): string
    {
        if (($jwk['kty'] ?? null) !== 'RSA' || !isset($jwk['n'], $jwk['e']) || !is_string($jwk['n']) || !is_string($jwk['e'])) {
            throw new InvalidArgumentException('Invalid RSA JWK structure.');
        }

        $modulus = $this->base64UrlDecode($jwk['n']);
        $exponent = $this->base64UrlDecode($jwk['e']);

        if ($modulus === false || $exponent === false || $modulus === '' || $exponent === '') {
            throw new InvalidArgumentException('Invalid RSA JWK modulus or exponent.');
        }

        $rsaPublicKey = $this->derEncode(
            0x30,
            $this->derEncodeInteger($modulus) . $this->derEncodeInteger($exponent)
        );

        // OID for rsaEncryption (1.2.840.113549.1.1.1) + NULL parameters
        $algorithmIdentifier = $this->derEncode(
            0x30,
            "\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00"
        );

        // BIT STRING with 0 unused bits
        $bitString = $this->derEncode(0x03, "\x00" . $rsaPublicKey);

        $subjectPublicKeyInfo = $this->derEncode(0x30, $algorithmIdentifier . $bitString);

        return "-----BEGIN PUBLIC KEY-----\n"
            . chunk_split(base64_encode($subjectPublicKeyInfo), 64, "\n")
            . "-----END PUBLIC KEY-----\n";
    }

    /**
     * @return array<string, mixed>|null
     */
    private function findJwk(string $kid): ?array
    {
        $jwks = $this->fetchJwks(false);
        foreach ($jwks['keys'] ?? [] as $key) {
            if (is_array($key) && ($key['kid'] ?? null) === $kid) {
                return $key;
            }
        }

        // Bust cache once in case Google rotated signing keys.
        $jwks = $this->fetchJwks(true);
        foreach ($jwks['keys'] ?? [] as $key) {
            if (is_array($key) && ($key['kid'] ?? null) === $kid) {
                return $key;
            }
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function fetchJwks(bool $forceRefresh): array
    {
        if ($forceRefresh) {
            Cache::forget(self::JWKS_CACHE_KEY);
        }

        $cached = Cache::remember(self::JWKS_CACHE_KEY, now()->addHour(), function () {
            $response = Http::timeout(10)->get(self::JWKS_URL);
            if (!$response->successful()) {
                throw new InvalidArgumentException('Failed to fetch Google signing keys.');
            }

            $data = $response->json();
            if (!is_array($data) || !isset($data['keys']) || !is_array($data['keys'])) {
                throw new InvalidArgumentException('Malformed Google signing keys response.');
            }

            return $data;
        });

        return is_array($cached) ? $cached : [];
    }

    /**
     * @return array<string, mixed>
     */
    private function decodeJsonPart(string $segment, string $label): array
    {
        $raw = $this->base64UrlDecode($segment);
        if ($raw === false) {
            throw new InvalidArgumentException("Invalid Google ID token {$label} encoding.");
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            throw new InvalidArgumentException("Invalid Google ID token {$label} JSON.");
        }

        return $decoded;
    }

    private function base64UrlDecode(string $input): string|false
    {
        $remainder = strlen($input) % 4;
        if ($remainder > 0) {
            $input .= str_repeat('=', 4 - $remainder);
        }

        return base64_decode(strtr($input, '-_', '+/'), true);
    }

    private function derEncodeInteger(string $value): string
    {
        $value = ltrim($value, "\x00");
        if ($value === '') {
            $value = "\x00";
        } elseif ((ord($value[0]) & 0x80) !== 0) {
            $value = "\x00" . $value;
        }

        return $this->derEncode(0x02, $value);
    }

    private function derEncode(int $tag, string $value): string
    {
        return chr($tag) . $this->derLength(strlen($value)) . $value;
    }

    private function derLength(int $length): string
    {
        if ($length < 0x80) {
            return chr($length);
        }

        $bytes = ltrim(pack('N', $length), "\x00");

        return chr(0x80 | strlen($bytes)) . $bytes;
    }
}
