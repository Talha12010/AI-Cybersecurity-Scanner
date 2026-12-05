<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\AiAnalysisResource;
use App\Models\Scan;
use App\Models\Vulnerability;
use App\Services\AiAnalysisService;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AiAnalysisController extends Controller
{
    public function analyzeScan(
        Request $request,
        Scan $scan,
        AiAnalysisService $ai,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $this->authorize('view', $scan);

        if (! $subscriptions->canUseAiRemediation($request->user())) {
            return $this->error('AI analysis is available on the Professional plan and above.', 403, 'plan_required');
        }

        $validated = $request->validate([
            'type' => ['nullable', 'string', Rule::in([
                AiAnalysisService::TYPE_SCAN_SUMMARY,
                AiAnalysisService::TYPE_REMEDIATION_PLAN,
            ])],
        ]);

        $record = $ai->analyzeScan(
            $scan,
            $request->user(),
            $validated['type'] ?? AiAnalysisService::TYPE_SCAN_SUMMARY,
        );

        return $this->success(new AiAnalysisResource($record), 'AI analysis generated.', 201);
    }

    public function scanAnalyses(Request $request, Scan $scan): JsonResponse
    {
        $this->authorize('view', $scan);

        $records = $scan->aiAnalyses()
            ->where('type', '!=', AiAnalysisService::TYPE_VULNERABILITY_EXPLANATION)
            ->latest('id')
            ->limit(10)
            ->get();

        return $this->success(AiAnalysisResource::collection($records));
    }

    public function analyzeVulnerability(
        Request $request,
        Vulnerability $vulnerability,
        AiAnalysisService $ai,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $this->authorize('view', $vulnerability);

        if (! $subscriptions->canUseAiRemediation($request->user())) {
            return $this->error('AI analysis is available on the Professional plan and above.', 403, 'plan_required');
        }

        $record = $ai->explainVulnerability($vulnerability, $request->user());

        return $this->success(new AiAnalysisResource($record), 'AI analysis generated.', 201);
    }

    public function vulnerabilityAnalyses(Request $request, Vulnerability $vulnerability): JsonResponse
    {
        $this->authorize('view', $vulnerability);

        $records = $vulnerability->aiAnalyses()->latest('id')->limit(10)->get();

        return $this->success(AiAnalysisResource::collection($records));
    }
}
