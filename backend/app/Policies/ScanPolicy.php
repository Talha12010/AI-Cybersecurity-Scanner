<?php

namespace App\Policies;

use App\Models\Scan;
use App\Models\User;

class ScanPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Scan $scan): bool
    {
        return $user->canAccessWebsite($scan->website);
    }

    public function create(User $user): bool
    {
        return $user->isCustomer() || $user->isSuperAdmin();
    }

    public function cancel(User $user, Scan $scan): bool
    {
        return $user->isSuperAdmin() || $scan->user_id === $user->id;
    }

    public function retry(User $user, Scan $scan): bool
    {
        return $user->isSuperAdmin() || $scan->user_id === $user->id;
    }
}
