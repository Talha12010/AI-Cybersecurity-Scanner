<?php

namespace Tests\Feature;

use App\Models\Scan;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Models\Website;
use App\Services\AuditLogger;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminTest extends TestCase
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

    public function test_non_admin_cannot_access_admin_endpoints(): void
    {
        Sanctum::actingAs(User::factory()->customer()->create());

        $this->getJson('/api/v1/admin/stats')->assertForbidden();
    }

    public function test_admin_can_view_platform_stats(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/stats')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => [
                    'users' => ['total', 'active', 'new_last_30_days'],
                    'websites' => ['total', 'verified'],
                    'scans' => ['total', 'today', 'running'],
                    'vulnerabilities',
                    'revenue',
                    'system' => ['scanner', 'queue_jobs', 'failed_jobs'],
                ],
            ]);
    }

    public function test_admin_can_suspend_a_user_and_revoke_tokens(): void
    {
        $admin = User::factory()->admin()->create();
        $target = User::factory()->customer()->create();
        $target->createToken('test-token');
        Sanctum::actingAs($admin);

        $this->patchJson("/api/v1/admin/users/{$target->id}", ['status' => 'suspended'])
            ->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->assertSame('suspended', $target->fresh()->status);
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_admin_cannot_demote_the_last_super_admin(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $this->patchJson("/api/v1/admin/users/{$admin->id}", ['role' => 'customer'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'cannot_demote_self');
    }

    public function test_admin_can_update_system_settings(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $this->putJson('/api/v1/admin/settings', [
            'settings' => ['platform_name' => 'Sentinel Test'],
        ])->assertOk();

        $this->assertDatabaseHas('system_settings', [
            'key' => 'platform_name',
            'value' => 'Sentinel Test',
        ]);
    }

    public function test_admin_can_list_audit_logs(): void
    {
        $admin = User::factory()->admin()->create();
        AuditLogger::record('test.action', null, 'Test audit entry', [], $admin);
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/audit-logs')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1)
            ->assertJsonPath('data.items.0.action', 'test.action');
    }

    public function test_admin_can_list_all_websites(): void
    {
        $admin = User::factory()->admin()->create();
        $owner = User::factory()->customer()->create();
        Website::factory()->create(['user_id' => $owner->id, 'name' => 'Acme Portal']);
        Website::factory()->unverified()->create(['user_id' => $owner->id]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/websites')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 2)
            ->assertJsonStructure(['data' => ['items' => [['id', 'name', 'domain', 'owner', 'verified']]]]);

        $this->getJson('/api/v1/admin/websites?verification=verified')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1);

        $this->getJson('/api/v1/admin/websites?search=Acme')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1)
            ->assertJsonPath('data.items.0.name', 'Acme Portal');
    }

    public function test_admin_can_list_scanning_activity(): void
    {
        $admin = User::factory()->admin()->create();
        $owner = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $owner->id]);
        Scan::factory()->create(['website_id' => $website->id, 'user_id' => $owner->id, 'status' => 'completed']);
        Scan::factory()->create(['website_id' => $website->id, 'user_id' => $owner->id, 'status' => 'failed']);

        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/scans')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 2)
            ->assertJsonStructure(['data' => ['items' => [['id', 'status', 'website', 'user', 'findings_count']]]]);

        $this->getJson('/api/v1/admin/scans?status=failed')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 1)
            ->assertJsonPath('data.items.0.status', 'failed');
    }

    public function test_admin_can_update_subscription_plans(): void
    {
        $admin = User::factory()->admin()->create();
        $plan = SubscriptionPlan::where('slug', 'professional')->firstOrFail();
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/plans')
            ->assertOk()
            ->assertJsonCount(4, 'data');

        $this->putJson("/api/v1/admin/plans/{$plan->id}", [
            'price_monthly' => 59,
            'limits' => ['max_websites' => 10],
            'features' => ['api_access' => true],
            'is_public' => true,
        ])->assertOk()
            ->assertJsonPath('data.price_monthly', 59)
            ->assertJsonPath('data.limits.max_websites', 10)
            ->assertJsonPath('data.features.api_access', true)
            ->assertJsonPath('data.limits.max_scans_per_month', 50);

        $this->assertDatabaseHas('audit_logs', ['action' => 'admin.plan_updated']);
    }

    public function test_admin_plan_update_rejects_unknown_keys(): void
    {
        $admin = User::factory()->admin()->create();
        $plan = SubscriptionPlan::where('slug', 'free')->firstOrFail();
        Sanctum::actingAs($admin);

        $this->putJson("/api/v1/admin/plans/{$plan->id}", [
            'limits' => ['unlimited_everything' => 1],
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'invalid_limits');
    }

    public function test_admin_can_toggle_scanning_modules(): void
    {
        $admin = User::factory()->admin()->create();
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/admin/modules')
            ->assertOk()
            ->assertJsonCount(6, 'data')
            ->assertJsonPath('data.0.key', 'ssl')
            ->assertJsonPath('data.0.enabled', true);

        $this->putJson('/api/v1/admin/modules', [
            'modules' => ['dependencies' => false, 'dns' => false],
        ])->assertOk();

        $enabled = collect($this->getJson('/api/v1/admin/modules')->json('data'))->pluck('enabled', 'key');
        $this->assertFalse($enabled['dependencies']);
        $this->assertFalse($enabled['dns']);
        $this->assertTrue($enabled['ssl']);

        $this->putJson('/api/v1/admin/modules', [
            'modules' => ['unknown_module' => true],
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'invalid_modules');
    }

    public function test_non_admin_cannot_manage_platform_resources(): void
    {
        $customer = User::factory()->customer()->create();
        $plan = SubscriptionPlan::where('slug', 'free')->firstOrFail();
        Sanctum::actingAs($customer);

        $this->getJson('/api/v1/admin/websites')->assertForbidden();
        $this->getJson('/api/v1/admin/scans')->assertForbidden();
        $this->getJson('/api/v1/admin/plans')->assertForbidden();
        $this->putJson("/api/v1/admin/plans/{$plan->id}", ['price_monthly' => 1])->assertForbidden();
        $this->getJson('/api/v1/admin/modules')->assertForbidden();
        $this->putJson('/api/v1/admin/modules', ['modules' => ['ssl' => false]])->assertForbidden();
    }
}
