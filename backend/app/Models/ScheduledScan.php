<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

class ScheduledScan extends Model
{
    protected $fillable = [
        'user_id',
        'website_id',
        'frequency',
        'next_run_at',
        'last_run_at',
        'is_active',
        'modules',
        'timezone',
        'last_scan_id',
    ];

    protected function casts(): array
    {
        return [
            'next_run_at' => 'datetime',
            'last_run_at' => 'datetime',
            'is_active' => 'boolean',
            'modules' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(Website::class);
    }

    public function lastScan(): BelongsTo
    {
        return $this->belongsTo(Scan::class, 'last_scan_id');
    }

    public function advanceNextRun(): Carbon
    {
        $base = $this->next_run_at?->copy() ?? now();

        return match ($this->frequency) {
            'daily' => $base->addDay(),
            'weekly' => $base->addWeek(),
            'monthly' => $base->addMonth(),
            default => $base->addWeek(),
        };
    }

    public static function frequencyOptions(): array
    {
        return ['daily', 'weekly', 'monthly'];
    }
}
