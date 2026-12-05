<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SubscriptionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'plan' => SubscriptionPlanResource::make($this->whenLoaded('plan')),
            'status' => $this->status,
            'starts_at' => $this->starts_at,
            'ends_at' => $this->ends_at,
            'trial_ends_at' => $this->trial_ends_at,
            'canceled_at' => $this->canceled_at,
            'payment_provider' => $this->payment_provider,
            'is_active' => $this->isActive(),
            'meta' => $this->meta ?? [],
            'created_at' => $this->created_at,
        ];
    }
}
