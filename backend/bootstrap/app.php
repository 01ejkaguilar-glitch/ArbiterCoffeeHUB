<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

$app = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__ . '/../routes/web.php',
        api: __DIR__ . '/../routes/api.php',
        commands: __DIR__ . '/../routes/console.php',
        health: '/up',
    )
    ->withBroadcasting(
        channels: __DIR__ . '/../routes/channels.php',
        attributes: ['middleware' => ['auth:sanctum']],
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Register Spatie Permission & custom middleware aliases
        $middleware->alias([
            'role' => \Spatie\Permission\Middleware\RoleMiddleware::class,
            'permission' => \Spatie\Permission\Middleware\PermissionMiddleware::class,
            'perm.enforce' => \App\Http\Middleware\EnsureRolePermission::class,
            'station.duty' => \App\Http\Middleware\EnsureStationOnDuty::class,
            'role_or_permission' => \Spatie\Permission\Middleware\RoleOrPermissionMiddleware::class,
            'cache.response' => \App\Http\Middleware\CacheResponse::class,
            'throttle.user' => \App\Http\Middleware\ThrottleByUser::class,
            'auth.token-refresh' => \App\Http\Middleware\TokenRefreshMiddleware::class,
            'admin' => \App\Http\Middleware\Admin::class,
            'login.lockout' => \App\Http\Middleware\HandleLoginLockouts::class,
        ]);

        // Register Prerender middleware for web routes
        $middleware->web(append: [
            \App\Http\Middleware\PrerenderMiddleware::class,
            \App\Http\Middleware\HttpsRedirectMiddleware::class,
        ]);

        // Register API performance monitoring and compression middleware
        $middleware->api(append: [
            \App\Http\Middleware\ApiPerformanceMonitor::class,
            \App\Http\Middleware\CompressResponse::class,
            \App\Http\Middleware\SecurityHeaders::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $getStatusCode = function (Throwable $e): int {
            if (method_exists($e, 'getStatusCode')) {
                return $e->getStatusCode();
            }

            if ($e instanceof \Illuminate\Auth\AuthenticationException) {
                return 401;
            }

            if ($e instanceof \Illuminate\Auth\Access\AuthorizationException) {
                return 403;
            }

            if ($e instanceof \Illuminate\Validation\ValidationException) {
                return 422;
            }

            if ($e instanceof \Illuminate\Database\Eloquent\ModelNotFoundException) {
                return 404;
            }

            return 500;
        };

        $exceptions->report(function (Throwable $e) use ($getStatusCode) {
            if (
                $e instanceof \Illuminate\Validation\ValidationException
                || $e instanceof \Illuminate\Auth\AuthenticationException
                || $e instanceof \Illuminate\Auth\Access\AuthorizationException
                || $e instanceof \Illuminate\Database\Eloquent\ModelNotFoundException
                || $getStatusCode($e) < 500
            ) {
                return;
            }

            try {
                (new \App\Services\ErrorTrackingService())->logException(
                    $e,
                    app()->bound('request') ? request() : null
                );
            } catch (\Throwable) {
                // Never allow error tracking failures to break exception handling
            }
        });

        // Customize exception rendering for API requests
        $exceptions->render(function (Throwable $e, $request) use ($getStatusCode) {
            if ($request->is('api/*')) {
                $statusCode = $getStatusCode($e);
                if ($statusCode >= 500) {
                    try {
                        (new \App\Services\ErrorTrackingService())->logApiError(
                            $e->getMessage(),
                            $statusCode,
                            ['exception' => get_class($e)],
                            $request
                        );
                    } catch (\Throwable) {
                        // Never allow error tracking failures to break JSON responses
                    }
                }

                // Handle ValidationException with standard API validation error format
                if ($e instanceof \Illuminate\Validation\ValidationException) {
                    $errors = $e->errors();

                    return response()->json([
                        'success' => false,
                        'message' => 'Validation failed',
                        'errors' => $errors,
                    ], 422);
                }

                // For all other exceptions, return standard API error format
                $message = config('app.debug')
                    ? $e->getMessage()
                    : 'An error occurred';

                return response()->json([
                    'success' => false,
                    'message' => $message,
                ], $statusCode);
            }
        });
    })->withSchedule(function ($schedule): void {
        // Generate monitoring reports daily at 2 AM
        $schedule->command('monitoring:report')
            ->dailyAt('02:00')
            ->withoutOverlapping()
            ->runInBackground();

        // Dispatch frequent operational reminders (pre-shift clock-in, missed clock-out, pending tasks)
        $schedule->command('reminders:dispatch --scope=frequent')
            ->everyFiveMinutes()
            ->timezone('Asia/Manila')
            ->withoutOverlapping();

        // Dispatch daily customer & staff digest reminders (birth-month VIP, VIP expiry, stamp reward, featured origins, low stock)
        $schedule->command('reminders:dispatch --scope=daily')
            ->dailyAt('08:30')
            ->timezone('Asia/Manila')
            ->withoutOverlapping();

        // Weekly cleanup of read notifications older than 90 days and reminder dispatch logs older than 180 days
        $schedule->command('notifications:prune --days=90 --dispatch-days=180')
            ->weeklyOn(0, '03:30')
            ->timezone('Asia/Manila')
            ->withoutOverlapping();

        // Clean up old logs weekly on Sunday at 3 AM
        // $schedule->command('logs:clean --days=30')
        //     ->weeklyOn(0, '03:00')
        //     ->withoutOverlapping()
        //     ->runInBackground();

        // Health check monitoring every 5 minutes
        // $schedule->command('health:check')
        //     ->everyFiveMinutes()
        //     ->withoutOverlapping()
        //     ->runInBackground();
    })->create();

    Illuminate\Support\Facades\Facade::setFacadeApplication($app);

    return $app;