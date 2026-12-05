<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WebsiteResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'domain' => $this->domain,
            'url' => $this->url,
            'description' => $this->description,
            'status' => $this->status,
            'verified' => $this->isVerified(),
            'authorized' => $this->isAuthorized(),
            'verified_at' => $this->verified_at,
            'authorization_confirmed_at' => $this->authorization_confirmed_at,
            'authorized_at' => $this->authorized_at,
            'last_scan_at' => $this->last_scan_at,
            'current_score' => $this->current_score,
            'grade' => $this->grade,
            'owner' => UserResource::make($this->whenLoaded('owner')),
            'latest_scan' => ScanResource::make($this->whenLoaded('latestScan')),
            'scans_count' => $this->whenCounted('scans'),
            'open_vulnerabilities_count' => $this->when(
                isset($this->open_vulnerabilities_count),
                fn () => (int) $this->open_vulnerabilities_count,
            ),
            'vulnerabilities_count' => $this->whenCounted('vulnerabilities'),
            'created_at' => $this->created_at,
        ];
    }
}
