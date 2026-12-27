<?php

namespace App\Policies;

use App\Http\Middleware\EnsureRolePermission;
use App\Models\Product;
use App\Models\User;

class ProductPolicy
{
    public function create(?User $user): bool
    {
        return $this->canManageProducts($user);
    }

    public function update(?User $user, Product $product): bool
    {
        return $this->canManageProducts($user);
    }

    public function delete(?User $user, Product $product): bool
    {
        return $this->canManageProducts($user);
    }

    public function view(?User $user, Product $product): bool
    {
        return true;
    }

    private function canManageProducts(?User $user): bool
    {
        if (!$user) {
            return false;
        }

        if ($user->hasRole('super-admin')) {
            return true;
        }

        if (!$user->hasRole('admin')) {
            return false;
        }

        $guard = EnsureRolePermission::resolveGuard($user);
        if (EnsureRolePermission::permissionExistsForGuard('manage products', $guard)) {
            return $user->hasPermissionTo('manage products', $guard);
        }

        return true;
    }
}
