<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ScheduledScan\StoreScheduledScanRequest;
use App\Http\Requests\Api\V1\ScheduledScan\UpdateScheduledScanRequest;
use App\Http\Resources\ScanResource;
use App\Http\Resources\ScheduledScanResource;
use App\Models\ScheduledScan;
use App\Models\Website;
use App\Services\AuditLogger;
use App\Services\ScanService;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

class ScheduledScanController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 15)));

        $query = ScheduledScan::query()
            ->whereHas('website', fn ($query) => $query->accessibleTo($request->user()))
            ->with(['website', 'lastScan']);

        if ($websiteId = $request->integer('website_id')) {
            $query->where('website_id', $websiteId);
        }

        $schedules = $query->latest('created_at')->paginate($perPage);

        return $this->paginated($schedules, ScheduledScanResource::class);
    }

    public function store(
        StoreScheduledScanRequest $request,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $user = $request->user();
        $website = Website::findOrFail($request->integer('website_id'));
        $this->authorize('scan', $website);

        if (! $subscriptions->canUseScheduledScans($user)) {
            return $this->error('Scheduled scans are available on the Business plan and above.', 403, 'plan_required');
        }

        $limit = $subscriptions->canScheduleScan($user);
        if (! $limit['allowed']) {
            return $this->error($limit['message'], 422, 'plan_limit_reached', $limit);
        }

        $timezone = $request->input('timezone') ?: $user->timezone ?: config('app.timezone');
        $allowedModules = $subscriptions->allowedModules($user);
        $requested = $request->input('modules', []) ?: $allowedModules;
        $modules = array_values(array_intersect($requested, $allowedModules));

        $frequency = $request->string('frequency')->toString();

        $schedule = ScheduledScan::create([
            'user_id' => $user->id,
            'website_id' => $website->id,
            'frequency' => $frequency,
            'next_run_at' => $this->nextRunAt($frequency, $timezone),
            'is_active' => $request->boolean('is_active', true),
            'modules' => $modules,
            'timezone' => $timezone,
        ]);

        AuditLogger::record('scheduled_scan.created', $schedule, 'Scheduled scan created', [
            'website_id' => $website->id,
            'frequency' => $frequency,
        ], $user);

        return $this->success(
            new ScheduledScanResource($schedule->load('website')),
            'Scheduled scan created.',
            201,
        );
    }

    public function show(Request $request, ScheduledScan $scheduledScan): JsonResponse
    {
        $this->authorize('view', $scheduledScan);

        return $this->success(
            new ScheduledScanResource($scheduledScan->load(['website', 'lastScan'])),
        );
    }

    public function update(
        UpdateScheduledScanRequest $request,
        ScheduledScan $scheduledScan,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $this->authorize('update', $scheduledScan);

        $data = $request->validated();

        if (isset($data['modules'])) {
            $allowedModules = $subscriptions->allowedModules($request->user());
            $data['modules'] = array_values(array_intersect($data['modules'] ?? [], $allowedModules));
        }

        if (isset($data['frequency'])) {
            $timezone = $data['timezone'] ?? $scheduledScan->timezone;
            $data['next_run_at'] = $this->nextRunAt($data['frequency'], $timezone);
        }

        if (($data['is_active'] ?? false) && $scheduledScan->next_run_at?->isPast()) {
            $data['next_run_at'] = $this->nextRunAt($data['frequency'] ?? $scheduledScan->frequency, $data['timezone'] ?? $scheduledScan->timezone);
        }

        $scheduledScan->update($data);

        AuditLogger::record('scheduled_scan.updated', $scheduledScan, 'Scheduled scan updated', [], $request->user());

        return $this->success(
            new ScheduledScanResource($scheduledScan->fresh()->load(['website', 'lastScan'])),
            'Scheduled scan updated.',
        );
    }

    public function destroy(Request $request, ScheduledScan $scheduledScan): JsonResponse
    {
        $this->authorize('delete', $scheduledScan);

        $scheduledScan->delete();

        AuditLogger::record('scheduled_scan.deleted', $scheduledScan, 'Scheduled scan deleted', [], $request->user());

        return $this->success(null, 'Scheduled scan deleted.');
    }

    public function runNow(
        Request $request,
        ScheduledScan $scheduledScan,
        ScanService $scans,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $this->authorize('update', $scheduledScan);

        if (! $subscriptions->canRunScan($request->user())['allowed']) {
            return $this->error($subscriptions->canRunScan($request->user())['message'], 422, 'scan_limit_reached');
        }

        try {
            $scan = $scans->start(
                $scheduledScan->website,
                $request->user(),
                is_array($scheduledScan->modules) ? $scheduledScan->modules : [],
                'scheduled',
            );
        } catch (ValidationException $exception) {
            return $this->error(
                collect($exception->errors())->flatten()->first() ?? 'The scan could not be started.',
                422,
                'scan_not_started',
                $exception->errors(),
            );
        }

        $scheduledScan->update([
            'last_run_at' => now(),
            'last_scan_id' => $scan->id,
        ]);

        return $this->success(new ScanResource($scan->load('website')), 'Scheduled scan started.', 202);
    }

    private function nextRunAt(string $frequency, ?string $timezone): Carbon
    {
        $base = now($timezone ?: config('app.timezone'));

        return match ($frequency) {
            'daily' => $base->addDay()->utc(),
            'monthly' => $base->addMonth()->utc(),
            default => $base->addWeek()->utc(),
        };
    }
}
