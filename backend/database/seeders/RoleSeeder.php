<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;

class RoleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Reset cached roles and permissions
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        // Create roles
        $roles = [
            'super-admin' => 'Super Administrator',
            'admin' => 'Administrator',
            'workforce-manager' => 'Workforce Manager',
            'barista' => 'Barista',
            'kitchen-staff' => 'Kitchen Staff',
            'customer' => 'Customer',
        ];

        foreach ($roles as $slug => $name) {
            Role::firstOrCreate(['name' => $slug]);
            $this->command->info("Role '{$slug}' created or already exists.");
        }

        // Create 1-to-1 sidebar tab permissions
        $permissions = [
            // Staff Operations
            'use pos',
            'use barista queue',
            'use kitchen kds',
            // Workforce Manager
            'view employees',
            'manage employees',
            'manage inventory',
            // Admin Console
            'view analytics',
            'view orders',
            'manage orders',
            'view customers',
            'manage customers',
            'manage inbox',
            'view products',
            'manage products',
            'manage announcements',
            'manage settings',
        ];

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission]);
            $this->command->info("Permission '{$permission}' created or already exists.");
        }

        // Assign permissions to roles
        $superAdmin = Role::findByName('super-admin');
        $superAdmin->givePermissionTo(Permission::all());

        $admin = Role::findByName('admin');
        $admin->givePermissionTo($permissions);

        $workforceManager = Role::findByName('workforce-manager');
        $workforceManager->givePermissionTo([
            'view employees', 'manage employees',
            'manage inventory',
            'view analytics',
        ]);

        $barista = Role::findByName('barista');
        $barista->givePermissionTo([
            'use pos',
            'use barista queue',
            'view products',
        ]);

        $kitchenStaff = Role::findByName('kitchen-staff');
        $kitchenStaff->givePermissionTo([
            'use kitchen kds',
            'view products',
        ]);

        $customer = Role::findByName('customer');
        $customer->givePermissionTo([
            'view products',
        ]);

        $this->command->info('Roles and permissions created successfully!');
    }
}
