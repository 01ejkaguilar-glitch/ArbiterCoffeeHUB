<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Http\Requests\RegisterUserRequest;
use App\Models\CustomerProfile;
use App\Models\User;
use App\Services\ArbiterPassService;
use App\Services\AuditLogService;
use App\Services\GoogleTokenVerifier;
use App\Services\PlatformStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Auth\Events\PasswordReset;
use Laravel\Sanctum\PersonalAccessToken;
use Spatie\Permission\Exceptions\RoleDoesNotExist;

class AuthController extends BaseController
{
    /**
     * Register a new user
     */
    public function register(RegisterUserRequest $request)
    {
        if (!app(PlatformStatusService::class)->isEnabled('public_registration_enabled', true)) {
            return $this->sendError('New account registration is temporarily paused.', 503);
        }

        $user = User::create([
            'name' => $request->validated('name'),
            'email' => $request->validated('email'),
            'password' => Hash::make($request->validated('password')),
        ]);

        // Assign default role (customer) if it exists — avoid throwing if role missing
        try {
            $user->assignRole('customer');
        } catch (RoleDoesNotExist $e) {
            Log::warning('Default role "customer" not found — skipping assignRole during registration.');
        }

        if ($request->filled('phone')) {
            CustomerProfile::updateOrCreate(
                ['user_id' => $user->id],
                ['phone' => $request->validated('phone')]
            );
        }

        // Log successful registration for audit
        app(AuditLogService::class)->logDataChangeEvent(
            'created',
            'App\Models\User',
            $user->id,
            $request,
            $user
        );

        $token = $user->createToken('auth_token', ['*'], now()->addDays(7))->plainTextToken;
        $roles = $user->getRoleNames()->toArray();
        if (empty($roles)) {
            $roles = ['customer'];
        }

        return $this->sendResponse([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $roles[0],
                'roles' => $roles,
                'profile_picture' => $user->customerProfile?->profile_picture,
                'vip' => app(ArbiterPassService::class)->vipSummaryForUser($user),
            ],
            'token' => $token,
            'expires_in' => '7 days'
        ], 'User registered successfully', 201);
    }

    /**
     * Login user
     */
    public function login(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|email',
            'password' => 'required',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $email = $request->input('email');
        $password = $request->input('password');

        $user = User::where('email', $email)->first();

        if ($user && $user->isLocked()) {
            return $this->sendError('Account is temporarily locked due to too many failed login attempts. Please try again later.', 423);
        }

        // Check if user exists and password is correct
        if ($user && Hash::check($password, $user->password)) {
            // Valid credentials - check if 2FA is required
            if ($user->two_factor_enabled && $user->isTwoFaConfirmed()) {
                // 2FA is enabled and confirmed, require verification code
                $tempToken = $user->createToken('temp_2fa_token', ['2fa_verification'], now()->addMinutes(10))->plainTextToken;

                return $this->sendResponse([
                    'requires_2fa' => true,
                    'temp_token' => $tempToken,
                    'expires_in' => '10 minutes'
                ], 'Two-factor authentication required', 200);
            }

            // Proceed with normal login (no 2FA or 2FA not required)
            $rememberMe = $request->boolean('rememberMe');
            // Reduce remember-me token expiration to 7 days max (security requirement)
            $expiresAt = now()->addDays(7);
            $token = $user->createToken('auth_token', ['*'], $expiresAt)->plainTextToken;

            // Reset failed login attempts on successful login
            $user->resetFailedLoginAttempts();

            // Get user roles
            $roles = $user->getRoleNames();

            // Assign default customer role if no roles assigned (guard against missing role)
            if ($roles->isEmpty()) {
                try {
                    $user->assignRole('customer');
                    $roles = $user->getRoleNames();
                } catch (RoleDoesNotExist $e) {
                    Log::warning('Default role "customer" not found — skipping assignRole during login.');
                    $roles = collect();
                }
            }

            $primaryRole = $roles->first() ?? 'customer';

            // Log successful login for audit
            app(AuditLogService::class)->logAuthEvent(
                'login',
                $request,
                $user,
                true // Indicates success
            );

            return $this->sendResponse([
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $primaryRole,
                    'roles' => $roles,
                    'profile_picture' => $user->customerProfile?->profile_picture,
                    'vip' => app(ArbiterPassService::class)->vipSummaryForUser($user),
                ],
                'token' => $token,
                'expires_in' => '7 days'
            ], 'Login successful');
        } else {
            // Invalid credentials (either user doesn't exist or password is wrong)
            // Increment failed login attempts only if user exists (to avoid leaking info about non-existent users)
            if ($user) {
                $user->incrementFailedLoginAttempts();
            }

            // Log failed login attempt for audit
            app(AuditLogService::class)->logAuthEvent(
                'failed_login',
                $request,
                $user ?? null, // User object if exists, null otherwise
                false // Indicates failure
            );

            return $this->sendError('Invalid credentials', 401);
        }
    }

    /**
     * Logout user
     */
    public function logout(Request $request)
    {
        $user = $request->user();
        $token = $request->user()->currentAccessToken();
        $tokenName = (string) ($token->name ?? '');
        $token?->delete();

        if (str_starts_with($tokenName, 'impersonation:')) {
            $parts = explode(':', $tokenName, 3);
            app(AuditLogService::class)->record(
                'security',
                'impersonation_ended',
                "Ended audited View As session for {$user->email}",
                $request,
                $user,
                User::class,
                $user->id,
                [
                    'actor_id' => isset($parts[1]) ? (int) $parts[1] : null,
                    'reason' => $parts[2] ?? '',
                ],
                'info'
            );
        } else {
            // Log logout for audit
            app(AuditLogService::class)->logAuthEvent(
                'logout',
                $request,
                $user,
                true
            );
        }

        return $this->sendResponse(null, 'Logged out successfully');
    }

    /**
     * Verify two-factor authentication code
     *
     * @param  Request  $request
     * @return JsonResponse
     */
    public function verifyTwoFa(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'temp_token' => 'required|string',
            'code' => ['required', 'string', 'regex:/^[0-9]{6}$/'], // 6-digit code
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $tempToken = $request->input('temp_token');
        $code = $request->input('code');

        // Validate the temporary token via Sanctum hashed lookup
        $accessToken = PersonalAccessToken::findToken($tempToken);
        $user = null;
        if (
            $accessToken &&
            $accessToken->name === 'temp_2fa_token' &&
            $accessToken->can('2fa_verification') &&
            (!$accessToken->expires_at || $accessToken->expires_at->isFuture())
        ) {
            $user = $accessToken->tokenable;
        }

        if (!$user) {
            return $this->sendError('Invalid or expired temporary token', 401);
        }

        // Verify the 2FA code
        if (!$user->verifyTwoFaCode($code)) {
            // Log failed 2FA attempt for audit
            app(AuditLogService::class)->logAuthEvent(
                'failed_2fa',
                $request,
                $user,
                false // Indicates failure
            );

            return $this->sendError('Invalid verification code', 401);
        }

        // Mark 2FA as confirmed if not already
        if (!$user->isTwoFaConfirmed()) {
            $user->confirmTwoFaSetup();
        }

        // Delete the temporary token
        $user->tokens()->where('name', 'temp_2fa_token')->delete();

        // Generate the actual auth token
        $token = $user->createToken('auth_token', ['*'], now()->addDays(7))->plainTextToken;

        // Get user roles
        $roles = $user->getRoleNames();

        // Assign default customer role if no roles assigned (guard against missing role)
        if ($roles->isEmpty()) {
            try {
                $user->assignRole('customer');
                $roles = $user->getRoleNames();
            } catch (RoleDoesNotExist $e) {
                Log::warning('Default role "customer" not found — skipping assignRole during 2fa verification.');
                $roles = collect();
            }
        }

        $primaryRole = $roles->first() ?? 'customer';

        // Log successful 2FA verification for audit
        app(AuditLogService::class)->logAuthEvent(
            'login_2fa',
            $request,
            $user,
            true // Indicates success
        );

        return $this->sendResponse([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $primaryRole,
                'roles' => $roles,
                'profile_picture' => $user->customerProfile?->profile_picture,
                'vip' => app(ArbiterPassService::class)->vipSummaryForUser($user),
            ],
            'token' => $token,
            'expires_in' => '7 days'
        ], 'Two-factor authentication verified successfully');
    }

    /**
     * Get authenticated user
     */
    public function user(Request $request)
    {
        $user = $request->user();
        $roles = $user->getRoleNames();
        $primaryRole = $roles->first() ?? 'customer';

        $impersonation = null;
        $token = $user->currentAccessToken();
        $tokenName = (string) ($token->name ?? '');
        if (str_starts_with($tokenName, 'impersonation:')) {
            $parts = explode(':', $tokenName, 3);
            $impersonation = [
                'active' => true,
                'actor_id' => isset($parts[1]) ? (int) $parts[1] : null,
                'reason' => $parts[2] ?? '',
                'expires_at' => $token->expires_at?->toISOString(),
            ];
        }

        return $this->sendResponse([
            'user' => array_filter([
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $primaryRole,
                'roles' => $roles,
                'permissions' => $user->getAllPermissions()->pluck('name'),
                'profile_picture' => $user->customerProfile?->profile_picture,
                'vip' => app(ArbiterPassService::class)->vipSummaryForUser($user),
                'impersonation' => $impersonation,
            ], static fn ($v) => $v !== null),
        ]);
    }

    /**
     * Refresh authentication token
     */
    public function refreshToken(Request $request)
    {
        $user = $request->user();

        if (!$user) {
            return $this->sendError('Unable to authenticate user', 401);
        }

        $currentToken = $user->currentAccessToken();
        if (
            $currentToken &&
            (str_starts_with((string) $currentToken->name, 'impersonation:') ||
                in_array('impersonate', (array) ($currentToken->abilities ?? []), true))
        ) {
            return $this->sendError('Impersonation tokens cannot be refreshed.', 403);
        }

        try {
            // Delete current token
            $currentToken?->delete();

            // Create new token with 7-day expiration
            $token = $user->createToken('auth_token', ['*'], now()->addDays(7))->plainTextToken;

            return $this->sendResponse([
                'token' => $token,
                'expires_in' => '7 days'
            ], 'Token refreshed successfully');
        } catch (\Exception $e) {
            Log::error('Token refresh failed', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return $this->sendError('Failed to refresh token', 500);
        }
    }

    /**
     * Send password reset link
     */
    public function forgotPassword(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|email',
        ]);

        if ($validator->fails()) {
            return $this->sendError('Please enter a valid email address', 422, $validator->errors()->toArray());
        }

        // Always return success to prevent email enumeration
        Password::sendResetLink($request->only('email'));

        return $this->sendResponse(null, 'If an account with that email exists, a password reset link has been sent.');
    }

    /**
     * Reset password
     */
    public function resetPassword(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'token' => 'required',
            'email' => 'required|email',
            'password' => [
                'required',
                'string',
                'min:8',
                'confirmed',
                'regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/',
            ],
        ], [
            'password.regex' => 'Password must contain at least one uppercase letter, one lowercase letter, one number, one special character, and be at least 8 characters long.',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $targetUser = User::where('email', $request->input('email'))->first();
        if ($targetUser && $targetUser->passwordIsInHistory($request->input('password'))) {
            return $this->sendValidationError([
                'password' => ['You cannot reuse one of your recent passwords.']
            ]);
        }

        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                $user->forceFill([
                    'password' => Hash::make($password)
                ])->setRememberToken(Str::random(60));

                // Add new password to history and reset failed attempts
                $user->addPasswordToHistory(Hash::make($password));
                $user->resetFailedLoginAttempts();

                $user->save();

                event(new PasswordReset($user));

                // Revoke all tokens for security
                $user->tokens()->delete();
            }
        );

        if ($status === Password::PASSWORD_RESET) {
            return $this->sendResponse(null, 'Password reset successfully. Please login with your new password.');
        }

        return $this->sendError(__($status), 400);
    }

    /**
     * Publicly expose enabled OAuth providers so the SPA can render sign-in options dynamically.
     */
    public function providers()
    {
        $googleClientId = trim((string) config('services.google.client_id'));
        $googleClientSecret = trim((string) config('services.google.client_secret'));
        $redirectUris = config('services.google.redirect_uris', []);
        $primaryRedirectUri = '';
        if (is_array($redirectUris)) {
            foreach ($redirectUris as $uri) {
                $candidate = trim((string) $uri);
                if ($candidate !== '') {
                    $primaryRedirectUri = $candidate;
                    break;
                }
            }
        }

        $googleEnabled = $googleClientId !== '' && app(PlatformStatusService::class)->isEnabled('google_oauth_enabled', true);
        $redirectMode = $googleEnabled && $googleClientSecret !== '' && $primaryRedirectUri !== '';

        return $this->sendResponse([
            'google' => [
                'enabled' => $googleEnabled,
                'client_id' => $googleEnabled ? $googleClientId : null,
                'mode' => $redirectMode ? 'redirect' : 'popup',
                'redirect_uri' => $redirectMode ? $primaryRedirectUri : null,
            ],
        ], 'Authentication providers retrieved successfully');
    }

    /**
     * Authenticate or register a user via a Google OAuth2 authorization code, access token, or GIS ID token.
     */
    public function googleLogin(Request $request, GoogleTokenVerifier $verifier)
    {
        $validator = Validator::make($request->all(), [
            'code' => ['nullable', 'required_without_all:credential,access_token', 'string', 'max:2048'],
            'redirect_uri' => ['nullable', 'required_with:code', 'url', 'max:500'],
            'code_verifier' => ['nullable', 'string', 'min:43', 'max:128'],
            'credential' => ['nullable', 'required_without_all:code,access_token', 'string', 'max:4096'],
            'access_token' => ['nullable', 'required_without_all:code,credential', 'string', 'max:4096'],
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        if (trim((string) config('services.google.client_id')) === '') {
            return $this->sendError('Google Sign-In is not configured.', 503);
        }

        if (!app(PlatformStatusService::class)->isEnabled('google_oauth_enabled', true)) {
            return $this->sendError('Google Sign-In is temporarily disabled.', 503);
        }

        $authCode = trim((string) $request->input('code'));
        if ($authCode !== '' && trim((string) config('services.google.client_secret')) === '') {
            return $this->sendError('Google redirect sign-in is not configured.', 503);
        }

        try {
            if ($authCode !== '') {
                $codeVerifier = trim((string) $request->input('code_verifier'));
                $claims = $verifier->exchangeAuthorizationCodeAndFetchProfile(
                    $authCode,
                    (string) $request->input('redirect_uri'),
                    $codeVerifier !== '' ? $codeVerifier : null
                );
            } else {
                $accessToken = trim((string) $request->input('access_token'));
                if ($accessToken !== '') {
                    $claims = $verifier->verifyAccessTokenAndFetchProfile($accessToken);
                } else {
                    $claims = array_merge(
                        [
                            'phone' => null,
                            'birthday' => null,
                            'address' => null,
                        ],
                        $verifier->verify((string) $request->input('credential'))
                    );
                }
            }
        } catch (\InvalidArgumentException $e) {
            app(AuditLogService::class)->logAuthEvent(
                'failed_google_login',
                $request,
                null,
                false
            );

            return $this->sendError($e->getMessage(), 401);
        }

        $googleId = $claims['sub'];
        $email = $claims['email'];

        $user = User::where('google_id', $googleId)->first();
        if (!$user) {
            $user = User::whereRaw('LOWER(email) = ?', [$email])->first();
        }

        if ($user) {
            if ($user->isLocked()) {
                return $this->sendError('Account is temporarily locked due to too many failed login attempts. Please try again later.', 423);
            }

            if ($user->google_id && $user->google_id !== $googleId) {
                return $this->sendError('This email is already linked to a different Google account.', 409);
            }

            if (!$user->google_id) {
                $user->google_id = $googleId;
            }
            if (!$user->email_verified_at) {
                $user->email_verified_at = now();
            }
            if (trim((string) $user->name) === '' || $user->name === 'Arbiter Guest') {
                $user->name = $claims['name'];
            }
            if ($user->isDirty()) {
                $user->save();
            }

            $profile = CustomerProfile::firstOrCreate(['user_id' => $user->id]);
            if (
                $claims['picture'] !== null
                && (empty($profile->profile_picture) || str_starts_with($profile->profile_picture, 'https://'))
            ) {
                $profile->profile_picture = $claims['picture'];
            }
            if (empty(trim((string) $profile->phone)) && !empty($claims['phone'])) {
                $profile->phone = $claims['phone'];
            }
            if ($profile->birthday === null && !empty($claims['birthday'])) {
                $profile->birthday = $claims['birthday'];
            }
            if (empty(trim((string) $profile->address)) && !empty($claims['address'])) {
                $profile->address = $claims['address'];
            }
            if ($profile->isDirty()) {
                $profile->save();
            }

            if ($user->two_factor_enabled && $user->isTwoFaConfirmed()) {
                $tempToken = $user->createToken('temp_2fa_token', ['2fa_verification'], now()->addMinutes(10))->plainTextToken;

                return $this->sendResponse([
                    'requires_2fa' => true,
                    'temp_token' => $tempToken,
                    'expires_in' => '10 minutes',
                ], 'Two-factor authentication required', 200);
            }

            $user->resetFailedLoginAttempts();
        } else {
            $user = new User([
                'name' => $claims['name'],
                'email' => $email,
                'google_id' => $googleId,
                'password' => Hash::make(Str::random(32)),
            ]);
            $user->email_verified_at = now();
            $user->save();

            $initialProfile = array_filter([
                'profile_picture' => $claims['picture'] ?? null,
                'phone' => $claims['phone'] ?? null,
                'birthday' => $claims['birthday'] ?? null,
                'address' => $claims['address'] ?? null,
            ], static fn ($value) => $value !== null && $value !== '');

            $profile = CustomerProfile::firstOrCreate(
                ['user_id' => $user->id],
                $initialProfile
            );

            try {
                $user->assignRole('customer');
            } catch (RoleDoesNotExist $e) {
                Log::warning('Default role "customer" not found — skipping assignRole during Google registration.');
            }

            app(AuditLogService::class)->logDataChangeEvent(
                'created',
                'App\Models\User',
                $user->id,
                $request,
                $user
            );
        }

        $roles = $user->getRoleNames();
        if ($roles->isEmpty()) {
            try {
                $user->assignRole('customer');
                $roles = $user->getRoleNames();
            } catch (RoleDoesNotExist $e) {
                Log::warning('Default role "customer" not found — skipping assignRole during Google login.');
                $roles = collect();
            }
        }

        $primaryRole = $roles->first() ?? 'customer';
        $token = $user->createToken('auth_token', ['*'], now()->addDays(7))->plainTextToken;

        app(AuditLogService::class)->logAuthEvent(
            'google_login',
            $request,
            $user,
            true
        );

        return $this->sendResponse([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $primaryRole,
                'roles' => $roles,
                'profile_picture' => $profile->profile_picture,
                'vip' => app(ArbiterPassService::class)->vipSummaryForUser($user),
            ],
            'token' => $token,
            'expires_in' => '7 days',
        ], 'Google login successful');
    }
}
