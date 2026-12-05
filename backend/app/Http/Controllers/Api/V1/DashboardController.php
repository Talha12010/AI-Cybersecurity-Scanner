<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ScanResource;
use App\Http\Resources\SubscriptionPlanResource;
use App\Http\Resources\VulnerabilityResource;
use App\Http\Resources\WebsiteResource;
use App\Models\Scan;
use App\Models\Vulnerability;
use App\Models\Website;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request, SubscriptionService $subscriptions): JsonResponse
    {
        $user = $request->user();
        $websiteIds = Website::query()->accessibleTo($user)->pluck('id');

        $websitesQuery = Website::query()->accessibleTo($user);
        $averageScore = (clone $websitesQuery)->whereNotNull('current_score')->avg('current_score');

        $scansThisMonth = Scan::query()
            ->whereIn('website_id', $websiteIds)
            ->where('created_at', '>=', now()->startOfMonth())
            ->count();

        $openVulnerabilities = Vulnerability::query()
            ->whereIn('website_id', $websiteIds)
            ->whereIn('status', ['open', 'under_review', 'in_progress']);

        $severityRows = (clone $openVulnerabilities)
            ->selectRaw('severity, COUNT(*) as total')
            ->groupBy('severity')
            ->pluck('total', 'severity');

        $severityCounts = ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0, 'info' => 0];
        foreach ($severityRows as $severity => $total) {
            if (array_key_exists($severity, $severityCounts)) {
                $severityCounts[$severity] = (int) $total;
            }
        }

        $recentScans = Scan::query()
            ->whereIn('website_id', $websiteIds)
            ->with('website')
            ->latest('created_at')
            ->limit(8)
            ->get();

        $scoreTrend = Scan::query()
            ->whereIn('website_id', $websiteIds)
            ->where('status', 'completed')
            ->whereNotNull('overall_score')
            ->with('website')
            ->orderByDesc('finished_at')
            ->limit(12)
            ->get()
            ->reverse()
            ->values()
            ->map(fn (Scan $scan) => [
                'date' => $scan->finished_at?->toDateString(),
                'score' => $scan->overall_score,
                'grade' => $scan->grade,
                'website' => $scan->website?->domain,
            ]);

        $topWebsites = Website::query()
            ->accessibleTo($user)
            ->withCount([
                'vulnerabilities as high_risk_count' => fn ($query) => $query
                    ->whereIn('severity', ['critical', 'high'])
                    ->whereIn('status', ['open', 'under_review', 'in_progress']),
            ])
            ->orderByDesc('high_risk_count')
            ->orderByDesc('current_score')
            ->limit(5)
            ->get()
            ->filter(fn (Website $website) => $website->high_risk_count > 0)
            ->values();

        $highRiskVulnerabilities = (clone $openVulnerabilities)
            ->whereIn('severity', ['critical', 'high'])
            ->with('website')
            ->orderByRaw("CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END")
            ->latest('last_detected_at')
            ->limit(5)
            ->get();

        $plan = $subscriptions->plan($user);
        $summary = $subscriptions->summary($user);

        return $this->success([
            'stats' => [
                'websites' => $websiteIds->count(),
                'verified_websites' => (clone $websitesQuery)->whereNotNull('verified_at')->count(),
                'average_score' => $averageScore !== null ? round((float) $averageScore, 1) : null,
                'scans_this_month' => $scansThisMonth,
                'open_vulnerabilities' => array_sum($severityCounts),
                'critical_vulnerabilities' => $severityCounts['critical'],
                'high_vulnerabilities' => $severityCounts['high'],
                'unread_notifications' => $user->unreadNotifications()->count(),
            ],
            'severity_counts' => $severityCounts,
            'recent_scans' => ScanResource::collection($recentScans),
            'score_trend' => $scoreTrend,
            'top_websites' => WebsiteResource::collection($topWebsites),
            'high_risk_vulnerabilities' => VulnerabilityResource::collection($highRiskVulnerabilities),
            'plan' => new SubscriptionPlanResource($plan),
            'usage' => $summary['usage'],
            'allowed_modules' => $summary['allowed_modules'],
        ]);
    }
}
