<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScanFinding extends Model
{
    protected $fillable = [
        'scan_id',
        'scan_module_id',
        'vulnerability_id',
        'fingerprint',
        'title',
        'category',
        'module',
        'severity',
        'confidence',
        'description',
        'impact',
        'evidence',
        'affected_url',
        'remediation',
        'references',
        'cve_id',
        'cvss_score',
        'package',
        'detected_version',
        'fixed_version',
    ];

    protected function casts(): array
    {
        return [
            'evidence' => 'array',
            'references' => 'array',
            'confidence' => 'float',
            'cvss_score' => 'float',
        ];
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(Scan::class);
    }

    public function scanModule(): BelongsTo
    {
        return $this->belongsTo(ScanModule::class);
    }

    public function vulnerability(): BelongsTo
    {
        return $this->belongsTo(Vulnerability::class);
    }
}
