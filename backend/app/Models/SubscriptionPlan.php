<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SubscriptionPlan extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'description',
        'price_monthly',
        'price_yearly',
        'currency',
        'limits',
        'features',
        'is_active',
        'is_public',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'limits' => 'array',
            'features' => 'array',
            'price_monthly' => 'float',
            'price_yearly' => 'float',
            'is_active' => 'boolean',
            'is_public' => 'boolean',
        ];
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class, 'plan_id');
    }

    public function limit(string $key, int $default = 0): int
    {
        $value = $this->limits[$key] ?? $default;

        return $value === -1 ? PHP_INT_MAX : (int) $value;
    }

    public function allowsFeature(string $feature): bool
    {
        return (bool) ($this->features[$feature] ?? false);
    }
}
