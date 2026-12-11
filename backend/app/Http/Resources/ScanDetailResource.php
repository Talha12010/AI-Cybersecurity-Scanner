<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScanDetailResource extends JsonResource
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
            'status' => $this->status,
            'progress' => $this->progress,
            'current_module' => $this->current_module,
            'overall_score' => $this->overall_score,
            'previous_score' => $this->previous_score,
            'grade' => $this->grade,
            'category_scores' => $this->category_scores ?? [],
            'severity_counts' => $this->severity_counts ?? [],
            'requests_made' => $this->requests_made,
            'triggered_by' => $this->triggered_by,
            'started_at' => $this->started_at,
            'finished_at' => $this->finished_at,
            'duration_ms' => $this->duration_ms,
            'error' => $this->error,
            'meta' => $this->meta ?? [],
            'modules' => ScanModuleResource::collection($this->whenLoaded('scanModules')),
            'findings' => FindingResource::collection($this->whenLoaded('findings')),
            'reports' => ReportResource::collection($this->whenLoaded('reports')),
            'created_at' => $this->created_at,
        ];
    }
}
