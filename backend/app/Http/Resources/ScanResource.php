<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScanResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'website_id' => $this->website_id,
            'website' => $this->whenLoaded('website', fn () => [
                'id' => $this->website->id,
                'name' => $this->website->name,
                'domain' => $this->website->domain,
                'url' => $this->website->url,
            ]),
            'status' => $this->status,
            'progress' => $this->progress,
            'current_module' => $this->current_module,
            'overall_score' => $this->overall_score,
            'previous_score' => $this->previous_score,
            'grade' => $this->grade,
            'severity_counts' => $this->severity_counts ?? [],
            'triggered_by' => $this->triggered_by,
            'started_at' => $this->started_at,
            'finished_at' => $this->finished_at,
            'duration_ms' => $this->duration_ms,
            'error' => $this->error,
            'created_at' => $this->created_at,
        ];
    }
}
