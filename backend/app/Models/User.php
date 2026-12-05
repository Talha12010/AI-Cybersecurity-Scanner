<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements MustVerifyEmail
{
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    protected $fillable = [
        'name',
        'email',
        'password',
        'status',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'two_factor_confirmed_at',
        'last_login_at',
        'timezone',
        'job_title',
        'phone',
        'avatar_url',
        'notification_preferences',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_secret' => 'encrypted',
            'two_factor_recovery_codes' => 'encrypted:array',
            'notification_preferences' => 'array',
        ];
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class)->withTimestamps();
    }

    public function websites(): HasMany
    {
        return $this->hasMany(Website::class);
    }

    public function scans(): HasMany
    {
        return $this->hasMany(Scan::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function subscription(): HasOne
    {
        return $this->hasOne(Subscription::class)->latestOfMany();
    }

    public function assignedVulnerabilities(): HasMany
    {
        return $this->hasMany(Vulnerability::class, 'assigned_to');
    }

    public function assignedWebsites(): BelongsToMany
    {
        return $this->belongsToMany(Website::class, 'website_user')
            ->withPivot('role')
            ->withTimestamps();
    }

    public function teamMembers(): HasMany
    {
        return $this->hasMany(TeamMember::class, 'owner_id');
    }

    public function teamOwners(): HasMany
    {
        return $this->hasMany(TeamMember::class, 'user_id');
    }

    public function reports(): HasMany
    {
        return $this->hasMany(Report::class);
    }

    public function scheduledScans(): HasMany
    {
        return $this->hasMany(ScheduledScan::class);
    }

    public function auditLogs(): HasMany
    {
        return $this->hasMany(AuditLog::class);
    }

    public function aiAnalyses(): HasMany
    {
        return $this->hasMany(AiAnalysisRecord::class);
    }

    public function activeSubscription(): ?Subscription
    {
        return $this->subscriptions()
            ->whereIn('status', ['active', 'trialing'])
            ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->with('plan')
            ->latest('id')
            ->first();
    }

    public function activePlan(): SubscriptionPlan
    {
        $subscription = $this->relationLoaded('subscription') && $this->subscription?->isActive()
            ? $this->subscription
            : $this->activeSubscription();

        if ($subscription?->plan) {
            return $subscription->plan;
        }

        return SubscriptionPlan::where('slug', 'free')->firstOrFail();
    }

    public function hasRole(string|array $roles): bool
    {
        $slugs = $this->roles->pluck('slug')->all();
        foreach ((array) $roles as $role) {
            if (in_array($role, $slugs, true)) {
                return true;
            }
        }

        return false;
    }

    public function hasAnyRole(array $roles): bool
    {
        return $this->hasRole($roles);
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        return $this->roles->flatMap->permissions->pluck('slug')->contains($permission);
    }

    public function isSuperAdmin(): bool
    {
        return $this->hasRole('super_admin');
    }

    public function isAnalyst(): bool
    {
        return $this->hasRole('security_analyst');
    }

    public function isCustomer(): bool
    {
        return $this->hasRole('customer');
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function initials(): string
    {
        $parts = preg_split('/\s+/', trim($this->name));

        return strtoupper(substr($parts[0] ?? 'U', 0, 1).substr($parts[1] ?? '', 0, 1));
    }

    public function hasEnabledTwoFactor(): bool
    {
        return ! is_null($this->two_factor_confirmed_at);
    }

    public function isAssignedToWebsite(Website $website): bool
    {
        return $this->assignedWebsites()->whereKey($website->id)->exists();
    }

    public function isTeamMemberOf(User $owner): bool
    {
        return TeamMember::where('owner_id', $owner->id)
            ->where('user_id', $this->id)
            ->where('status', 'active')
            ->exists();
    }

    public function canAccessWebsite(Website $website): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        if ($website->user_id === $this->id) {
            return true;
        }

        if ($this->isAnalyst() && $this->isAssignedToWebsite($website)) {
            return true;
        }

        $owner = $website->owner;

        return $owner && $this->isTeamMemberOf($owner);
    }
}
