<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Website extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'user_id',
        'name',
        'domain',
        'url',
        'description',
        'verification_token',
        'verification_method',
        'verified_at',
        'authorization_confirmed_at',
        'authorized_by',
        'authorized_at',
        'last_scan_at',
        'current_score',
        'grade',
        'status',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'verified_at' => 'datetime',
            'authorization_confirmed_at' => 'datetime',
            'authorized_at' => 'datetime',
            'last_scan_at' => 'datetime',
            'current_score' => 'float',
            'meta' => 'array',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function verifications(): HasMany
    {
        return $this->hasMany(WebsiteVerification::class);
    }

    public function scans(): HasMany
    {
        return $this->hasMany(Scan::class);
    }

    public function latestScan(): HasOne
    {
        return $this->hasOne(Scan::class)->latestOfMany();
    }

    public function vulnerabilities(): HasMany
    {
        return $this->hasMany(Vulnerability::class);
    }

    public function securityScores(): HasMany
    {
        return $this->hasMany(SecurityScore::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(Report::class);
    }

    public function scheduledScans(): HasMany
    {
        return $this->hasMany(ScheduledScan::class);
    }

    public function analysts(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'website_user')
            ->withPivot('role')
            ->withTimestamps();
    }

    #[Scope]
    protected function accessibleTo(Builder $query, User $user): Builder
    {
        if ($user->isSuperAdmin()) {
            return $query;
        }

        $ownerIds = TeamMember::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->pluck('owner_id');

        $assignedWebsiteIds = $user->assignedWebsites()->pluck('websites.id');

        return $query->where(function (Builder $query) use ($user, $ownerIds, $assignedWebsiteIds): void {
            $query->where('user_id', $user->id);

            if ($ownerIds->isNotEmpty()) {
                $query->orWhereIn('user_id', $ownerIds);
            }

            if ($assignedWebsiteIds->isNotEmpty()) {
                $query->orWhereIn('id', $assignedWebsiteIds);
            }
        });
    }

    public function isVerified(): bool
    {
        return ! is_null($this->verified_at);
    }

    public function isAuthorized(): bool
    {
        return $this->isVerified() || ! is_null($this->authorized_at);
    }

    public function verificationInstructions(): array
    {
        $token = $this->verification_token;

        return [
            'dns' => [
                'label' => 'DNS TXT record',
                'record_type' => 'TXT',
                'record_name' => '_sentinel-ai.'.$this->domain,
                'record_value' => 'sentinel-ai-verification='.$token,
                'instructions' => 'Add the TXT record at your DNS provider, then run verification. DNS propagation can take a few minutes.',
            ],
            'http_file' => [
                'label' => 'HTTP verification file',
                'url' => 'https://'.$this->domain.'/.well-known/sentinel-ai-verification.txt',
                'file_content' => $token,
                'instructions' => 'Create the file at the exact path with the token as its content (no extra characters).',
            ],
            'meta_tag' => [
                'label' => 'HTML meta tag',
                'tag' => '<meta name="sentinel-ai-verification" content="'.$token.'">',
                'instructions' => 'Add the meta tag inside the <head> of the homepage, then run verification.',
            ],
        ];
    }
}
