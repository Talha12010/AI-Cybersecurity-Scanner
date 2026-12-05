<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScanModuleResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'module' => $this->module,
            'name' => $this->name,
            'category' => $this->category,
            'status' => $this->status,
            'score' => $this->score,
            'summary' => $this->summary,
            'error' => $this->error,
            'started_at' => $this->started_at,
            'finished_at' => $this->finished_at,
            'duration_ms' => $this->duration_ms,
            'findings_count' => $this->whenCounted('findings'),
            'findings' => FindingResource::collection($this->whenLoaded('findings')),
        ];
    }
}
