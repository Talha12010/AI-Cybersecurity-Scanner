<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\AdminScanResource;
use App\Http\Resources\ScanDetailResource;
use App\Models\Scan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminScanController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, $request->integer('per_page', 20)));

        $query = Scan::query()
            ->with(['website.owner', 'user'])
            ->withCount('findings');

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        if ($websiteId = $request->integer('website_id')) {
            $query->where('website_id', $websiteId);
        }

        if ($userId = $request->integer('user_id')) {
            $query->where('user_id', $userId);
        }

        if ($triggeredBy = $request->string('triggered_by')->toString()) {
            $query->where('triggered_by', $triggeredBy);
        }

        if ($search = trim($request->string('search')->toString())) {
            $query->whereHas('website', function ($query) use ($search) {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('domain', 'like', "%{$search}%");
            });
        }

        $scans = $query->latest('created_at')->paginate($perPage);

        return $this->paginated($scans, AdminScanResource::class);
    }

    public function show(Scan $scan): JsonResponse
    {
        $scan->load(['website.owner', 'user', 'scanModules', 'reports']);
        $scan->load(['findings' => fn ($query) => $query
            ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END")
            ->orderBy('id')]);

        return $this->success(new ScanDetailResource($scan));
    }
}
