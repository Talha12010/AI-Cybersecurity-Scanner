<?php

namespace App\Services;

use App\Jobs\RunScanJob;
use App\Models\Scan;
use App\Models\User;
use App\Models\Website;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ScanService
{
    public function __construct(
        private readonly SubscriptionService $subscriptions,
        private readonly ScannerClient $scanner,
        private readonly ScanResultProcessor $processor,
    ) {}

    /**
     * @param  array<int, string>  $modules
     *
     * @throws ValidationException
     */
    public function start(Website $website, User $user, array $modules = [], string $triggeredBy = 'manual'): Scan
    {
        if (! $website->isAuthorized()) {
            throw ValidationException::withMessages([
                'website' => 'Verify ownership of this website before running a scan.',
            ]);
        }

        $allowedModules = $this->subscriptions->allowedModules($user);
        if ($allowedModules === []) {
            throw ValidationException::withMessages([
                'modules' => 'No scanning modules are available for your account.',
            ]);
        }

        $requestedModules = $modules === []
            ? $allowedModules
            : array_values(array_intersect($modules, $allowedModules));

        if ($requestedModules === []) {
            throw ValidationException::withMessages([
                'modules' => 'None of the requested modules are available on your plan.',
            ]);
        }

        $hasActiveScan = $website->scans()
            ->whereIn('status', ['queued', 'running'])
            ->exists();

        if ($hasActiveScan) {
            throw ValidationException::withMessages([
                'website' => 'A scan is already queued or running for this website.',
            ]);
        }

        $limit = $this->subscriptions->canRunScan($user);
        if (! $limit['allowed']) {
            throw ValidationException::withMessages(['scan' => $limit['message']]);
        }

        $scan = $website->scans()->create([
            'user_id' => $user->id,
            'status' => 'queued',
            'progress' => 0,
            'modules' => $requestedModules,
            'triggered_by' => $triggeredBy,
            'authorized_at' => now(),
            'meta' => [
                'requested_by' => $user->id,
                'requested_at' => now()->toIso8601String(),
            ],
        ]);

        $this->subscriptions->incrementUsage($user, 'scans');

        RunScanJob::dispatch($scan);

        AuditLogger::record('scan.started', $scan, 'Security scan queued', [
            'website_id' => $website->id,
            'modules' => $requestedModules,
            'triggered_by' => $triggeredBy,
        ], $user);

        return $scan;
    }

    public function cancel(Scan $scan): Scan
    {
        if ($scan->isTerminal()) {
            return $scan;
        }

        try {
            $this->scanner->cancel($scan->id);
        } catch (ScannerException $exception) {
            Log::warning('Unable to cancel scan in the scanner service', [
                'scan_id' => $scan->id,
                'error' => $exception->getMessage(),
            ]);
        }

        return $this->processor->handleCancelled($scan);
    }
}
