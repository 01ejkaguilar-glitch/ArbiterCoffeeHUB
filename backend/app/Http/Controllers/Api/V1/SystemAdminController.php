<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Http\Middleware\CacheResponse;
use App\Models\ArbiterPass;
use App\Models\AuditLog;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\CacheMetricsService;
use App\Services\PlatformStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\PersonalAccessToken;
use Spatie\Permission\PermissionRegistrar;

class SystemAdminController extends BaseController
{
    /**
     * Public storefront status (maintenance banner + feature switches).
     */
    public function publicStatus(PlatformStatusService $platformStatus): JsonResponse
    {
        return $this->sendResponse($platformStatus->publicStatus(), 'Platform status retrieved');
    }

    /**
     * System health, runtime metrics, and security/governance snapshot (super-admin only).
     */
    public function overview(PlatformStatusService $platformStatus): JsonResponse
    {
        $services = [
            'database' => $this->checkDatabase(),
            'cache' => $this->checkCache(),
            'storage' => $this->checkStorage(),
            'queue' => $this->checkQueue(),
        ];

        $hasErrors = collect($services)->contains(fn (array $s) => ($s['status'] ?? 'error') !== 'ok');

        $cacheMetrics = app(CacheMetricsService::class);
        $runtime = [
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'environment' => (string) config('app.env'),
            'memory_usage_mb' => round(memory_get_usage(true) / 1024 / 1024, 2),
            'memory_peak_mb' => round(memory_get_peak_usage(true) / 1024 / 1024, 2),
            'database_connections' => $this->getActiveConnections(),
            'cache_hit_rate' => $cacheMetrics->getHitRate(),
            'cache_hits' => $cacheMetrics->getHits(),
            'cache_misses' => $cacheMetrics->getMisses(),
            'pending_jobs' => $this->safeTableCount('jobs'),
            'failed_jobs' => $this->safeTableCount('failed_jobs'),
        ];

        $flags = $platformStatus->allFlags();
        $pausedSwitchesCount = collect($flags)
            ->filter(fn (array $f) => $f['name'] !== 'maintenance_banner' && !$f['enabled'])
            ->count();
        $banner = collect($flags)->firstWhere('name', 'maintenance_banner');

        $since24h = now()->subHours(24);
        $broadcastDriver = (string) config('broadcasting.default', 'null');
        $realtimeConfigured = match ($broadcastDriver) {
            'pusher' => trim((string) config('broadcasting.connections.pusher.key')) !== ''
                && trim((string) config('broadcasting.connections.pusher.secret')) !== ''
                && trim((string) config('broadcasting.connections.pusher.app_id')) !== '',
            'reverb' => trim((string) config('broadcasting.connections.reverb.key')) !== '',
            default => !in_array($broadcastDriver, ['', 'null', 'log'], true),
        };

        $activeVipsCount = 0;
        $pendingVipsCount = 0;
        try {
            $activeVipsCount = ArbiterPass::where('status', ArbiterPass::STATUS_ACTIVE)
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->count();
            $pendingVipsCount = ArbiterPass::where('status', ArbiterPass::STATUS_PENDING)->count();
        } catch (\Throwable) {
            // Table may not exist during fresh bootstrap
        }

        $geofenceBlocked24h = AuditLog::where('created_at', '>=', $since24h)
            ->where('action', 'clock_in_geofence_blocked')
            ->count();

        $governance = [
            'total_users' => User::withTrashed()->count(),
            'active_users' => User::whereNull('deleted_at')->count(),
            'super_admins_count' => $this->safeSuperAdminCount(),
            'locked_accounts_count' => $this->safeLockedAccountsCount(),
            'active_sessions_count' => PersonalAccessToken::query()
                ->where('tokenable_type', User::class)
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->count(),
            'audit_events_24h' => AuditLog::where('created_at', '>=', $since24h)->count(),
            'audit_warnings_24h' => AuditLog::where('created_at', '>=', $since24h)
                ->whereIn('severity', ['warning', 'error', 'critical'])
                ->count(),
            'paused_switches_count' => $pausedSwitchesCount,
            'maintenance_banner_enabled' => (bool) ($banner['enabled'] ?? false),
            'active_vips_count' => $activeVipsCount,
            'pending_vips_count' => $pendingVipsCount,
            'geofence_blocked_24h' => $geofenceBlocked24h,
            'realtime_driver' => $broadcastDriver,
            'realtime_configured' => $realtimeConfigured,
        ];

        return $this->sendResponse([
            'status' => $hasErrors ? 'degraded' : 'healthy',
            'timestamp' => now()->toISOString(),
            'services' => $services,
            'runtime' => $runtime,
            'governance' => $governance,
        ], 'System overview retrieved');
    }

    /**
     * Paginated, filterable audit logs (super-admin only).
     */
    public function auditLogs(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'event_type' => 'nullable|in:authentication,authorization,data_change,security,system',
            'severity' => 'nullable|in:info,warning,error,critical',
            'action' => 'nullable|string|max:80',
            'actor_id' => 'nullable|integer|min:1',
            'search' => 'nullable|string|max:120',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = AuditLog::with('actor:id,name,email');

        if (!empty($validated['event_type'])) {
            $query->where('event_type', $validated['event_type']);
        }
        if (!empty($validated['severity'])) {
            $query->where('severity', $validated['severity']);
        }
        if (!empty($validated['action'])) {
            $query->where('action', $validated['action']);
        }
        if (!empty($validated['actor_id'])) {
            $query->where('actor_id', $validated['actor_id']);
        }
        if (!empty($validated['date_from'])) {
            $query->whereDate('created_at', '>=', $validated['date_from']);
        }
        if (!empty($validated['date_to'])) {
            $query->whereDate('created_at', '<=', $validated['date_to']);
        }
        if (!empty($validated['search'])) {
            $search = trim($validated['search']);
            $query->where(function ($q) use ($search) {
                $q->where('description', 'like', "%{$search}%")
                    ->orWhere('action', 'like', "%{$search}%")
                    ->orWhere('actor_email', 'like', "%{$search}%")
                    ->orWhere('subject_type', 'like', "%{$search}%")
                    ->orWhere('ip_address', 'like', "%{$search}%");
            });
        }

        $perPage = (int) ($validated['per_page'] ?? 25);
        $logs = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        return $this->sendResponse($logs, 'Audit logs retrieved');
    }

    /**
     * List active Sanctum sessions (super-admin only). Never exposes token hashes.
     */
    public function sessions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => 'nullable|string|max:120',
            'role' => 'nullable|in:customer,barista,kitchen-staff,workforce-manager,admin,super-admin',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $currentTokenId = $request->user()?->currentAccessToken()?->id;

        $query = PersonalAccessToken::query()
            ->where('tokenable_type', User::class)
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()));

        if (!empty($validated['search']) || !empty($validated['role'])) {
            $search = trim((string) ($validated['search'] ?? ''));
            $role = $validated['role'] ?? null;

            $userQuery = User::withTrashed();
            if ($role) {
                $userQuery->whereHas('roles', fn ($q) => $q->where('name', $role));
            }
            if ($search !== '') {
                $userQuery->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            }
            $matchingUserIds = $userQuery->pluck('id');

            $query->where(function ($q) use ($matchingUserIds, $search, $role) {
                $q->whereIn('tokenable_id', $matchingUserIds);
                if ($search !== '' && !$role) {
                    $q->orWhere('name', 'like', "%{$search}%");
                }
            });
        }

        $perPage = (int) ($validated['per_page'] ?? 25);
        $paginator = $query->orderByDesc('last_used_at')->orderByDesc('id')->paginate($perPage);

        $userIds = collect($paginator->items())->pluck('tokenable_id')->unique()->values();
        $users = User::withTrashed()->with('roles:id,name')->whereIn('id', $userIds)->get()->keyBy('id');

        $paginator->getCollection()->transform(function (PersonalAccessToken $token) use ($users, $currentTokenId): array {
            /** @var User|null $owner */
            $owner = $users->get($token->tokenable_id);
            return [
                'id' => $token->id,
                'name' => $token->name,
                'user_id' => $token->tokenable_id,
                'user_name' => $owner?->name ?? 'Deleted User',
                'user_email' => $owner?->email ?? '',
                'user_roles' => $owner ? $owner->roles->pluck('name')->values()->all() : [],
                'abilities' => is_array($token->abilities) ? $token->abilities : [],
                'last_used_at' => $token->last_used_at?->toISOString(),
                'expires_at' => $token->expires_at?->toISOString(),
                'created_at' => $token->created_at?->toISOString(),
                'is_current' => $currentTokenId !== null && (int) $token->id === (int) $currentTokenId,
            ];
        });

        return $this->sendResponse($paginator, 'Active sessions retrieved');
    }

    /**
     * Revoke a single Sanctum session (cannot revoke caller's current session).
     */
    public function revokeSession(Request $request, int $id): JsonResponse
    {
        $currentTokenId = $request->user()?->currentAccessToken()?->id;
        if ($currentTokenId !== null && (int) $id === (int) $currentTokenId) {
            return $this->sendError('Cannot revoke your own active session from here. Use Sign Out instead.', 422);
        }

        $token = PersonalAccessToken::find($id);
        if (!$token) {
            return $this->sendNotFound('Session not found');
        }

        $owner = $token->tokenable_type === User::class ? User::withTrashed()->find($token->tokenable_id) : null;
        $tokenName = $token->name;
        $ownerEmail = $owner?->email ?? 'unknown';
        $ownerId = $token->tokenable_id;

        $token->delete();

        app(AuditLogService::class)->record(
            'security',
            'session_revoked',
            "Revoked session \"{$tokenName}\" for {$ownerEmail}",
            $request,
            $request->user(),
            User::class,
            $ownerId,
            [
                'token_id' => $id,
                'token_name' => $tokenName,
                'target_email' => $ownerEmail,
            ],
            'warning'
        );

        return $this->sendResponse(['revoked_id' => $id], 'Session revoked successfully');
    }

    /**
     * Revoke all active sessions for a specific user (preserving caller's current token if self).
     */
    public function revokeUserSessions(Request $request, int $userId): JsonResponse
    {
        $target = User::withTrashed()->find($userId);
        if (!$target) {
            return $this->sendNotFound('User not found');
        }

        $currentTokenId = $request->user()?->currentAccessToken()?->id;
        $query = PersonalAccessToken::query()
            ->where('tokenable_type', User::class)
            ->where('tokenable_id', $target->id);

        if ((int) $target->id === (int) $request->user()?->id && $currentTokenId !== null) {
            $query->where('id', '!=', $currentTokenId);
        }

        $revokedCount = $query->delete();

        app(AuditLogService::class)->record(
            'security',
            'user_sessions_revoked',
            "Revoked {$revokedCount} active session(s) for {$target->email}",
            $request,
            $request->user(),
            User::class,
            $target->id,
            [
                'target_email' => $target->email,
                'revoked_count' => $revokedCount,
            ],
            'warning'
        );

        return $this->sendResponse([
            'user_id' => $target->id,
            'revoked_count' => $revokedCount,
        ], "Revoked {$revokedCount} session(s) for {$target->name}");
    }

    /**
     * Revoke active sessions for all staff/admin accounts (excluding super-admin accounts and caller's session).
     */
    public function revokeAllStaffSessions(Request $request): JsonResponse
    {
        $staffUserIds = User::withTrashed()
            ->whereHas('roles', fn ($q) => $q->whereIn('name', ['barista', 'kitchen-staff', 'workforce-manager', 'admin']))
            ->whereDoesntHave('roles', fn ($q) => $q->where('name', 'super-admin'))
            ->pluck('id');

        $currentTokenId = $request->user()?->currentAccessToken()?->id;
        $query = PersonalAccessToken::query()
            ->where('tokenable_type', User::class)
            ->whereIn('tokenable_id', $staffUserIds);

        if ($currentTokenId !== null) {
            $query->where('id', '!=', $currentTokenId);
        }

        $affectedUsersCount = (clone $query)->distinct('tokenable_id')->count('tokenable_id');
        $revokedCount = $query->delete();

        app(AuditLogService::class)->record(
            'security',
            'staff_sessions_revoked',
            "Emergency revoke: terminated {$revokedCount} staff session(s) across {$affectedUsersCount} account(s)",
            $request,
            $request->user(),
            'system',
            'staff_sessions',
            [
                'revoked_count' => $revokedCount,
                'affected_users_count' => $affectedUsersCount,
            ],
            'warning'
        );

        return $this->sendResponse([
            'revoked_count' => $revokedCount,
            'affected_users_count' => $affectedUsersCount,
        ], "Revoked {$revokedCount} staff session(s)");
    }

    /**
     * List all managed feature flags & kill switches.
     */
    public function featureFlags(PlatformStatusService $platformStatus): JsonResponse
    {
        return $this->sendResponse($platformStatus->allFlags(), 'Feature flags retrieved');
    }

    /**
     * Update a managed feature flag / kill switch (super-admin only).
     */
    public function updateFeatureFlag(Request $request, string $name, PlatformStatusService $platformStatus): JsonResponse
    {
        if (!$platformStatus->isValidFlag($name)) {
            return $this->sendNotFound('Unknown feature flag');
        }

        $validated = $request->validate([
            'enabled' => 'required|boolean',
            'conditions' => 'sometimes|nullable|array',
            'conditions.message' => 'sometimes|string|max:280',
            'conditions.tone' => 'sometimes|in:amber,red,green',
        ]);

        $before = collect($platformStatus->allFlags())->firstWhere('name', $name);
        $updated = $platformStatus->updateFlag(
            $name,
            (bool) $validated['enabled'],
            $validated['conditions'] ?? null
        );

        $stateWord = $updated['enabled'] ? 'enabled' : 'disabled';
        app(AuditLogService::class)->record(
            'system',
            'feature_flag_updated',
            "Set {$updated['label']} ({$name}) to {$stateWord}",
            $request,
            $request->user(),
            'feature_flag',
            $name,
            [
                'before' => [
                    'enabled' => $before['enabled'] ?? null,
                    'conditions' => $before['conditions'] ?? null,
                ],
                'after' => [
                    'enabled' => $updated['enabled'],
                    'conditions' => $updated['conditions'],
                ],
            ],
            'warning'
        );

        return $this->sendResponse($updated, "{$updated['label']} {$stateWord}");
    }

    /**
     * Safely clear application response, status, permission, and compiled view caches.
     */
    public function clearCache(Request $request): JsonResponse
    {
        $cleared = [];

        CacheResponse::invalidate();
        $cleared[] = 'api_response_cache';

        Cache::forget(PlatformStatusService::CACHE_KEY);
        $cleared[] = 'platform_status_cache';

        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $cleared[] = 'permission_cache';

        try {
            Artisan::call('view:clear');
            $cleared[] = 'view_cache';
        } catch (\Throwable $e) {
            Log::warning('view:clear failed during System Admin cache clear', ['error' => $e->getMessage()]);
        }

        app(AuditLogService::class)->record(
            'system',
            'cache_cleared',
            'Cleared platform API response, status, permission, and view caches',
            $request,
            $request->user(),
            'system',
            'cache',
            ['cleared' => $cleared],
            'info'
        );

        return $this->sendResponse([
            'cleared' => $cleared,
            'timestamp' => now()->toISOString(),
        ], 'Platform caches cleared successfully');
    }

    private function checkDatabase(): array
    {
        try {
            $start = microtime(true);
            DB::select('SELECT 1');
            $duration = round((microtime(true) - $start) * 1000, 2);

            return [
                'status' => 'ok',
                'response_time_ms' => $duration,
                'message' => 'Database connection healthy',
            ];
        } catch (\Throwable $e) {
            Log::error('System overview database check failed', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'response_time_ms' => null,
                'message' => config('app.debug') ? $e->getMessage() : 'Database connection failed',
            ];
        }
    }

    private function checkCache(): array
    {
        try {
            $start = microtime(true);
            Cache::store()->put('sysadmin_health_probe', 'ok', 10);
            $value = Cache::store()->get('sysadmin_health_probe');
            $duration = round((microtime(true) - $start) * 1000, 2);

            return [
                'status' => $value === 'ok' ? 'ok' : 'error',
                'response_time_ms' => $duration,
                'driver' => (string) config('cache.default'),
                'message' => $value === 'ok' ? 'Cache read/write healthy' : 'Cache probe mismatch',
            ];
        } catch (\Throwable $e) {
            Log::error('System overview cache check failed', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'response_time_ms' => null,
                'driver' => (string) config('cache.default'),
                'message' => config('app.debug') ? $e->getMessage() : 'Cache probe failed',
            ];
        }
    }

    private function checkStorage(): array
    {
        $disk = (string) config('filesystems.default');
        try {
            $start = microtime(true);
            $probe = 'sysadmin_health_' . uniqid() . '.txt';
            $payload = 'ok_' . now()->toISOString();
            Storage::disk($disk)->put($probe, $payload);
            $read = Storage::disk($disk)->get($probe);
            Storage::disk($disk)->delete($probe);
            $duration = round((microtime(true) - $start) * 1000, 2);

            return [
                'status' => $read === $payload ? 'ok' : 'error',
                'response_time_ms' => $duration,
                'disk' => $disk,
                'message' => $read === $payload ? 'Storage read/write healthy' : 'Storage probe mismatch',
            ];
        } catch (\Throwable $e) {
            Log::error('System overview storage check failed', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'response_time_ms' => null,
                'disk' => $disk,
                'message' => config('app.debug') ? $e->getMessage() : 'Storage probe failed',
            ];
        }
    }

    private function checkQueue(): array
    {
        try {
            $start = microtime(true);
            $size = Queue::size();
            $duration = round((microtime(true) - $start) * 1000, 2);

            return [
                'status' => 'ok',
                'response_time_ms' => $duration,
                'driver' => (string) config('queue.default'),
                'queue_size' => $size,
                'message' => 'Queue reachable',
            ];
        } catch (\Throwable $e) {
            Log::error('System overview queue check failed', ['error' => $e->getMessage()]);
            return [
                'status' => 'error',
                'response_time_ms' => null,
                'driver' => (string) config('queue.default'),
                'queue_size' => null,
                'message' => config('app.debug') ? $e->getMessage() : 'Queue check failed',
            ];
        }
    }

    private function getActiveConnections(): int
    {
        try {
            return count(DB::select('SHOW PROCESSLIST'));
        } catch (\Throwable $e) {
            return 0;
        }
    }

    private function safeTableCount(string $table): int
    {
        try {
            return (int) DB::table($table)->count();
        } catch (\Throwable $e) {
            return 0;
        }
    }

    private function safeSuperAdminCount(): int
    {
        try {
            return User::role('super-admin')->whereNull('deleted_at')->count();
        } catch (\Throwable $e) {
            return 0;
        }
    }

    private function safeLockedAccountsCount(): int
    {
        try {
            return User::whereNotNull('locked_until')->where('locked_until', '>', now())->count();
        } catch (\Throwable $e) {
            return 0;
        }
    }
}
