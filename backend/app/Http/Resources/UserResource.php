<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'status' => $this->status,
            'job_title' => $this->job_title,
            'phone' => $this->phone,
            'timezone' => $this->timezone,
            'avatar_url' => $this->avatar_url,
            'initials' => $this->initials(),
            'email_verified' => ! is_null($this->email_verified_at),
            'email_verified_at' => $this->email_verified_at,
            'two_factor_enabled' => $this->hasEnabledTwoFactor(),
            'notification_preferences' => $this->notification_preferences ?? [],
            'roles' => $this->whenLoaded('roles', fn () => $this->roles->pluck('slug')->values()),
            'role' => $this->whenLoaded('roles', fn () => $this->roles->pluck('name')->first()),
            'last_login_at' => $this->last_login_at,
            'created_at' => $this->created_at,
        ];
    }
}
