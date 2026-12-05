<?php

namespace App\Http\Requests\Api\V1\ScheduledScan;

use App\Models\ScheduledScan;
use App\Services\SubscriptionService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateScheduledScanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'frequency' => ['sometimes', 'required', 'string', Rule::in(ScheduledScan::frequencyOptions())],
            'modules' => ['sometimes', 'nullable', 'array', 'max:6'],
            'modules.*' => ['string', Rule::in(SubscriptionService::ALL_MODULES)],
            'timezone' => ['sometimes', 'nullable', 'string', 'timezone'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
