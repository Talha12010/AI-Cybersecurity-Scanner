<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\UpdateSettingsRequest;
use App\Models\SystemSetting;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;

class AdminSettingController extends Controller
{
    public function index(): JsonResponse
    {
        return $this->success($this->settings());
    }

    public function update(UpdateSettingsRequest $request): JsonResponse
    {
        $updated = [];

        foreach ($request->input('settings', []) as $key => $value) {
            $setting = SystemSetting::where('key', $key)->first();

            if (! $setting) {
                continue;
            }

            SystemSetting::set(
                $key,
                $value,
                $setting->type,
                $setting->group,
                $setting->description,
                $setting->is_public,
            );

            $updated[] = $key;
        }

        AuditLogger::record('admin.settings_updated', null, 'System settings updated', [
            'keys' => $updated,
        ], $request->user());

        return $this->success($this->settings(), 'Settings updated.');
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function settings(): array
    {
        return SystemSetting::query()
            ->orderBy('group')
            ->orderBy('key')
            ->get()
            ->map(fn (SystemSetting $setting) => [
                'key' => $setting->key,
                'value' => SystemSetting::get($setting->key),
                'type' => $setting->type,
                'group' => $setting->group,
                'description' => $setting->description,
                'is_public' => $setting->is_public,
            ])
            ->values()
            ->all();
    }
}
