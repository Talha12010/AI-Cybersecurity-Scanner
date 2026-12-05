<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

class AuditLogger
{
    public static function record(
        string $action,
        ?Model $entity = null,
        ?string $description = null,
        array $metadata = [],
        ?User $user = null
    ): AuditLog {
        $user ??= auth()->user();

        $request = app()->runningInConsole() ? null : request();

        return AuditLog::create([
            'user_id' => $user?->id,
            'action' => $action,
            'entity_type' => $entity ? $entity::class : null,
            'entity_id' => $entity?->getKey() ? (string) $entity->getKey() : null,
            'description' => $description,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'metadata' => $metadata ?: null,
            'created_at' => now(),
        ]);
    }
}
