<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const NEW_PERMISSIONS = [
        'use pos',
        'use barista queue',
        'use kitchen kds',
        'manage inventory',
        'manage announcements',
        'manage inbox',
    ];

    private const ROLE_GRANTS = [
        'super-admin' => self::NEW_PERMISSIONS,
        'admin' => self::NEW_PERMISSIONS,
        'barista' => ['use pos', 'use barista queue'],
        'kitchen-staff' => ['use kitchen kds'],
        'workforce-manager' => ['manage inventory'],
    ];

    /**
     * Revoke legacy admin-order permissions from floor/customer roles now that
     * Barista Queue (`use barista queue`) and Kitchen KDS (`use kitchen kds`)
     * have dedicated permissions.
     */
    private const LEGACY_REVOKES = [
        'barista' => ['view orders', 'manage orders'],
        'kitchen-staff' => ['view orders', 'manage orders'],
        'customer' => ['view orders', 'manage orders'],
    ];

    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $guards = Role::query()->distinct()->pluck('guard_name')->filter()->values();
        if ($guards->isEmpty()) {
            return;
        }

        foreach ($guards as $guard) {
            foreach (self::NEW_PERMISSIONS as $permName) {
                Permission::firstOrCreate([
                    'name' => $permName,
                    'guard_name' => $guard,
                ]);
            }

            foreach (self::ROLE_GRANTS as $roleName => $perms) {
                $role = Role::query()
                    ->where('name', $roleName)
                    ->where('guard_name', $guard)
                    ->first();

                if ($role) {
                    $role->givePermissionTo($perms);
                }
            }

            foreach (self::LEGACY_REVOKES as $roleName => $perms) {
                $role = Role::query()
                    ->where('name', $roleName)
                    ->where('guard_name', $guard)
                    ->first();

                if (!$role) {
                    continue;
                }

                foreach ($perms as $permName) {
                    $perm = Permission::query()
                        ->where('name', $permName)
                        ->where('guard_name', $guard)
                        ->first();
                    if ($perm && $role->hasPermissionTo($perm)) {
                        $role->revokePermissionTo($perm);
                    }
                }
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        // Keep `use pos` (owned by 2026_12_30_071000_add_use_pos_permission.php).
        $addedHere = [
            'use barista queue',
            'use kitchen kds',
            'manage inventory',
            'manage announcements',
            'manage inbox',
        ];

        Permission::query()->whereIn('name', $addedHere)->delete();

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
