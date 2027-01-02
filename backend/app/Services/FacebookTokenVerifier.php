<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use InvalidArgumentException;

class FacebookTokenVerifier
{
    private const GRAPH_BASE_URL = 'https://graph.facebook.com';

    /**
     * Exchange a Facebook OAuth2 authorization code for an access token and fetch the normalized user profile.
     *
     * @return array{id: string, email: string|null, name: string, picture: string|null}
     *
     * @throws InvalidArgumentException
     */
    public function exchangeAuthorizationCodeAndFetchProfile(string $code, string $redirectUri): array
    {
        $clientId = trim((string) config('services.facebook.client_id'));
        $clientSecret = trim((string) config('services.facebook.client_secret'));

        if ($clientId === '' || $clientSecret === '') {
            throw new InvalidArgumentException('Facebook Sign-In is not configured.');
        }

        $trimmedCode = trim($code);
        $trimmedRedirect = trim($redirectUri);
        if ($trimmedCode === '' || $trimmedRedirect === '') {
            throw new InvalidArgumentException('Facebook authorization code and redirect URI are required.');
        }

        if (!$this->isAllowedRedirectUri($trimmedRedirect)) {
            throw new InvalidArgumentException('Invalid Facebook redirect URI.');
        }

        $version = $this->graphVersion();
        $response = Http::timeout(10)->get(self::GRAPH_BASE_URL . "/{$version}/oauth/access_token", [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'redirect_uri' => $trimmedRedirect,
            'code' => $trimmedCode,
        ]);

        $payload = $response->json();
        if (!$response->successful() || !is_array($payload) || empty($payload['access_token'])) {
            throw new InvalidArgumentException('Unable to exchange Facebook authorization code.');
        }

        return $this->fetchProfile((string) $payload['access_token']);
    }

    /**
     * Verify a Facebook access token via debug_token and fetch the normalized user profile.
     *
     * @return array{id: string, email: string|null, name: string, picture: string|null}
     *
     * @throws InvalidArgumentException
     */
    public function verifyAccessTokenAndFetchProfile(string $accessToken): array
    {
        $clientId = trim((string) config('services.facebook.client_id'));
        $clientSecret = trim((string) config('services.facebook.client_secret'));

        if ($clientId === '' || $clientSecret === '') {
            throw new InvalidArgumentException('Facebook Sign-In is not configured.');
        }

        $token = trim($accessToken);
        if ($token === '') {
            throw new InvalidArgumentException('Facebook access token is required.');
        }

        $version = $this->graphVersion();
        $response = Http::timeout(10)->get(self::GRAPH_BASE_URL . "/{$version}/debug_token", [
            'input_token' => $token,
            'access_token' => "{$clientId}|{$clientSecret}",
        ]);

        $payload = $response->json();
        $data = is_array($payload) ? ($payload['data'] ?? null) : null;
        if (
            !$response->successful()
            || !is_array($data)
            || empty($data['is_valid'])
            || (string) ($data['app_id'] ?? '') !== $clientId
        ) {
            throw new InvalidArgumentException('Invalid or expired Facebook access token.');
        }

        return $this->fetchProfile($token);
    }

    /**
     * Fetch the authenticated user's profile from the Facebook Graph API using appsecret_proof.
     *
     * @return array{id: string, email: string|null, name: string, picture: string|null}
     *
     * @throws InvalidArgumentException
     */
    public function fetchProfile(string $accessToken): array
    {
        $clientSecret = trim((string) config('services.facebook.client_secret'));
        $token = trim($accessToken);
        if ($token === '') {
            throw new InvalidArgumentException('Facebook access token is required.');
        }

        $params = [
            'fields' => 'id,name,email,picture.type(large)',
            'access_token' => $token,
        ];

        if ($clientSecret !== '') {
            $params['appsecret_proof'] = hash_hmac('sha256', $token, $clientSecret);
        }

        $version = $this->graphVersion();
        $response = Http::timeout(10)->get(self::GRAPH_BASE_URL . "/{$version}/me", $params);
        $profile = $response->json();

        if (!$response->successful() || !is_array($profile) || empty($profile['id'])) {
            throw new InvalidArgumentException('Unable to retrieve Facebook profile.');
        }

        $rawEmail = isset($profile['email']) ? strtolower(trim((string) $profile['email'])) : '';
        $email = $rawEmail !== '' && filter_var($rawEmail, FILTER_VALIDATE_EMAIL) ? $rawEmail : null;

        $name = trim((string) ($profile['name'] ?? ''));
        if ($name === '') {
            $name = $email ? (strstr($email, '@', true) ?: 'Facebook User') : 'Facebook User';
        }

        $rawPicture = $profile['picture']['data']['url'] ?? null;
        $picture = is_string($rawPicture) && str_starts_with($rawPicture, 'https://') ? $rawPicture : null;

        return [
            'id' => (string) $profile['id'],
            'email' => $email,
            'name' => $name,
            'picture' => $picture,
        ];
    }

    /**
     * Verify and decode a Meta HMAC-SHA256 signed_request (used by the Data Deletion Callback).
     *
     * @return array<string, mixed>
     *
     * @throws InvalidArgumentException
     */
    public function parseSignedRequest(string $signedRequest): array
    {
        $clientSecret = trim((string) config('services.facebook.client_secret'));
        if ($clientSecret === '') {
            throw new InvalidArgumentException('Facebook App Secret is not configured.');
        }

        $parts = explode('.', trim($signedRequest), 2);
        if (count($parts) !== 2) {
            throw new InvalidArgumentException('Invalid signed_request format.');
        }

        [$encodedSig, $encodedPayload] = $parts;
        $sig = $this->base64UrlDecode($encodedSig);
        $rawPayload = $this->base64UrlDecode($encodedPayload);

        if ($sig === false || $rawPayload === false) {
            throw new InvalidArgumentException('Invalid signed_request encoding.');
        }

        $data = json_decode($rawPayload, true);
        if (!is_array($data)) {
            throw new InvalidArgumentException('Invalid signed_request payload.');
        }

        if (strtoupper((string) ($data['algorithm'] ?? '')) !== 'HMAC-SHA256') {
            throw new InvalidArgumentException('Unsupported signed_request algorithm.');
        }

        $expectedSig = hash_hmac('sha256', $encodedPayload, $clientSecret, true);
        if (!hash_equals($expectedSig, $sig)) {
            throw new InvalidArgumentException('Invalid signed_request signature.');
        }

        return $data;
    }

    private function graphVersion(): string
    {
        $version = trim((string) config('services.facebook.graph_version', 'v21.0'));
        return $version !== '' ? $version : 'v21.0';
    }

    private function isAllowedRedirectUri(string $redirectUri): bool
    {
        $allowed = config('services.facebook.redirect_uris', []);
        if (!is_array($allowed) || empty($allowed)) {
            return false;
        }

        $normalizedTarget = $this->normalizeUri($redirectUri);
        if ($normalizedTarget === null) {
            return false;
        }

        foreach ($allowed as $candidate) {
            if (!is_string($candidate) || trim($candidate) === '') {
                continue;
            }
            if ($this->normalizeUri(trim($candidate)) === $normalizedTarget) {
                return true;
            }
        }

        return false;
    }

    private function normalizeUri(string $uri): ?string
    {
        $parts = parse_url($uri);
        if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            return null;
        }

        $scheme = strtolower($parts['scheme']);
        $host = strtolower($parts['host']);
        $port = isset($parts['port']) ? ':' . $parts['port'] : '';
        $path = rtrim((string) ($parts['path'] ?? ''), '/');

        return "{$scheme}://{$host}{$port}{$path}";
    }

    private function base64UrlDecode(string $input): string|false
    {
        $remainder = strlen($input) % 4;
        if ($remainder > 0) {
            $input .= str_repeat('=', 4 - $remainder);
        }
        return base64_decode(strtr($input, '-_', '+/'), true);
    }
}
