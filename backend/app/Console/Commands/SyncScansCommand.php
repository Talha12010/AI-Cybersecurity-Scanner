<?php

namespace App\Console\Commands;

use App\Jobs\RunScanJob;
use App\Jobs\SyncScanStatusJob;
use App\Models\Scan;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('scans:sync {--stale=2 : Minutes a scan may stay unchanged before syncing}')]
#[Description('Synchronize in-flight scans with the scanner service')]
class SyncScansCommand extends Command
{
    public function handle(): int
    {
        $minutes = max(1, (int) $this->option('stale'));
        $synced = 0;
        $restarted = 0;

        Scan::query()
            ->whereIn('status', ['queued', 'running'])
            ->where('updated_at', '<', now()->subMinutes($minutes))
            ->chunkById(100, function ($scans) use (&$synced, &$restarted): void {
                foreach ($scans as $scan) {
                    if ($scan->status === 'queued' && $scan->created_at?->lt(now()->subMinutes(5))) {
                        RunScanJob::dispatch($scan);
                        $restarted++;

                        continue;
                    }

                    SyncScanStatusJob::dispatch($scan->id);
                    $synced++;
                }
            });

        $this->info("Queued {$synced} status sync job(s) and {$restarted} scan retry job(s).");

        return self::SUCCESS;
    }
}
