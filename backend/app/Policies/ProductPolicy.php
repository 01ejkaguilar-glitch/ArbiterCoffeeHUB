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

        return EnsureRolePermission::allows($user, ['manage products'], ['admin', 'super-admin']);
    }
}
