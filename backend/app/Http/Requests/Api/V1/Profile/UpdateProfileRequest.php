<?php

namespace App\Http\Requests\Api\V1\Profile;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProfileRequest extends FormRequest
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
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'job_title' => ['nullable', 'string', 'max:100'],
            'phone' => ['nullable', 'string', 'max:30'],
            'timezone' => ['sometimes', 'nullable', 'string', 'timezone'],
            'avatar_url' => ['nullable', 'url', 'max:2048'],
            'notification_preferences' => ['sometimes', 'array'],
            'notification_preferences.email_notifications' => ['sometimes', 'boolean'],
            'notification_preferences.scan_completed' => ['sometimes', 'boolean'],
            'notification_preferences.critical_vulnerabilities' => ['sometimes', 'boolean'],
            'notification_preferences.ssl_expiry' => ['sometimes', 'boolean'],
            'notification_preferences.vulnerability_fixed' => ['sometimes', 'boolean'],
        ];
    }
}
