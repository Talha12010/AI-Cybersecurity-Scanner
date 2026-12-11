<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Scan extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'website_id',
        'status',
        'progress',
        'current_module',
        'modules',
        'started_at',
        'finished_at',
        'duration_ms',
        'overall_score',
        'previous_score',
        'grade',
        'category_scores',
        'severity_counts',
        'requests_made',
        'error',
        'triggered_by',
        'authorized_at',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'modules' => 'array',
            'category_scores' => 'array',
            'severity_counts' => 'array',
            'meta' => 'array',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
            'authorized_at' => 'datetime',
            'overall_score' => 'float',
            'previous_score' => 'float',
            'progress' => 'integer',
            'duration_ms' => 'integer',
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

    public function scanModules(): HasMany
    {
        return $this->hasMany(ScanModule::class);
    }

    public function findings(): HasMany
    {
        return $this->hasMany(ScanFinding::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(Report::class);
    }

    public function aiAnalyses(): HasMany
    {
        return $this->hasMany(AiAnalysisRecord::class);
    }

    public function isTerminal(): bool
    {
        return in_array($this->status, ['completed', 'failed', 'cancelled'], true);
    }

    public function isRunning(): bool
    {
        return in_array($this->status, ['queued', 'running'], true);
    }

    public function severityCount(string $severity): int
    {
        return (int) ($this->severity_counts[$severity] ?? 0);
    }
}
