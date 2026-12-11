<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Website;
use App\Services\SafeHttpFetcher;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Mockery\MockInterface;
use Tests\TestCase;

class WebsiteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolePermissionSeeder::class, SubscriptionPlanSeeder::class]);
    }

    public function test_customer_can_add_a_website(): void
    {
        $user = User::factory()->customer()->create();
        Sanctum::actingAs($user);

        $this->mock(SafeHttpFetcher::class, function (MockInterface $mock): void {
            $mock->shouldReceive('validatePublicUrl')
                ->once()
                ->with('https://example.com')
                ->andReturn([
                    'scheme' => 'https',
                    'host' => 'example.com',
                    'port' => 443,
                    'path' => '/',
                    'query' => '',
                ]);
        });

        $this->postJson('/api/v1/websites', [
            'name' => 'Example',
            'url' => 'https://example.com',
            'authorization_confirmed' => true,
        ])->assertCreated()
            ->assertJsonPath('data.website.domain', 'example.com')
            ->assertJsonStructure(['data' => ['website', 'verification' => ['dns', 'http_file', 'meta_tag']]]);

        $this->assertDatabaseHas('websites', [
            'user_id' => $user->id,
            'domain' => 'example.com',
        ]);
    }

    public function test_free_plan_limits_website_count(): void
    {
        $user = User::factory()->customer()->create();
        Website::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/websites', [
            'name' => 'Second site',
            'url' => 'https://second.example.com',
            'authorization_confirmed' => true,
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'plan_limit_reached');
    }

    public function test_customer_can_view_own_website_but_not_another_users_website(): void
    {
        $user = User::factory()->customer()->create();
        $own = Website::factory()->create(['user_id' => $user->id]);
        $foreign = Website::factory()->create();
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/websites/{$own->id}")
            ->assertOk()
            ->assertJsonPath('data.website.id', $own->id);

        $this->getJson("/api/v1/websites/{$foreign->id}")->assertForbidden();
    }

    public function test_advanced_analytics_requires_business_plan(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/websites/{$website->id}/analytics")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'plan_required');
    }

    public function test_customer_can_update_and_delete_own_website(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->patchJson("/api/v1/websites/{$website->id}", ['name' => 'Renamed'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renamed');

        $this->deleteJson("/api/v1/websites/{$website->id}")->assertOk();

        $this->assertSoftDeleted('websites', ['id' => $website->id]);
    }
}
