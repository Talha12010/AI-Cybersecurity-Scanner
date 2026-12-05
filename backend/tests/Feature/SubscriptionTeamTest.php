<?php

namespace Tests\Feature;

use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Models\Website;
use App\Services\SubscriptionService;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SubscriptionTeamTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            RolePermissionSeeder::class,
            SubscriptionPlanSeeder::class,
            SystemSettingSeeder::class,
        ]);
    }

    public function test_public_plans_are_listed(): void
    {
        $this->getJson('/api/v1/plans')
            ->assertOk()
            ->assertJsonCount(4, 'data');
    }

    public function test_customer_can_change_plan(): void
    {
        $user = User::factory()->customer()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/subscription/change', ['plan_slug' => 'professional'])
            ->assertOk()
            ->assertJsonPath('data.plan.slug', 'professional')
            ->assertJsonPath('data.subscription.status', 'active');
    }

    public function test_customer_can_cancel_subscription(): void
    {
        $user = User::factory()->customer()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/subscription/cancel')
            ->assertOk()
            ->assertJsonPath('data.subscription.status', 'canceled');
    }

    public function test_free_plan_cannot_invite_team_members(): void
    {
        $user = User::factory()->customer()->create();
        $invitee = User::factory()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/team', [
            'email' => $invitee->email,
            'role' => 'member',
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'plan_limit_reached');
    }

    public function test_business_user_can_manage_team_members(): void
    {
        $user = User::factory()->customer()->create();
        $this->subscribe($user, 'business');

        $invitee = User::factory()->create();
        Sanctum::actingAs($user);

        $response = $this->postJson('/api/v1/team', [
            'email' => $invitee->email,
            'role' => 'member',
        ])->assertCreated()
            ->assertJsonPath('data.user.email', $invitee->email);

        $memberId = $response->json('data.id');

        $this->assertDatabaseHas('team_members', [
            'owner_id' => $user->id,
            'user_id' => $invitee->id,
            'role' => 'member',
        ]);
        $this->assertGreaterThanOrEqual(1, $invitee->notifications()->count());

        $this->patchJson("/api/v1/team/{$memberId}", ['role' => 'admin'])
            ->assertOk()
            ->assertJsonPath('data.role', 'admin');

        $this->deleteJson("/api/v1/team/{$memberId}")->assertOk();
        $this->assertDatabaseCount('team_members', 0);
    }

    public function test_invited_user_can_manage_notifications(): void
    {
        $user = User::factory()->customer()->create();
        $this->subscribe($user, 'business');
        $invitee = User::factory()->create();

        Sanctum::actingAs($user);
        $this->postJson('/api/v1/team', [
            'email' => $invitee->email,
            'role' => 'member',
        ])->assertCreated();

        Sanctum::actingAs($invitee);

        $notificationId = $this->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1)
            ->json('data.items.0.id');

        $this->postJson("/api/v1/notifications/{$notificationId}/read")->assertOk();
        $this->getJson('/api/v1/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('data.count', 0);
    }

    public function test_business_user_can_schedule_a_scan(): void
    {
        Queue::fake();

        $user = User::factory()->customer()->create();
        $this->subscribe($user, 'business');
        $website = Website::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/scheduled-scans', [
            'website_id' => $website->id,
            'frequency' => 'weekly',
            'modules' => ['headers'],
        ])->assertCreated()
            ->assertJsonPath('data.frequency', 'weekly')
            ->assertJsonPath('data.is_active', true);

        $this->assertDatabaseCount('scheduled_scans', 1);
    }

    public function test_free_plan_cannot_schedule_scans(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/scheduled-scans', [
            'website_id' => $website->id,
            'frequency' => 'weekly',
        ])->assertForbidden()
            ->assertJsonPath('error.code', 'plan_required');
    }

    private function subscribe(User $user, string $planSlug): void
    {
        $plan = SubscriptionPlan::where('slug', $planSlug)->firstOrFail();
        app(SubscriptionService::class)->subscribe($user, $plan);
    }
}
