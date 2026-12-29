<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class TokenRefreshMiddleware
{
    /**
     * Maximum number of days after expiration that a token can still be refreshed.
     */
    private const MAX_REFRESH_GRACE_DAYS = 7;

    /**
     * Handle an incoming request.
     *
     * This middleware allows recently expired tokens to be used for token refresh.
     * It validates that the token exists, falls within the grace window, and belongs
     * to an active, unlocked user.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->bearerToken();

        if (!$token) {
            return response()->json([
                'success' => false,
                'message' => 'Token required'
            ], 401);
        }

        // Find the token in the database (even if expired)
        $accessToken = PersonalAccessToken::findToken($token);

        if (!$accessToken) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid token'
            ], 401);
        }

        if ($accessToken->name === 'temp_2fa_token') {
            return response()->json([
                'success' => false,
                'message' => 'Temporary 2FA tokens cannot be refreshed'
            ], 403);
        }

        if (
            str_starts_with((string) $accessToken->name, 'impersonation:') ||
            in_array('impersonate', (array) ($accessToken->abilities ?? []), true)
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Impersonation tokens cannot be refreshed.'
            ], 403);
        }

        if ($accessToken->expires_at && $accessToken->expires_at->lt(now()->subDays(self::MAX_REFRESH_GRACE_DAYS))) {
            $accessToken->delete();

            return response()->json([
                'success' => false,
                'message' => 'Token refresh window has expired. Please sign in again.'
            ], 401);
        }

        // Get the tokenable (user) associated with the token
        $tokenable = $accessToken->tokenable;

        if (!$tokenable || (method_exists($tokenable, 'trashed') && $tokenable->trashed())) {
            return response()->json([
                'success' => false,
                'message' => 'Token owner not found'
            ], 401);
        }

        if (method_exists($tokenable, 'isLocked') && $tokenable->isLocked()) {
            return response()->json([
                'success' => false,
                'message' => 'Account is temporarily locked due to too many failed login attempts. Please try again later.'
            ], 423);
        }

        // Attach the current access token so currentAccessToken() is populated
        if (method_exists($tokenable, 'withAccessToken')) {
            $tokenable->withAccessToken($accessToken);
        }

        // Authenticate the user using Sanctum's guard
        // We manually set the user on the guard to bypass expiration checks
        Auth::guard('sanctum')->setUser($tokenable);

        // Also set the user resolver for $request->user()
        $request->setUserResolver(function () use ($tokenable) {
            return $tokenable;
        });

        return $next($request);
    }
}
