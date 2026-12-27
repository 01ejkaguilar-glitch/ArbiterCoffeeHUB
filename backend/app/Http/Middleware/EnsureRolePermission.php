<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\AuditLogService;
use Closure;
use Illuminate\Http\Request;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;
use Symfony\Component\HttpFoundation\Response;

/**
 * Enforces Spatie permissions toggled from the System Admin RBAC matrix.
 *
 * - `super-admin` always passes (anti-lockout invariant).
 * - Resolves the guard from the user's assigned Spatie role (falling back to 'web')
 *   so it matches both `web` production roles and `sanctum` auth tokens.
 * - If the requested permission record exists in Spatie's table for that guard,
 *   the user MUST hold it (otherwise logs `permission_denied` and returns 403).
 * - If the permission record is not seeded (e.g. legacy test harnesses), access
 *   falls back to the enclosing `role:...` middleware.
 */
class EnsureRolePermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        /** @var User|null $user */
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        }

        if ($user->hasRole('super-admin')) {
            return $next($request);
        }

        $guard = self::resolveGuard($user);
        if (!self::permissionExistsForGuard($permission, $guard)) {
            return $next($request);
        }

        if (!$user->hasPermissionTo($permission, $guard)) {
            app(AuditLogService::class)->logAuthzEvent(
                'permission_denied',
                $request,
                $user,
                $request->path(),
                $permission,
                false
            );

            return response()->json([
                'success' => false,
                'message' => "Forbidden: missing required permission \"{$permission}\".",
            ], 403);
        }

        return $next($request);
    }

    public static function resolveGuard(User $user): string
    {
        return (string) ($user->roles->first()?->guard_name ?? $user->roles()->value('guard_name') ?? 'web');
    }

    public static function permissionExistsForUser(string $permission, User $user): bool
    {
        return self::permissionExistsForGuard($permission, self::resolveGuard($user));
    }

    public static function permissionExistsForGuard(string $permission, string $guard): bool
    {
        $permissions = app(PermissionRegistrar::class)->getPermissions([
            'name' => $permission,
            'guard_name' => $guard,
        ]);

        if ($permissions->isNotEmpty()) {
            return true;
        }

        return Permission::query()
            ->where('name', $permission)
            ->where('guard_name', $guard)
            ->exists();
    }
}
