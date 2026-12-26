<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;

class GoogleTokenVerifier
{
    private const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
    private const JWKS_CACHE_KEY = 'google_oauth_jwks';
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
