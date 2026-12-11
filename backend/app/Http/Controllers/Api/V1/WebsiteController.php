<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Website\StoreWebsiteRequest;
use App\Http\Requests\Api\V1\Website\UpdateWebsiteRequest;
use App\Http\Requests\Api\V1\Website\VerifyWebsiteRequest;
use App\Http\Resources\ScanResource;
use App\Http\Resources\VulnerabilityResource;
use App\Http\Resources\WebsiteResource;
use App\Models\Scan;
use App\Models\Vulnerability;
use App\Models\Website;
use App\Services\AuditLogger;
use App\Services\SafeHttpFetcher;
use App\Services\SubscriptionService;
use App\Services\WebsiteVerificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use RuntimeException;

class WebsiteController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 12)));

        $query = Website::query()
            ->accessibleTo($request->user())
            ->with(['latestScan', 'owner'])
            ->withCount([
                'scans',
                'vulnerabilities as open_vulnerabilities_count' => fn ($query) => $query
                    ->whereIn('status', ['open', 'under_review', 'in_progress']),
            ]);

        if ($search = trim($request->string('search')->toString())) {
            $query->where(fn ($query) => $query
                ->where('name', 'like', '%'.$search.'%')
                ->orWhere('domain', 'like', '%'.$search.'%'));
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        $websites = $query->orderByDesc('created_at')->paginate($perPage);

        return $this->paginated($websites, WebsiteResource::class);
    }

    public function store(
        StoreWebsiteRequest $request,
        SubscriptionService $subscriptions,
        SafeHttpFetcher $fetcher,
    ): JsonResponse {
        $user = $request->user();
        $this->authorize('create', Website::class);

        $limit = $subscriptions->canCreateWebsite($user);
        if (! $limit['allowed']) {
            return $this->error($limit['message'], 422, 'plan_limit_reached', $limit);
        }

        try {
            $parts = $fetcher->validatePublicUrl($request->string('url')->toString());
        } catch (RuntimeException $exception) {
            return $this->error($exception->getMessage(), 422, 'invalid_url');
        }

        $domain = $parts['host'];

        if (Website::withTrashed()->where('user_id', $user->id)->where('domain', $domain)->exists()) {
            return $this->error('You have already added this website.', 422, 'website_exists');
        }

        $website = Website::create([
            'user_id' => $user->id,
            'name' => $request->string('name')->toString(),
            'domain' => $domain,
            'url' => $parts['scheme'].'://'.$domain,
            'description' => $request->input('description'),
            'verification_token' => Str::random(40),
            'status' => 'pending',
            'authorization_confirmed_at' => now(),
            'meta' => ['added_ip' => $request->ip()],
        ]);

        AuditLogger::record('website.created', $website, 'Website added', [
            'domain' => $domain,
        ], $user);

        return $this->success([
            'website' => new WebsiteResource($website),
            'verification' => $website->verificationInstructions(),
        ], 'Website added. Verify ownership to start scanning.', 201);
    }

    public function show(Request $request, Website $website): JsonResponse
    {
        $this->authorize('view', $website);

        $website->load([
            'owner',
            'latestScan',
            'verifications' => fn ($query) => $query->latest('checked_at')->limit(5),
            'scans' => fn ($query) => $query->latest('created_at')->limit(5),
        ]);
        $website->loadCount([
            'scans',
            'vulnerabilities as open_vulnerabilities_count' => fn ($query) => $query
                ->whereIn('status', ['open', 'under_review', 'in_progress']),
        ]);

        return $this->success([
            'website' => new WebsiteResource($website),
            'verification' => $website->isVerified() ? null : $website->verificationInstructions(),
            'recent_scans' => ScanResource::collection($website->scans),
        ]);
    }

    public function update(UpdateWebsiteRequest $request, Website $website): JsonResponse
    {
        $this->authorize('update', $website);

        $website->update($request->validated());

        AuditLogger::record('website.updated', $website, 'Website updated', [], $request->user());

        return $this->success(new WebsiteResource($website), 'Website updated.');
    }

    public function destroy(Request $request, Website $website): JsonResponse
    {
        $this->authorize('delete', $website);

        $website->delete();

        AuditLogger::record('website.deleted', $website, 'Website deleted', [], $request->user());

        return $this->success(null, 'Website deleted.');
    }

    public function verification(Request $request, Website $website): JsonResponse
    {
        $this->authorize('view', $website);

        $website->load(['verifications' => fn ($query) => $query->latest('checked_at')->limit(10)]);

        return $this->success([
            'website' => new WebsiteResource($website),
            'verified' => $website->isVerified(),
            'verification' => $website->verificationInstructions(),
            'attempts' => $website->verifications->map(fn ($attempt) => [
                'id' => $attempt->id,
                'method' => $attempt->method,
                'status' => $attempt->status,
                'details' => $attempt->details,
                'checked_at' => $attempt->checked_at,
            ]),
        ]);
    }

    public function verify(
        VerifyWebsiteRequest $request,
        Website $website,
        WebsiteVerificationService $verification,
    ): JsonResponse {
        $this->authorize('verify', $website);

        $result = $verification->verify(
            $website,
            $request->string('method')->toString(),
            $request->user(),
        );

        return $this->success([
            'result' => $result,
            'website' => new WebsiteResource($website->fresh()),
        ], $result['message'], $result['verified'] ? 200 : 422);
    }

    public function analytics(Request $request, Website $website, SubscriptionService $subscriptions): JsonResponse
    {
        $this->authorize('view', $website);

        if (! $subscriptions->canUseAdvancedAnalytics($request->user())) {
            return $this->error('Advanced analytics are available on the Business plan and above.', 403, 'plan_required');
        }

        $scans = Scan::query()
            ->where('website_id', $website->id)
            ->where('status', 'completed')
            ->orderBy('finished_at')
            ->limit(30)
            ->get(['id', 'overall_score', 'grade', 'severity_counts', 'finished_at']);

        $categoryCounts = Vulnerability::query()
            ->where('website_id', $website->id)
            ->whereIn('status', ['open', 'under_review', 'in_progress'])
            ->selectRaw('category, COUNT(*) as total')
            ->groupBy('category')
            ->pluck('total', 'category');

        $openVulnerabilities = Vulnerability::query()
            ->where('website_id', $website->id)
            ->whereIn('status', ['open', 'under_review', 'in_progress'])
            ->with('website')
            ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END")
            ->latest('last_detected_at')
            ->limit(10)
            ->get();

        return $this->success([
            'website' => new WebsiteResource($website),
            'score_history' => $scans->map(fn (Scan $scan) => [
                'scan_id' => $scan->id,
                'score' => $scan->overall_score,
                'grade' => $scan->grade,
                'date' => $scan->finished_at?->toDateString(),
                'severity_counts' => $scan->severity_counts,
            ]),
            'category_counts' => $categoryCounts,
            'open_vulnerabilities' => VulnerabilityResource::collection($openVulnerabilities),
        ]);
    }
}
