<?php

namespace Tests\Feature;

use App\Models\User;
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
}
