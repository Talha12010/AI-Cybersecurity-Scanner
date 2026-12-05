<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\ScanResource;
use App\Http\Resources\UserResource;
use App\Models\Scan;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Vulnerability;
use App\Models\Website;
use App\Services\ScannerClient;
use App\Services\ScannerException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class AdminStatsController extends Controller
{
    public function index(ScannerClient $scanner): JsonResponse
    {
        $scannerStatus = 'unavailable';
        try {
            $scanner->health();
            $scannerStatus = 'ok';
        } catch (ScannerException) {
            $scannerStatus = 'unavailable';
        }

        $severity = Vulnerability::query()
            ->whereIn('status', ['open', 'under_review', 'in_progress'])
            ->selectRaw('severity, count(*) as total')
            ->groupBy('severity')
            ->pluck('total', 'severity');

        $monthlyRevenue = Subscription::query()
            ->whereIn('status', ['active', 'trialing'])
            ->with('plan')
            ->get()
            ->sum(fn (Subscription $subscription) => $subscription->plan?->price_monthly ?? 0);

        return $this->success([
            'users' => [
                'total' => User::count(),
                'active' => User::where('status', 'active')->count(),
                'new_last_30_days' => User::where('created_at', '>=', now()->subDays(30))->count(),
            ],
            'websites' => [
                'total' => Website::count(),
                'verified' => Website::where('verification_status', 'verified')->count(),
            ],
            'scans' => [
                'total' => Scan::count(),
                'today' => Scan::whereDate('created_at', today())->count(),
                'running' => Scan::whereIn('status', ['queued', 'running'])->count(),
            ],
            'average_security_score' => round((float) Website::whereNotNull('current_score')->avg('current_score'), 1),
            'vulnerabilities' => [
                'open' => (int) $severity->sum(),
                'critical' => (int) ($severity['critical'] ?? 0),
                'high' => (int) ($severity['high'] ?? 0),
                'medium' => (int) ($severity['medium'] ?? 0),
                'low' => (int) ($severity['low'] ?? 0),
                'info' => (int) ($severity['info'] ?? 0),
            ],
            'revenue' => [
                'monthly_recurring' => round((float) $monthlyRevenue, 2),
                'currency' => 'USD',
            ],
            'system' => [
                'scanner' => $scannerStatus,
                'queue_jobs' => DB::table('jobs')->count(),
                'failed_jobs' => DB::table('failed_jobs')->count(),
            ],
            'recent_users' => UserResource::collection(
                User::query()->with('roles')->latest('created_at')->limit(5)->get()
            ),
            'recent_scans' => ScanResource::collection(
                Scan::query()->with('website')->latest('created_at')->limit(8)->get()
            ),
        ]);
    }
}
