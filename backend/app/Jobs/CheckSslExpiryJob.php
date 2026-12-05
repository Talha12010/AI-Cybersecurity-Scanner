<?php

namespace App\Jobs;

use App\Models\AuditLog;
use App\Models\Vulnerability;
use App\Models\Website;
use App\Notifications\SslCertificateExpiringNotification;
use App\Services\AuditLogger;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class CheckSslExpiryJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 60;

    public function handle(): void
    {
        Vulnerability::query()
            ->where('module', 'ssl')
            ->whereIn('status', ['open', 'under_review'])
            ->whereNotNull('evidence')
            ->with('website.owner')
            ->chunkById(100, function ($vulnerabilities): void {
                foreach ($vulnerabilities as $vulnerability) {
                    $days = data_get($vulnerability->evidence, 'days_remaining');
                    if (! is_numeric($days) || (int) $days > 14) {
                        continue;
                    }

                    $website = $vulnerability->website;
                    $owner = $website?->owner;
                    if (! $website || ! $owner) {
                        continue;
                    }

                    $alreadyNotified = AuditLog::query()
                        ->where('action', 'ssl.expiry_notified')
                        ->where('entity_type', Website::class)
                        ->where('entity_id', (string) $website->id)
                        ->where('created_at', '>=', now()->subDays(7))
                        ->exists();

                    if ($alreadyNotified) {
                        continue;
                    }

                    $validTo = data_get($vulnerability->evidence, 'not_after');

                    $owner->notify(new SslCertificateExpiringNotification(
                        $website,
                        max(0, (int) $days),
                        is_string($validTo) ? $validTo : null,
                    ));

                    AuditLogger::record('ssl.expiry_notified', $website, 'SSL expiry notification sent', [
                        'days_remaining' => (int) $days,
                        'valid_to' => $validTo,
                    ], $owner);
                }
            });
    }
}
