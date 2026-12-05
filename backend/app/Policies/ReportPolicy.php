<?php

namespace App\Policies;

use App\Models\Report;
use App\Models\User;

class ReportPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Report $report): bool
    {
        return $user->canAccessWebsite($report->website);
    }

    public function create(User $user): bool
    {
        return $user->isCustomer() || $user->isSuperAdmin() || $user->isAnalyst();
    }

    public function download(User $user, Report $report): bool
    {
        return $this->view($user, $report);
    }
}
