<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Subscription\ChangeSubscriptionRequest;
use App\Http\Resources\SubscriptionPlanResource;
use App\Http\Resources\SubscriptionResource;
use App\Models\SubscriptionPlan;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubscriptionController extends Controller
{
    public function plans(): JsonResponse
    {
        $plans = SubscriptionPlan::query()
            ->where('is_active', true)
            ->where('is_public', true)
            ->orderBy('sort_order')
            ->get();

        return $this->success(SubscriptionPlanResource::collection($plans));
    }

    public function show(Request $request, SubscriptionService $subscriptions): JsonResponse
    {
        return $this->success($this->payload($request->user(), $subscriptions));
    }

    public function change(
        ChangeSubscriptionRequest $request,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $user = $request->user();
        $plan = SubscriptionPlan::where('slug', $request->string('plan_slug'))->where('is_active', true)->firstOrFail();

        $current = $subscriptions->activeSubscription($user);
        if ($current && $current->plan_id === $plan->id) {
            return $this->error('You are already subscribed to this plan.', 422, 'plan_unchanged');
        }

        $subscriptions->subscribe($user, $plan, 'manual');

        return $this->success($this->payload($user, $subscriptions), "Plan changed to {$plan->name}.");
    }

    public function cancel(Request $request, SubscriptionService $subscriptions): JsonResponse
    {
        $subscription = $subscriptions->cancel($request->user());

        if (! $subscription) {
            return $this->error('There is no active subscription to cancel.', 422, 'no_active_subscription');
        }

        $payload = $this->payload($request->user(), $subscriptions);
        $payload['subscription'] = new SubscriptionResource($subscription->load('plan'));

        return $this->success($payload, 'Subscription canceled.');
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(mixed $user, SubscriptionService $subscriptions): array
    {
        $summary = $subscriptions->summary($user);
        $subscription = $subscriptions->activeSubscription($user)?->load('plan');

        return [
            'plan' => new SubscriptionPlanResource($summary['plan']),
            'subscription' => $subscription ? new SubscriptionResource($subscription) : null,
            'usage' => $summary['usage'],
            'allowed_modules' => $summary['allowed_modules'],
            'features' => $summary['features'],
        ];
    }
}
