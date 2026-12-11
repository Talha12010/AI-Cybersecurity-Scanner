<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Scan\StoreScanRequest;
use App\Http\Resources\FindingResource;
use App\Http\Resources\ScanDetailResource;
use App\Http\Resources\ScanResource;
use App\Models\Scan;
use App\Models\Website;
use App\Services\ScanService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ScanController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 15)));

        $query = Scan::query()
            ->whereHas('website', fn ($query) => $query->accessibleTo($request->user()))
            ->with('website');

        if ($websiteId = $request->integer('website_id')) {
            $query->where('website_id', $websiteId);
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        $scans = $query->latest('created_at')->paginate($perPage);

        return $this->paginated($scans, ScanResource::class);
    }

    public function store(StoreScanRequest $request, ScanService $scans): JsonResponse
    {
        $website = Website::findOrFail($request->integer('website_id'));
        $this->authorize('scan', $website);

        $scan = $scans->start(
            $website,
            $request->user(),
            $request->input('modules', []) ?? [],
            'manual',
        );

        return $this->success(
            new ScanResource($scan->load('website')),
            'Scan queued. Results will appear when the scan completes.',
            202,
        );
    }

    public function show(Request $request, Scan $scan): JsonResponse
    {
        $this->authorize('view', $scan);

        $scan->load(['website', 'scanModules', 'reports']);
        $scan->load(['findings' => fn ($query) => $query
            ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END")
            ->orderBy('id')]);

        return $this->success(new ScanDetailResource($scan));
    }

    public function status(Request $request, Scan $scan): JsonResponse
    {
        $this->authorize('view', $scan);

        return $this->success([
            'id' => $scan->id,
            'status' => $scan->status,
            'progress' => $scan->progress,
            'current_module' => $scan->current_module,
            'overall_score' => $scan->overall_score,
            'grade' => $scan->grade,
            'error' => $scan->error,
            'started_at' => $scan->started_at,
            'finished_at' => $scan->finished_at,
        ]);
    }

    public function pause(Request $request, Scan $scan, ScanService $scans): JsonResponse
    {
        $this->authorize('cancel', $scan);

        return $this->success(new ScanResource($scans->pause($scan)), 'Scan paused.');
    }

    public function resume(Request $request, Scan $scan, ScanService $scans): JsonResponse
    {
        $this->authorize('cancel', $scan);

        return $this->success(new ScanResource($scans->resume($scan)), 'Scan resumed.');
    }

    public function cancel(Request $request, Scan $scan, ScanService $scans): JsonResponse
    {
        $this->authorize('cancel', $scan);

        $scan = $scans->cancel($scan);

        return $this->success(new ScanResource($scan), 'Scan cancelled.');
    }

    public function retry(Request $request, Scan $scan, ScanService $scans): JsonResponse
    {
        $this->authorize('retry', $scan);

        $newScan = $scans->start(
            $scan->website,
            $request->user(),
            is_array($scan->modules) ? $scan->modules : [],
            'manual',
        );

        return $this->success(new ScanResource($newScan->load('website')), 'Scan queued.', 202);
    }

    public function findings(Request $request, Scan $scan): JsonResponse
    {
        $this->authorize('view', $scan);

        $perPage = min(100, max(1, $request->integer('per_page', 20)));

        $query = $scan->findings();

        if ($severity = $request->string('severity')->toString()) {
            $query->where('severity', $severity);
        }

        if ($category = $request->string('category')->toString()) {
            $query->where('category', $category);
        }

        if ($module = $request->string('module')->toString()) {
            $query->where('module', $module);
        }

        if ($search = trim($request->string('search')->toString())) {
            $query->where(fn ($query) => $query
                ->where('title', 'like', '%'.$search.'%')
                ->orWhere('description', 'like', '%'.$search.'%'));
        }

        $findings = $query
            ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END")
            ->orderBy('id')
            ->paginate($perPage);

        return $this->paginated($findings, FindingResource::class);
    }
}
