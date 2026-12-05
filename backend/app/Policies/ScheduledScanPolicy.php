<?php

namespace App\Policies;

use App\Models\ScheduledScan;
use App\Models\User;

class ScheduledScanPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, ScheduledScan $scheduledScan): bool
    {
        return $user->canAccessWebsite($scheduledScan->website);
    }

    public function create(User $user): bool
    {
        return $user->isCustomer() || $user->isSuperAdmin();
    }

    public function update(User $user, ScheduledScan $scheduledScan): bool
    {
        return $user->isSuperAdmin() || $scheduledScan->user_id === $user->id;
    }

    public function delete(User $user, ScheduledScan $scheduledScan): bool
    {
        return $this->update($user, $scheduledScan);
    }
}
