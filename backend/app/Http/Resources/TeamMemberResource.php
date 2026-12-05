<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TeamMemberResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'owner_id' => $this->owner_id,
            'user_id' => $this->user_id,
            'role' => $this->role,
            'status' => $this->status,
            'invited_email' => $this->invited_email,
            'invited_at' => $this->invited_at,
            'accepted_at' => $this->accepted_at,
            'user' => UserResource::make($this->whenLoaded('user')),
            'owner' => UserResource::make($this->whenLoaded('owner')),
            'created_at' => $this->created_at,
        ];
    }
}
