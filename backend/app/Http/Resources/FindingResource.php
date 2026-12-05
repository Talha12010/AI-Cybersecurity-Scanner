<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FindingResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'scan_id' => $this->scan_id,
            'vulnerability_id' => $this->vulnerability_id,
            'title' => $this->title,
            'category' => $this->category,
            'module' => $this->module,
            'severity' => $this->severity,
            'confidence' => $this->confidence,
            'description' => $this->description,
            'impact' => $this->impact,
            'evidence' => $this->evidence,
            'affected_url' => $this->affected_url,
            'remediation' => $this->remediation,
            'references' => $this->references ?? [],
            'cve_id' => $this->cve_id,
            'cvss_score' => $this->cvss_score,
            'package' => $this->package,
            'detected_version' => $this->detected_version,
            'fixed_version' => $this->fixed_version,
            'created_at' => $this->created_at,
        ];
    }
}
