<?php

namespace App\Jobs;

use App\Models\Scan;
use App\Services\ScannerClient;
use App\Services\ScannerException;
use App\Services\ScanResultProcessor;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class RunScanJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /**
     * @var array<int, int>
     */
    public array $backoff = [10, 30];

    public int $timeout = 60;

    public function __construct(public Scan $scan) {}

    public function handle(ScannerClient $client, ScanResultProcessor $processor): void
    {
        $scan = $this->scan->fresh();
        if (! $scan || $scan->status !== 'queued') {
            return;
        }

        try {
            $client->start($scan);
        } catch (ScannerException $exception) {
            $transient = $exception->status === 0 || $exception->status >= 500;

            if ($transient && $this->attempts() < $this->tries) {
                $this->release($this->backoff[$this->attempts() - 1] ?? 30);

                return;
            }

            $processor->handleFailed($scan, $exception->getMessage());

            return;
        }

        $scan->forceFill([
            'status' => 'running',
            'started_at' => $scan->started_at ?? now(),
            'progress' => max(1, (int) $scan->progress),
            'error' => null,
        ])->save();
    }

    public function failed(?Throwable $exception): void
    {
        $scan = Scan::find($this->scan->id);
        if ($scan && in_array($scan->status, ['queued', 'running'], true)) {
            app(ScanResultProcessor::class)->handleFailed($scan, 'The scan could not be started after multiple attempts.');
        }
    }
}
