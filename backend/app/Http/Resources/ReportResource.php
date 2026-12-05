<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReportResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'scan_id' => $this->scan_id,
            'website_id' => $this->website_id,
            'website' => WebsiteResource::make($this->whenLoaded('website')),
            'type' => $this->type,
            'status' => $this->status,
            'file_size' => $this->file_size,
            'generated_at' => $this->generated_at,
            'error' => $this->error,
            'meta' => $this->meta ?? [],
            'download_url' => $this->status === 'completed'
                ? route('reports.download', ['report' => $this->id])
                : null,
            'created_at' => $this->created_at,
        ];
    }
}
