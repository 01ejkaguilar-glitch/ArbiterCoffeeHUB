<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class CacheResponse
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, int $seconds = 60): Response
    {
        // Only cache GET requests
        if ($request->method() !== 'GET') {
            return $next($request);
        }

        // Don't cache authenticated user-specific data (including Sanctum bearer tokens on public routes)
        if ($request->user() || $request->user('sanctum') || $request->bearerToken()) {
            return $next($request);
        }

        // Don't cache requests with certain query parameters that indicate personalization
        if ($this->hasPersonalizationParams($request)) {
            return $next($request);
        }

        // Generate cache key based on URL and query parameters
        $cacheKey = $this->getCacheKey($request);

        // Try to get cached response
        $cachedResponse = Cache::get($cacheKey);

        if ($cachedResponse) {
            $response = response()->json($cachedResponse['data'])
                ->header('X-Cache', 'HIT')
                ->header('Cache-Control', "public, max-age={$seconds}")
                ->header('X-Cache-Timestamp', $cachedResponse['timestamp']);

            if (config('app.debug')) {
                $response->header('X-Cache-Key', $cacheKey);
            }

            return $response;
        }

        // Process request
        $response = $next($request);

        // Cache successful JSON responses
        if ($response->isSuccessful() && $response->headers->get('Content-Type') === 'application/json') {
            $content = json_decode($response->getContent(), true);

            if ($content && isset($content['success']) && $content['success']) {
                $cacheData = [
                    'data' => $content,
                    'timestamp' => now()->toISOString(),
                    'url' => $request->fullUrl(),
                    'user_agent' => $request->userAgent()
                ];

                Cache::put($cacheKey, $cacheData, now()->addSeconds($seconds));
            }
        }

        $response->headers->set('X-Cache', 'MISS');
        if (config('app.debug')) {
            $response->headers->set('X-Cache-Key', $cacheKey);
        }
        $response->headers->set('Cache-Control', "public, max-age={$seconds}");

        return $response;
    }

    /**
     * Check if request has personalization parameters that shouldn't be cached
     */
    private function hasPersonalizationParams(Request $request): bool
    {
        $personalizationParams = [
            'user_id',
            'customer_id',
            'session_id',
            'token',
            'api_key',
            'auth_token',
            'personalized'
        ];

        foreach ($personalizationParams as $param) {
            if ($request->has($param)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Bump the shared response cache version so public cached routes immediately
     * serve fresh data after admin catalog/settings writes.
     */
    public static function invalidate(): void
    {
        Cache::forever('api_cache_version', ((int) Cache::get('api_cache_version', 1)) + 1);
    }

    /**
     * Generate a cache key for the request.
     */
    private function getCacheKey(Request $request): string
    {
        $url = $request->url();
        $queryParams = $request->query();

        ksort($queryParams);
        $version = (int) Cache::get('api_cache_version', 1);

        return 'api_cache:v' . $version . ':' . md5($url . serialize($queryParams));
    }
}
