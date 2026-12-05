<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Website;

class WebsitePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Website $website): bool
    {
        return $user->canAccessWebsite($website);
    }

    public function create(User $user): bool
    {
        return $user->isCustomer() || $user->isSuperAdmin();
    }

    public function update(User $user, Website $website): bool
    {
        return $user->isSuperAdmin() || $website->user_id === $user->id;
    }

    public function delete(User $user, Website $website): bool
    {
        return $this->update($user, $website);
    }

    public function verify(User $user, Website $website): bool
    {
        return $this->update($user, $website);
    }

    public function scan(User $user, Website $website): bool
    {
        return $user->isSuperAdmin() || $website->user_id === $user->id;
    }

    public function viewVulnerabilities(User $user, Website $website): bool
    {
        return $user->canAccessWebsite($website);
    }

    public function manageTeam(User $user, Website $website): bool
    {
        return $this->update($user, $website);
    }
}
