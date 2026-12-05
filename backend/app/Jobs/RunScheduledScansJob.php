<?php

namespace App\Jobs;

use App\Models\ScheduledScan;
use App\Services\ScanService;
use App\Services\SubscriptionService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class RunScheduledScansJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 120;

    public function handle(SubscriptionService $subscriptions, ScanService $scans): void
    {
        ScheduledScan::query()
            ->where('is_active', true)
            ->where('next_run_at', '<=', now())
            ->with(['user', 'website'])
            ->chunkById(50, function ($schedules) use ($subscriptions, $scans): void {
                foreach ($schedules as $schedule) {
                    $nextRun = $schedule->next_run_at?->copy() ?? now();
                    if ($nextRun->isPast()) {
                        $nextRun = now();
                    }

                    $nextRun = match ($schedule->frequency) {
                        'daily' => $nextRun->addDay(),
                        'monthly' => $nextRun->addMonth(),
                        default => $nextRun->addWeek(),
                    };

                    $schedule->forceFill([
                        'last_run_at' => now(),
                        'next_run_at' => $nextRun,
                    ])->save();

                    $user = $schedule->user;
                    $website = $schedule->website;

                    if (! $user || ! $website || $website->trashed() || ! $user->isActive()) {
                        continue;
                    }

                    if (! $subscriptions->canUseScheduledScans($user)) {
                        $schedule->update(['is_active' => false]);

                        continue;
                    }

                    if (! $website->isAuthorized()) {
                        Log::info('Skipping scheduled scan for unverified website', ['website_id' => $website->id]);

                        continue;
                    }

                    if (! $subscriptions->canRunScan($user)['allowed']) {
                        Log::info('Skipping scheduled scan due to scan limit', ['user_id' => $user->id]);

                        continue;
                    }

                    try {
                        $scan = $scans->start(
                            $website,
                            $user,
                            is_array($schedule->modules) ? $schedule->modules : [],
                            'scheduled',
                        );
                        $schedule->update(['last_scan_id' => $scan->id]);
                    } catch (ValidationException $exception) {
                        Log::info('Scheduled scan could not start', [
                            'schedule_id' => $schedule->id,
                            'errors' => $exception->errors(),
                        ]);
                    }
                }
            });
    }
}
