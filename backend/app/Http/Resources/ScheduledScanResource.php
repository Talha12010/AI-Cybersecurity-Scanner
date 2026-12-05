<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScheduledScanResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'website_id' => $this->website_id,
            'website' => WebsiteResource::make($this->whenLoaded('website')),
            'frequency' => $this->frequency,
            'next_run_at' => $this->next_run_at,
            'last_run_at' => $this->last_run_at,
            'is_active' => $this->is_active,
            'modules' => $this->modules ?? [],
            'timezone' => $this->timezone,
            'last_scan' => ScanResource::make($this->whenLoaded('lastScan')),
            'created_at' => $this->created_at,
        ];
    }
}
