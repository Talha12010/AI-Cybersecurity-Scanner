<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\SubscriptionPlanResource;
use App\Models\SubscriptionPlan;
use App\Services\AuditLogger;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminPlanController extends Controller
{
    public const LIMIT_KEYS = [
        'max_websites',
        'max_scans_per_month',
        'max_scheduled_scans',
        'max_team_members',
        'max_concurrent_scans',
    ];

    public const FEATURE_KEYS = [
        'ai_remediation',
        'pdf_reports',
        'scheduled_scans',
        'advanced_analytics',
        'client_reports',
        'priority_support',
        'api_access',
        'custom_integrations',
    ];

    public function index(): JsonResponse
    {
        $plans = SubscriptionPlan::query()
            ->withCount('subscriptions')
            ->orderBy('sort_order')
            ->get();

        $items = SubscriptionPlanResource::collection($plans)->resolve();

        return $this->success($plans->map(fn (SubscriptionPlan $plan, int $index) => array_merge(
            $items[$index],
            ['subscribers_count' => $plan->subscriptions_count],
        ))->values());
    }

    public function update(Request $request, SubscriptionPlan $plan): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'description' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'price_monthly' => ['sometimes', 'numeric', 'min:0'],
            'price_yearly' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'limits' => ['sometimes', 'array'],
            'features' => ['sometimes', 'array'],
            'is_active' => ['sometimes', 'boolean'],
            'is_public' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
        ]);

        if (isset($validated['limits'])) {
            $unknown = array_diff(array_keys($validated['limits']), array_merge(self::LIMIT_KEYS, ['modules']));
            if ($unknown !== []) {
                return $this->error('Unknown limit keys: '.implode(', ', $unknown).'.', 422, 'invalid_limits');
            }

            foreach (array_intersect(array_keys($validated['limits']), self::LIMIT_KEYS) as $key) {
                if (! is_int($validated['limits'][$key]) || $validated['limits'][$key] < -1) {
                    return $this->error("The {$key} limit must be an integer greater than or equal to -1.", 422, 'invalid_limits');
                }
            }

            if (isset($validated['limits']['modules'])) {
                if (! is_array($validated['limits']['modules'])) {
                    return $this->error('The modules limit must be an array of module keys.', 422, 'invalid_limits');
                }

                $unknownModules = array_diff($validated['limits']['modules'], SubscriptionService::ALL_MODULES);
                if ($unknownModules !== []) {
                    return $this->error('Unknown modules: '.implode(', ', $unknownModules).'.', 422, 'invalid_limits');
                }
            }

            $validated['limits'] = array_merge($plan->limits ?? [], $validated['limits']);
        }

        if (isset($validated['features'])) {
            $unknown = array_diff(array_keys($validated['features']), self::FEATURE_KEYS);
            if ($unknown !== []) {
                return $this->error('Unknown feature keys: '.implode(', ', $unknown).'.', 422, 'invalid_features');
            }

            $validated['features'] = array_merge($plan->features ?? [], $validated['features']);
        }

        $plan->update($validated);

        AuditLogger::record('admin.plan_updated', $plan, "Plan {$plan->name} updated by administrator", [
            'changed' => array_keys($validated),
        ], $request->user());

        $plan->loadCount('subscriptions');
        $payload = (new SubscriptionPlanResource($plan))->resolve();
        $payload['subscribers_count'] = $plan->subscriptions_count;

        return $this->success($payload, 'Plan updated.');
    }
}
