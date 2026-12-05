<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Report extends Model
{
    protected $fillable = [
        'user_id',
        'website_id',
        'scan_id',
        'type',
        'status',
        'file_path',
        'file_size',
        'generated_at',
        'error',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'meta' => 'array',
            'generated_at' => 'datetime',
            'file_size' => 'integer',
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

    public function scan(): BelongsTo
    {
        return $this->belongsTo(Scan::class);
    }

    public function downloadName(): string
    {
        $domain = str_replace(['https://', 'http://', '/'], '', $this->website?->domain ?? 'website');

        return sprintf(
            'sentinel-ai-%s-%s.%s',
            preg_replace('/[^a-z0-9\-\.]/i', '-', $domain),
            $this->generated_at?->format('Ymd-His') ?? now()->format('Ymd-His'),
            $this->type
        );
    }
}
