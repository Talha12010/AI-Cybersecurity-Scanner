<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\WebsiteResource;
use App\Models\Website;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminWebsiteController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, $request->integer('per_page', 20)));

        $query = Website::query()
            ->with(['owner', 'latestScan'])
            ->withCount(['scans', 'vulnerabilities'])
            ->withCount([
                'vulnerabilities as open_vulnerabilities_count' => fn ($query) => $query
                    ->whereIn('status', ['open', 'under_review', 'in_progress']),
            ]);

        if ($search = trim($request->string('search')->toString())) {
            $query->where(function ($query) use ($search) {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('domain', 'like', "%{$search}%")
                    ->orWhere('url', 'like', "%{$search}%");
            });
        }

        if ($verification = $request->string('verification')->toString()) {
            if ($verification === 'verified') {
                $query->whereNotNull('verified_at');
            } elseif ($verification === 'pending') {
                $query->whereNull('verified_at');
            }
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        $websites = $query->latest('created_at')->paginate($perPage);

        return $this->paginated($websites, WebsiteResource::class);
    }

    public function show(Website $website): JsonResponse
    {
        $website->load(['owner', 'latestScan'])
            ->loadCount(['scans', 'vulnerabilities'])
            ->loadCount([
                'vulnerabilities as open_vulnerabilities_count' => fn ($query) => $query
                    ->whereIn('status', ['open', 'under_review', 'in_progress']),
            ]);

        return $this->success(new WebsiteResource($website));
    }
}
