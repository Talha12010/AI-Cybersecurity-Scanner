<?php

namespace App\Http\Requests\Api\V1\Scan;

use App\Services\SubscriptionService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreScanRequest extends FormRequest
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
            'website_id' => ['required', 'integer', Rule::exists('websites', 'id')->whereNull('deleted_at')],
            'modules' => ['nullable', 'array', 'max:6'],
            'modules.*' => ['string', Rule::in(SubscriptionService::ALL_MODULES)],
        ];
    }
}
