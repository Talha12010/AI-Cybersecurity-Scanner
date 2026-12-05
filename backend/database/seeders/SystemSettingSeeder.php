<?php

namespace Database\Seeders;

use App\Models\SystemSetting;
use Illuminate\Database\Seeder;

class SystemSettingSeeder extends Seeder
{
    public function run(): void
    {
        $settings = [
            ['key' => 'platform_name', 'value' => 'Sentinel AI', 'type' => 'string', 'group' => 'general', 'description' => 'Public platform name', 'is_public' => true],
            ['key' => 'support_email', 'value' => 'support@sentinel.ai', 'type' => 'string', 'group' => 'general', 'description' => 'Support contact address', 'is_public' => true],
            ['key' => 'registration_enabled', 'value' => '1', 'type' => 'boolean', 'group' => 'general', 'description' => 'Allow new user registration', 'is_public' => true],
            ['key' => 'maintenance_mode', 'value' => '0', 'type' => 'boolean', 'group' => 'general', 'description' => 'Show maintenance notice', 'is_public' => true],
            ['key' => 'scanner_modules', 'value' => json_encode([
                'ssl' => true,
                'headers' => true,
                'configuration' => true,
                'dependencies' => true,
                'vulnerabilities' => true,
                'dns' => true,
            ]), 'type' => 'json', 'group' => 'scanner', 'description' => 'Globally enabled scanning modules', 'is_public' => false],
            ['key' => 'max_scans_per_user_per_day', 'value' => '20', 'type' => 'integer', 'group' => 'scanner', 'description' => 'Daily per-user scan ceiling', 'is_public' => false],
            ['key' => 'scan_timeout_seconds', 'value' => '300', 'type' => 'integer', 'group' => 'scanner', 'description' => 'Maximum scan duration', 'is_public' => false],
            ['key' => 'ai_provider', 'value' => env('AI_PROVIDER', 'none'), 'type' => 'string', 'group' => 'ai', 'description' => 'Active AI provider', 'is_public' => false],
            ['key' => 'ai_model', 'value' => env('AI_MODEL', ''), 'type' => 'string', 'group' => 'ai', 'description' => 'Active AI model', 'is_public' => false],
        ];

        foreach ($settings as $setting) {
            SystemSetting::updateOrCreate(['key' => $setting['key']], $setting);
        }
    }
}
