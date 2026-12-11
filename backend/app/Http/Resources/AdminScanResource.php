<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminScanResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return array_merge((new ScanResource($this->resource))->toArray($request), [
            'user' => UserResource::make($this->whenLoaded('user')),
            'website' => $this->whenLoaded('website', fn () => [
                'id' => $this->website->id,
                'name' => $this->website->name,
                'domain' => $this->website->domain,
                'url' => $this->website->url,
                'owner' => UserResource::make($this->website->owner),
            ]),
            'findings_count' => $this->whenCounted('findings'),
        ]);
    }
}
