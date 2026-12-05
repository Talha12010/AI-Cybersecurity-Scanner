<?php

namespace App\Jobs;

use App\Models\Scan;
use App\Services\ScannerClient;
use App\Services\ScannerException;
use App\Services\ScanResultProcessor;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

class SyncScanStatusJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 30;

    public function __construct(public int $scanId) {}

    public function handle(ScannerClient $client, ScanResultProcessor $processor): void
    {
        $scan = Scan::find($this->scanId);
        if (! $scan || $scan->isTerminal()) {
            return;
        }

        try {
            $payload = $client->status($scan->id);
        } catch (ScannerException $exception) {
            Log::info('Unable to sync scan status', [
                'scan_id' => $scan->id,
                'error' => $exception->getMessage(),
            ]);

            return;
        }

        match ($payload['status'] ?? null) {
            'completed' => $processor->handleCompleted($scan, $payload),
            'failed' => $processor->handleFailed($scan, $payload['error'] ?? $payload['message'] ?? null),
            'cancelled' => $processor->handleCancelled($scan),
            default => $processor->handleProgress($scan, $payload),
        };
    }
}
