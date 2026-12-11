<?php

namespace Tests\Feature;

use App\Jobs\RunScanJob;
use App\Models\Scan;
use App\Models\ScanFinding;
use App\Models\ScanModule;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Models\Website;
use App\Services\SubscriptionService;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SubscriptionPlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ScanTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolePermissionSeeder::class, SubscriptionPlanSeeder::class]);
    }

    public function test_customer_can_queue_a_scan(): void
    {
        Queue::fake();

        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/scans', [
            'website_id' => $website->id,
            'modules' => ['headers'],
        ])->assertStatus(202)
            ->assertJsonPath('data.status', 'queued');

        $this->assertDatabaseHas('scans', [
            'website_id' => $website->id,
            'user_id' => $user->id,
            'status' => 'queued',
        ]);

        Queue::assertPushed(RunScanJob::class);
    }

    public function test_scan_cannot_start_for_unverified_website(): void
    {
        Queue::fake();

        $user = User::factory()->customer()->create();
        $website = Website::factory()->unverified()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/scans', ['website_id' => $website->id])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'validation_failed');

        Queue::assertNothingPushed();
    }

    public function test_scanner_callback_completes_scan_and_stores_findings(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
            'status' => 'queued',
            'progress' => 0,
            'started_at' => null,
            'finished_at' => null,
            'overall_score' => null,
            'grade' => null,
            'category_scores' => null,
            'severity_counts' => null,
        ]);

        $result = [
            'started_at' => now()->subMinute()->toIso8601String(),
            'finished_at' => now()->toIso8601String(),
            'duration_ms' => 60000,
            'modules' => [[
                'id' => 'headers',
                'name' => 'Security Headers',
                'category' => 'headers',
                'status' => 'completed',
                'findings' => [[
                    'title' => 'Missing HSTS header',
                    'severity' => 'high',
                    'confidence' => 1,
                    'description' => 'The Strict-Transport-Security header is missing.',
                    'remediation' => 'Add a Strict-Transport-Security header.',
                ]],
            ]],
            'findings' => [[
                'title' => 'Missing HSTS header',
                'category' => 'headers',
                'module' => 'headers',
                'severity' => 'high',
                'confidence' => 1,
                'description' => 'The Strict-Transport-Security header is missing.',
                'remediation' => 'Add a Strict-Transport-Security header.',
                'affected_url' => 'https://example.com/',
            ]],
            'metadata' => [
                'requests_made' => 12,
                'modules_run' => ['headers'],
                'scanner_version' => '1.0.0',
            ],
        ];

        $this->withHeader('X-Scanner-Token', (string) config('services.scanner.callback_token'))
            ->postJson('/api/v1/internal/scanner/callback', [
                'scan_id' => $scan->id,
                'status' => 'completed',
                'progress' => 100,
                'result' => $result,
            ])->assertOk()
            ->assertJsonPath('data.status', 'completed');

        $scan->refresh();

        $this->assertSame('completed', $scan->status);
        $this->assertNotNull($scan->overall_score);
        $this->assertNotNull($scan->grade);
        $this->assertNotNull($website->fresh()->current_score);
        $this->assertDatabaseCount('scan_findings', 1);
        $this->assertDatabaseCount('vulnerabilities', 1);
        $this->assertDatabaseHas('vulnerabilities', [
            'website_id' => $website->id,
            'title' => 'Missing HSTS header',
            'severity' => 'high',
        ]);
        $this->assertGreaterThanOrEqual(1, $user->notifications()->count());
    }

    public function test_scanner_callback_rejects_invalid_token(): void
    {
        $scan = Scan::factory()->create();

        $this->withHeader('X-Scanner-Token', 'invalid-token')
            ->postJson('/api/v1/internal/scanner/callback', [
                'scan_id' => $scan->id,
                'status' => 'running',
                'progress' => 50,
            ])->assertUnauthorized()
            ->assertJsonPath('error.code', 'invalid_scanner_token');
    }

    public function test_scan_can_be_cancelled(): void
    {
        Queue::fake();
        Http::fake();

        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
            'status' => 'queued',
        ]);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/scans/{$scan->id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');
    }

    public function test_csv_report_can_be_generated_and_downloaded(): void
    {
        Storage::fake('local');

        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
        ]);
        ScanFinding::create([
            'scan_id' => $scan->id,
            'fingerprint' => hash('sha256', 'test-finding'),
            'title' => 'Test finding',
            'category' => 'headers',
            'module' => 'headers',
            'severity' => 'medium',
            'confidence' => 0.9,
            'description' => 'A test finding.',
            'remediation' => 'Fix it.',
            'references' => [],
        ]);
        Sanctum::actingAs($user);

        $response = $this->postJson("/api/v1/scans/{$scan->id}/reports", ['format' => 'csv'])
            ->assertCreated()
            ->assertJsonPath('data.type', 'csv')
            ->assertJsonPath('data.status', 'completed');

        $reportId = $response->json('data.id');
        $path = $response->json('data.file_path');

        Storage::disk('local')->assertExists($path);

        $this->get("/api/v1/reports/{$reportId}/download")->assertOk();
    }

    public function test_pdf_report_requires_a_paid_plan(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
        ]);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/scans/{$scan->id}/reports", ['format' => 'pdf'])
            ->assertForbidden()
            ->assertJsonPath('error.code', 'plan_required');
    }

    public function test_customer_can_pause_and_resume_a_queued_scan(): void
    {
        Queue::fake();

        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
            'status' => 'queued',
            'progress' => 0,
            'started_at' => null,
            'finished_at' => null,
        ]);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/scans/{$scan->id}/pause")
            ->assertOk()
            ->assertJsonPath('data.status', 'paused');

        $this->assertDatabaseHas('scans', ['id' => $scan->id, 'status' => 'paused']);

        $this->postJson("/api/v1/scans/{$scan->id}/resume")
            ->assertOk()
            ->assertJsonPath('data.status', 'queued');

        Queue::assertPushed(RunScanJob::class, fn (RunScanJob $job) => $job->scan->id === $scan->id);
    }

    public function test_completed_scan_cannot_be_paused(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
        ]);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/scans/{$scan->id}/pause")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'validation_failed')
            ->assertJsonPath('error.details.scan.0', 'Only queued scans can be paused.');
    }

    public function test_paused_scan_blocks_new_scans_for_the_same_website(): void
    {
        Queue::fake();

        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
            'status' => 'paused',
        ]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/scans', [
            'website_id' => $website->id,
            'modules' => ['headers'],
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'validation_failed')
            ->assertJsonStructure(['error' => ['details' => ['website']]]);
    }

    public function test_scan_detail_exposes_module_results(): void
    {
        $user = User::factory()->customer()->create();
        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
            'modules' => ['ssl', 'headers'],
        ]);

        ScanModule::create([
            'scan_id' => $scan->id,
            'module' => 'ssl',
            'name' => 'TLS / SSL',
            'category' => 'transport',
            'status' => 'completed',
            'score' => 91.5,
        ]);

        Sanctum::actingAs($user);

        $this->getJson("/api/v1/scans/{$scan->id}")
            ->assertOk()
            ->assertJsonPath('data.modules.0.module', 'ssl')
            ->assertJsonPath('data.modules.0.status', 'completed')
            ->assertJsonPath('data.modules.0.score', 91.5);
    }

    public function test_plan_concurrent_scan_limit_is_enforced(): void
    {
        Queue::fake();

        $user = User::factory()->customer()->create();
        $plan = SubscriptionPlan::where('slug', 'professional')->firstOrFail();
        app(SubscriptionService::class)->subscribe($user, $plan);

        $first = Website::factory()->create(['user_id' => $user->id]);
        $second = Website::factory()->create(['user_id' => $user->id]);
        $third = Website::factory()->create(['user_id' => $user->id]);

        Sanctum::actingAs($user);

        $this->postJson('/api/v1/scans', ['website_id' => $first->id, 'modules' => ['headers']])
            ->assertStatus(202);
        $this->postJson('/api/v1/scans', ['website_id' => $second->id, 'modules' => ['headers']])
            ->assertStatus(202);

        $this->postJson('/api/v1/scans', ['website_id' => $third->id, 'modules' => ['headers']])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'validation_failed');

        Queue::assertPushed(RunScanJob::class, 2);
    }

    public function test_pdf_report_is_generated_for_professional_plan(): void
    {
        Storage::fake('local');

        $user = User::factory()->customer()->create();
        $plan = SubscriptionPlan::where('slug', 'professional')->firstOrFail();
        app(SubscriptionService::class)->subscribe($user, $plan);

        $website = Website::factory()->create(['user_id' => $user->id]);
        $scan = Scan::factory()->create([
            'user_id' => $user->id,
            'website_id' => $website->id,
        ]);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/scans/{$scan->id}/reports", ['format' => 'pdf'])
            ->assertCreated()
            ->assertJsonPath('data.type', 'pdf')
            ->assertJsonPath('data.status', 'completed');
    }
}
