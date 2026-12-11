<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class SystemSetting extends Model
{
    protected $fillable = ['key', 'value', 'type', 'group', 'description', 'is_public'];

    protected function casts(): array
    {
        return [
            'is_public' => 'boolean',
        ];
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        $setting = Cache::rememberForever('system_setting:'.$key, function () use ($key): ?array {
            $setting = static::where('key', $key)->first();

            return $setting ? ['value' => $setting->value, 'type' => $setting->type] : null;
        });

        if (! $setting) {
            return $default;
        }

        return match ($setting['type']) {
            'boolean' => filter_var($setting['value'], FILTER_VALIDATE_BOOLEAN),
            'integer' => (int) $setting['value'],
            'json' => json_decode((string) $setting['value'], true) ?? $default,
            default => $setting['value'],
        };
    }

    public static function set(string $key, mixed $value, string $type = 'string', string $group = 'general', ?string $description = null, bool $public = false): self
    {
        $stored = match ($type) {
            'json' => json_encode($value),
            'boolean' => $value ? '1' : '0',
            default => (string) $value,
        };

        $setting = static::updateOrCreate(
            ['key' => $key],
            ['value' => $stored, 'type' => $type, 'group' => $group, 'description' => $description, 'is_public' => $public]
        );

        Cache::forget('system_setting:'.$key);

        return $setting;
    }
}
