<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        $admin = Role::where('name', 'admin')->where('guard_name', 'web')->first();
        if (!$admin) {
            return;
        }

        foreach (['view employees', 'manage employees'] as $permName) {
            $perm = Permission::where('name', $permName)->where('guard_name', 'web')->first();
            if ($perm && !$admin->hasPermissionTo($perm)) {
                $admin->givePermissionTo($perm);
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        // Keep permissions intact on rollback to avoid unexpected lockouts.
    }
};
