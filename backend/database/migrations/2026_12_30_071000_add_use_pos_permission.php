<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const PERMISSION_NAME = 'use pos';
    private const DEFAULT_ROLES = ['super-admin', 'admin', 'barista'];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $guards = Role::query()->distinct()->pluck('guard_name')->filter()->values();
        if ($guards->isEmpty()) {
            return;
        }

        foreach ($guards as $guard) {
            $permission = Permission::firstOrCreate([
                'name' => self::PERMISSION_NAME,
                'guard_name' => $guard,
            ]);

            foreach (self::DEFAULT_ROLES as $roleName) {
                $role = Role::query()
                    ->where('name', $roleName)
                    ->where('guard_name', $guard)
                    ->first();

                if ($role && !$role->hasPermissionTo($permission)) {
                    $role->givePermissionTo($permission);
                }
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Permission::query()->where('name', self::PERMISSION_NAME)->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
