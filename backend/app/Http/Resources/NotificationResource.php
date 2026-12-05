<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NotificationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $data = $this->data;
        if (is_string($data)) {
            $data = json_decode($data, true) ?: [];
        }
        $data = is_array($data) ? $data : [];

        return [
            'id' => $this->id,
            'type' => $data['type'] ?? class_basename($this->type),
            'title' => $data['title'] ?? 'Notification',
            'message' => $data['message'] ?? '',
            'severity' => $data['severity'] ?? null,
            'url' => $data['url'] ?? null,
            'icon' => $data['icon'] ?? 'bell',
            'data' => $data,
            'read' => ! is_null($this->read_at),
            'read_at' => $this->read_at,
            'created_at' => $this->created_at,
        ];
    }
}
