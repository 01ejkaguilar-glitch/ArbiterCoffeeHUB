<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Log;

class HealthCheckController extends Controller
{
    /**
     * Minimal public liveness probe (no internal metadata, disk writes, or error text).
     */
    public function ping()
    {
        return response()->json([
            'status' => 'ok',
            'timestamp' => now()->toISOString(),
        ], 200);
    }

    /**
     * Perform comprehensive health check (admin-only)
     */
    public function check(Request $request)
    {
        $checks = [
            'status' => 'healthy',
            'timestamp' => now()->toISOString(),
            'version' => config('app.version', '1.0.0'),
            'environment' => config('app.env'),
            'services' => [],
            'metrics' => [],
        ];

        // Database check
        $checks['services']['database'] = $this->checkDatabase();

        // Cache check
        $checks['services']['cache'] = $this->checkCache();

        // Storage check
        $checks['services']['storage'] = $this->checkStorage();

        // Queue check
        $checks['services']['queue'] = $this->checkQueue();

        // Performance metrics
        $checks['metrics'] = $this->getMetrics();

        // Determine overall status
        $hasErrors = collect($checks['services'])->contains(function ($service) {
            return $service['status'] !== 'ok';
        });

        $checks['status'] = $hasErrors ? 'unhealthy' : 'healthy';

        return response()->json($checks, $hasErrors ? 503 : 200);
    }

    /**
     * Check database connectivity
     */
    private function checkDatabase(): array
    {
        try {
            $start = microtime(true);
            DB::select('SELECT 1');
            $duration = round((microtime(true) - $start) * 1000, 2);

            return [
                'status' => 'ok',
                'response_time_ms' => $duration,
                'message' => 'Database connection successful'
            ];
        } catch (\Exception $e) {
            Log::error('Health check database failure', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'message' => config('app.debug') ? 'Database connection failed: ' . $e->getMessage() : 'Database connection failed'
            ];
        }
    }

    /**
     * Check cache connectivity
     */
    private function checkCache(): array
    {
        try {
            $start = microtime(true);
            Cache::store()->put('health_check', 'ok', 10);
            $value = Cache::store()->get('health_check');
            $duration = round((microtime(true) - $start) * 1000, 2);

            if ($value === 'ok') {
                return [
                    'status' => 'ok',
                    'response_time_ms' => $duration,
                    'message' => 'Cache is working properly'
                ];
            } else {
                return [
                    'status' => 'error',
                    'message' => 'Cache read/write test failed'
                ];
            }
        } catch (\Exception $e) {
            Log::error('Health check cache failure', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'message' => config('app.debug') ? 'Cache connection failed: ' . $e->getMessage() : 'Cache connection failed'
            ];
        }
    }

    /**
     * Check storage connectivity
     */
    private function checkStorage(): array
    {
        try {
            $disk = config('filesystems.default');
            $testFile = 'health_check_' . time() . '.txt';
            $content = 'health_check_' . now()->toISOString();

            Storage::disk($disk)->put($testFile, $content);
            $readContent = Storage::disk($disk)->get($testFile);
            Storage::disk($disk)->delete($testFile);

            if ($readContent === $content) {
                return [
                    'status' => 'ok',
                    'disk' => $disk,
                    'message' => 'Storage is working properly'
                ];
            } else {
                return [
                    'status' => 'error',
                    'disk' => $disk,
                    'message' => 'Storage read/write test failed'
                ];
            }
        } catch (\Exception $e) {
            Log::error('Health check storage failure', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'disk' => config('filesystems.default'),
                'message' => config('app.debug') ? 'Storage connection failed: ' . $e->getMessage() : 'Storage connection failed'
            ];
        }
    }

    /**
     * Check queue connectivity
     */
    private function checkQueue(): array
    {
        try {
            $size = Queue::size();
            return [
                'status' => 'ok',
                'queue_size' => $size,
                'message' => 'Queue connection successful'
            ];
        } catch (\Exception $e) {
            Log::error('Health check queue failure', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'message' => config('app.debug') ? 'Queue connection failed: ' . $e->getMessage() : 'Queue connection failed'
            ];
        }
    }

    /**
     * Get system metrics
     */
    private function getMetrics(): array
    {
        return [
            'memory_usage_mb' => round(memory_get_peak_usage(true) / 1024 / 1024, 2),
            'uptime_seconds' => time() - ($_SERVER['REQUEST_TIME'] ?? time()),
            'active_connections' => $this->getActiveConnections(),
            'cache_hit_rate' => $this->getCacheHitRate(),
            'cache_hits' => $this->getCacheHits(),
            'cache_misses' => $this->getCacheMisses(),
        ];
    }

    /**
     * Get active database connections (approximate)
     */
    private function getActiveConnections(): int
    {
        try {
            $result = DB::select("SHOW PROCESSLIST");
            return count($result);
        } catch (\Exception $e) {
            return 0;
        }
    }

    /**
     * Get actual cache hit rate from metrics service
     */
    private function getCacheHitRate(): float
    {
        return app(\App\Services\CacheMetricsService::class)->getHitRate();
    }

    /**
     * Get total cache hits from metrics service
     */
    private function getCacheHits(): int
    {
        return app(\App\Services\CacheMetricsService::class)->getHits();
    }

    /**
     * Get total cache misses from metrics service
     */
    private function getCacheMisses(): int
    {
        return app(\App\Services\CacheMetricsService::class)->getMisses();
    }
}
