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
 * - Supports pipe-separated OR permissions (e.g. `view employees|manage employees`).
 * - Resolves the guard from the user's assigned Spatie role (falling back to 'web')
 *   so it matches both `web` production roles and `sanctum` auth tokens.
 * - If at least one requested permission record exists in Spatie's table for that guard,
 *   the user MUST hold at least one of them (otherwise logs `permission_denied` and returns 403).
 * - If none of the requested permissions are seeded (e.g. legacy test harnesses), access
 *   falls back to the optional comma-separated `$fallbackRoles` argument (pipe-separated roles).
 */
class EnsureRolePermission
{
    public function handle(
        Request $request,
        Closure $next,
        string $permission,
        ?string $fallbackRoles = null,
    ): Response {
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

        $candidates = array_values(array_filter(array_map('trim', explode('|', $permission))));
        $guard = self::resolveGuard($user);
        $seeded = array_values(array_filter(
            $candidates,
            fn (string $name) => self::permissionExistsForGuard($name, $guard),
        ));

        if (empty($seeded)) {
            if ($fallbackRoles !== null && $fallbackRoles !== '') {
                $roles = array_values(array_filter(array_map('trim', explode('|', $fallbackRoles))));
                if (!empty($roles) && !$user->hasAnyRole($roles)) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Forbidden: insufficient role.',
                    ], 403);
                }
            }

            return $next($request);
        }

        foreach ($seeded as $name) {
            if ($user->hasPermissionTo($name, $guard)) {
                return $next($request);
            }
        }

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

    /**
     * Controller-side helper matching middleware semantics:
     * - `super-admin` always passes
     * - If any requested permission is seeded for the user's guard, user must hold at least one
     * - Otherwise falls back to `$fallbackRoles`
     *
     * @param  string|list<string>  $permissions
     * @param  list<string>  $fallbackRoles
     */
    public static function allows(?User $user, string|array $permissions, array $fallbackRoles = []): bool
    {
        if (!$user) {
            return false;
        }

        if ($user->hasRole('super-admin')) {
            return true;
        }

        $candidates = is_array($permissions)
            ? array_values(array_filter(array_map('trim', $permissions)))
            : array_values(array_filter(array_map('trim', explode('|', $permissions))));

        $guard = self::resolveGuard($user);
        $seeded = array_values(array_filter(
            $candidates,
            fn (string $name) => self::permissionExistsForGuard($name, $guard),
        ));

        if (empty($seeded)) {
            return !empty($fallbackRoles) && $user->hasAnyRole($fallbackRoles);
        }

        foreach ($seeded as $name) {
            if ($user->hasPermissionTo($name, $guard)) {
                return true;
            }
        }

        return false;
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
