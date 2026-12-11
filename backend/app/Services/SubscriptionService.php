<?php

namespace App\Services;

use App\Models\Scan;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\TeamMember;
use App\Models\UsageRecord;
use App\Models\User;

class SubscriptionService
{
    public const ALL_MODULES = ['ssl', 'headers', 'configuration', 'dependencies', 'vulnerabilities', 'dns'];

    public function plan(User $user): SubscriptionPlan
    {
        return $user->activePlan();
    }

    public function activeSubscription(User $user): ?Subscription
    {
        return $user->activeSubscription();
    }

    public function usage(User $user, string $feature, ?string $period = null): int
    {
        $period ??= now()->format('Y-m');

        return (int) UsageRecord::where('user_id', $user->id)
            ->where('feature', $feature)
            ->where('period', $period)
            ->value('count');
    }

    public function incrementUsage(User $user, string $feature, int $amount = 1): UsageRecord
    {
        $period = now()->format('Y-m');

        $record = UsageRecord::firstOrCreate(
            ['user_id' => $user->id, 'feature' => $feature, 'period' => $period],
            ['count' => 0]
        );
        $record->increment('count', $amount);

        return $record->refresh();
    }

    public function websiteCount(User $user): int
    {
        return $user->websites()->count();
    }

    public function scheduledScanCount(User $user): int
    {
        return $user->scheduledScans()->count();
    }

    public function teamMemberCount(User $user): int
    {
        return TeamMember::where('owner_id', $user->id)->where('status', 'active')->count();
    }

    /**
     * @return array{allowed:bool, message:string, limit:int, used:int}
     */
    public function canCreateWebsite(User $user): array
    {
        if ($user->isSuperAdmin()) {
            return ['allowed' => true, 'message' => '', 'limit' => PHP_INT_MAX, 'used' => $this->websiteCount($user)];
        }

        $limit = $this->plan($user)->limit('max_websites', 1);
        $used = $this->websiteCount($user);

        return [
            'allowed' => $used < $limit,
            'message' => $used < $limit
                ? ''
                : "Your {$this->plan($user)->name} plan allows {$limit} website(s). Upgrade your plan to add more.",
            'limit' => $limit,
            'used' => $used,
        ];
    }

    /**
     * @return array{allowed:bool, message:string, limit:int, used:int}
     */
    public function canRunScan(User $user): array
    {
        if ($user->isSuperAdmin()) {
            return ['allowed' => true, 'message' => '', 'limit' => PHP_INT_MAX, 'used' => 0];
        }

        $plan = $this->plan($user);
        $limit = $plan->limit('max_scans_per_month', 5);
        $used = $this->usage($user, 'scans');

        if ($used >= $limit) {
            return [
                'allowed' => false,
                'message' => "You have used all {$limit} scans included in your {$plan->name} plan this month.",
                'limit' => $limit,
                'used' => $used,
            ];
        }

        $dailyLimit = (int) SystemSetting::get('max_scans_per_user_per_day', 20);
        $dailyUsed = $user->scans()->where('created_at', '>=', now()->startOfDay())->count();
        if ($dailyUsed >= $dailyLimit) {
            return [
                'allowed' => false,
                'message' => "The daily scan limit of {$dailyLimit} has been reached. Please try again tomorrow.",
                'limit' => $dailyLimit,
                'used' => $dailyUsed,
            ];
        }

        return ['allowed' => true, 'message' => '', 'limit' => $limit, 'used' => $used];
    }

    /**
     * @return array{allowed:bool, message:string, limit:int, used:int}
     */
    public function canRunConcurrentScan(User $user): array
    {
        if ($user->isSuperAdmin()) {
            return ['allowed' => true, 'message' => '', 'limit' => PHP_INT_MAX, 'used' => 0];
        }

        $plan = $this->plan($user);
        $limit = max(1, $plan->limit('max_concurrent_scans', 1));
        $used = Scan::where('user_id', $user->id)
            ->whereIn('status', ['queued', 'paused', 'running'])
            ->count();

        return [
            'allowed' => $used < $limit,
            'message' => $used < $limit
                ? ''
                : "Your {$plan->name} plan allows {$limit} concurrent scan(s). Wait for an active scan to finish or upgrade your plan.",
            'limit' => $limit,
            'used' => $used,
        ];
    }

    /**
     * @return array{allowed:bool, message:string, limit:int, used:int}
     */
    public function canScheduleScan(User $user): array
    {
        if ($user->isSuperAdmin()) {
            return ['allowed' => true, 'message' => '', 'limit' => PHP_INT_MAX, 'used' => 0];
        }

        $plan = $this->plan($user);
        if (! $plan->allowsFeature('scheduled_scans')) {
            return ['allowed' => false, 'message' => 'Scheduled scans are not included in your current plan.', 'limit' => 0, 'used' => 0];
        }

        $limit = $plan->limit('max_scheduled_scans', 0);
        $used = $this->scheduledScanCount($user);

        return [
            'allowed' => $used < $limit,
            'message' => $used < $limit ? '' : "Your plan allows {$limit} scheduled scan(s).",
            'limit' => $limit,
            'used' => $used,
        ];
    }

    /**
     * @return array{allowed:bool, message:string, limit:int, used:int}
     */
    public function canInviteTeamMember(User $user): array
    {
        if ($user->isSuperAdmin()) {
            return ['allowed' => true, 'message' => '', 'limit' => PHP_INT_MAX, 'used' => 0];
        }

        $plan = $this->plan($user);
        $limit = $plan->limit('max_team_members', 0);
        if ($limit < 1) {
            return ['allowed' => false, 'message' => 'Team members are not included in your current plan.', 'limit' => 0, 'used' => 0];
        }

        $used = $this->teamMemberCount($user);

        return [
            'allowed' => $used < $limit,
            'message' => $used < $limit ? '' : "Your plan allows {$limit} team member(s).",
            'limit' => $limit,
            'used' => $used,
        ];
    }

    public function canUseModule(User $user, string $module): bool
    {
        if (! in_array($module, self::ALL_MODULES, true)) {
            return false;
        }

        $enabled = SystemSetting::get('scanner_modules', []);
        if (is_array($enabled) && array_key_exists($module, $enabled) && ! $enabled[$module]) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        $allowed = $this->plan($user)->limits['modules'] ?? [];

        return in_array($module, $allowed, true);
    }

    /**
     * @return array<int,string>
     */
    public function allowedModules(User $user): array
    {
        return array_values(array_filter(
            self::ALL_MODULES,
            fn (string $module) => $this->canUseModule($user, $module)
        ));
    }

    public function canGeneratePdf(User $user): bool
    {
        return $user->isSuperAdmin() || $this->plan($user)->allowsFeature('pdf_reports');
    }

    public function canUseAiRemediation(User $user): bool
    {
        return $user->isSuperAdmin() || $this->plan($user)->allowsFeature('ai_remediation');
    }

    public function canUseScheduledScans(User $user): bool
    {
        return $user->isSuperAdmin() || $this->plan($user)->allowsFeature('scheduled_scans');
    }

    public function canUseAdvancedAnalytics(User $user): bool
    {
        return $user->isSuperAdmin() || $this->plan($user)->allowsFeature('advanced_analytics');
    }

    public function subscribe(User $user, SubscriptionPlan $plan, string $provider = 'manual'): Subscription
    {
        $user->subscriptions()
            ->whereIn('status', ['active', 'trialing'])
            ->update(['status' => 'canceled', 'canceled_at' => now(), 'ends_at' => now()]);

        $subscription = $user->subscriptions()->create([
            'plan_id' => $plan->id,
            'status' => 'active',
            'starts_at' => now(),
            'ends_at' => $plan->price_monthly > 0 ? now()->addMonth() : null,
            'payment_provider' => $provider,
            'meta' => ['billing_cycle' => 'monthly'],
        ]);

        AuditLogger::record('subscription.changed', $subscription, "Changed plan to {$plan->name}", [
            'plan' => $plan->slug,
            'provider' => $provider,
        ]);

        return $subscription->load('plan');
    }

    public function cancel(User $user): ?Subscription
    {
        $subscription = $this->activeSubscription($user);
        if (! $subscription) {
            return null;
        }

        $subscription->update([
            'status' => 'canceled',
            'canceled_at' => now(),
            'ends_at' => now(),
        ]);

        AuditLogger::record('subscription.canceled', $subscription, 'Subscription canceled');

        return $subscription;
    }

    /**
     * @return array<string,mixed>
     */
    public function summary(User $user): array
    {
        $plan = $this->plan($user);
        $subscription = $this->activeSubscription($user);

        return [
            'plan' => $plan,
            'subscription' => $subscription,
            'usage' => [
                'websites' => ['used' => $this->websiteCount($user), 'limit' => $plan->limit('max_websites', 1)],
                'scans_this_month' => ['used' => $this->usage($user, 'scans'), 'limit' => $plan->limit('max_scans_per_month', 5)],
                'scheduled_scans' => ['used' => $this->scheduledScanCount($user), 'limit' => $plan->limit('max_scheduled_scans', 0)],
                'team_members' => ['used' => $this->teamMemberCount($user), 'limit' => $plan->limit('max_team_members', 0)],
            ],
            'allowed_modules' => $this->allowedModules($user),
            'features' => $plan->features ?? [],
        ];
    }
}
