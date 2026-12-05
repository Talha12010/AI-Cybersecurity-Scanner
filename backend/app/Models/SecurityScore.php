<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SecurityScore extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'website_id',
        'scan_id',
        'overall_score',
        'grade',
        'category_scores',
        'severity_counts',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'category_scores' => 'array',
            'severity_counts' => 'array',
            'overall_score' => 'float',
            'created_at' => 'datetime',
        ];
    }

    public function website(): BelongsTo
    {
        return $this->belongsTo(Website::class);
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(Scan::class);
    }
}
