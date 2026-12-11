<?php

namespace App\Services;

use App\Contracts\AiProvider;
use App\Models\AiAnalysisRecord;
use App\Models\Scan;
use App\Models\User;
use App\Models\Vulnerability;
use App\Services\Ai\RuleBasedProvider;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class AiAnalysisService
{
    public const TYPE_SCAN_SUMMARY = 'scan_summary';

    public const TYPE_REMEDIATION_PLAN = 'remediation_plan';

    public const TYPE_VULNERABILITY_EXPLANATION = 'vulnerability_explanation';

    public function __construct(
        private readonly AiProvider $provider,
    ) {}

    public function analyzeScan(Scan $scan, User $user, string $type = self::TYPE_SCAN_SUMMARY): AiAnalysisRecord
    {
        $scan->loadMissing('website', 'findings', 'scanModules');
        $knownCves = $scan->findings
            ->pluck('cve_id')
            ->filter()
            ->map(fn ($cve) => strtoupper((string) $cve))
            ->unique()
            ->values()
            ->all();

        $context = $this->scanContext($scan);
        $record = $this->run(
            analysisType: $type,
            context: $context,
            knownCves: $knownCves,
            user: $user,
            websiteId: $scan->website_id,
            scanId: $scan->id,
        );

        AuditLogger::record('ai.analysis_generated', $record, 'AI scan analysis generated', [
            'type' => $type,
            'provider' => $record->provider,
            'scan_id' => $scan->id,
        ], $user);

        return $record;
    }

    public function explainVulnerability(Vulnerability $vulnerability, User $user): AiAnalysisRecord
    {
        $vulnerability->loadMissing('website');
        $knownCves = $vulnerability->cve_id ? [strtoupper($vulnerability->cve_id)] : [];

        $context = [
            'website' => [
                'domain' => $vulnerability->website?->domain,
                'url' => $vulnerability->website?->url,
            ],
            'vulnerability' => [
                'title' => $vulnerability->title,
                'category' => $vulnerability->category,
                'severity' => $vulnerability->severity,
                'confidence' => $vulnerability->confidence,
                'description' => $vulnerability->description,
                'impact' => $vulnerability->impact,
                'evidence' => $vulnerability->evidence,
                'affected_url' => $vulnerability->affected_url,
                'remediation' => $vulnerability->remediation,
                'references' => $vulnerability->references,
                'cve_id' => $vulnerability->cve_id,
                'cvss_score' => $vulnerability->cvss_score,
                'package' => $vulnerability->package,
                'detected_version' => $vulnerability->detected_version,
                'fixed_version' => $vulnerability->fixed_version,
                'status' => $vulnerability->status,
            ],
        ];

        $record = $this->run(
            analysisType: self::TYPE_VULNERABILITY_EXPLANATION,
            context: $context,
            knownCves: $knownCves,
            user: $user,
            websiteId: $vulnerability->website_id,
            vulnerabilityId: $vulnerability->id,
        );

        AuditLogger::record('ai.analysis_generated', $record, 'AI vulnerability analysis generated', [
            'type' => self::TYPE_VULNERABILITY_EXPLANATION,
            'provider' => $record->provider,
            'vulnerability_id' => $vulnerability->id,
        ], $user);

        return $record;
    }

    /**
     * @param  array<string, mixed>  $context
     * @param  array<int, string>  $knownCves
     */
    private function run(
        string $analysisType,
        array $context,
        array $knownCves,
        User $user,
        ?int $websiteId,
        ?int $scanId = null,
        ?int $vulnerabilityId = null,
    ): AiAnalysisRecord {
        $providerName = $this->provider->name();
        $model = $this->provider->model();
        $error = null;

        try {
            $output = $this->provider->analyze($analysisType, $context);
        } catch (Throwable $exception) {
            Log::warning('AI analysis failed, falling back to rule-based analysis', [
                'provider' => $providerName,
                'type' => $analysisType,
                'error' => $exception->getMessage(),
            ]);

            $fallback = new RuleBasedProvider;
            $output = $fallback->analyze($analysisType, $context);
            $providerName = $fallback->name();
            $model = null;
            $error = 'The configured AI provider was unavailable; a rule-based analysis was used instead.';
        }

        $normalized = $this->normalizeOutput($output, $knownCves);
        if ($normalized['summary'] === '') {
            $fallback = new RuleBasedProvider;
            $normalized = $this->normalizeOutput($fallback->analyze($analysisType, $context), $knownCves);
            $providerName = $fallback->name();
            $model = null;
            $error ??= 'The AI response was incomplete; a rule-based analysis was used instead.';
        }

        return AiAnalysisRecord::create([
            'user_id' => $user->id,
            'website_id' => $websiteId,
            'scan_id' => $scanId,
            'vulnerability_id' => $vulnerabilityId,
            'type' => $analysisType,
            'provider' => $providerName,
            'model' => $model,
            'input' => [
                'analysis_type' => $analysisType,
                'website' => $context['website'] ?? null,
                'finding_count' => count($context['findings'] ?? []),
            ],
            'output' => $normalized,
            'status' => 'completed',
            'error' => $error,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function scanContext(Scan $scan): array
    {
        $rank = ['critical' => 0, 'high' => 1, 'medium' => 2, 'low' => 3, 'info' => 4];

        $findings = $scan->findings
            ->sortBy(fn ($finding) => $rank[$finding->severity] ?? 5)
            ->take(40)
            ->map(fn ($finding) => [
                'title' => $finding->title,
                'severity' => $finding->severity,
                'category' => $finding->category,
                'confidence' => $finding->confidence,
                'description' => $finding->description,
                'impact' => $finding->impact,
                'affected_url' => $finding->affected_url,
                'remediation' => $finding->remediation,
                'cve_id' => $finding->cve_id,
                'cvss_score' => $finding->cvss_score,
                'package' => $finding->package,
                'detected_version' => $finding->detected_version,
                'fixed_version' => $finding->fixed_version,
                'references' => $finding->references,
            ])
            ->values()
            ->all();

        return [
            'website' => [
                'name' => $scan->website?->name,
                'domain' => $scan->website?->domain,
                'url' => $scan->website?->url,
            ],
            'score' => $scan->overall_score,
            'grade' => $scan->grade,
            'previous_score' => $scan->previous_score,
            'severity_counts' => $scan->severity_counts,
            'categories' => $scan->category_scores,
            'findings' => $findings,
            'modules' => $scan->scanModules->map(fn ($module) => [
                'name' => $module->name,
                'category' => $module->category,
                'status' => $module->status,
                'score' => $module->score,
                'summary' => $module->summary,
            ])->values()->all(),
            'scan_date' => $scan->finished_at?->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $output
     * @param  array<int, string>  $knownCves
     * @return array<string, mixed>
     */
    private function normalizeOutput(array $output, array $knownCves): array
    {
        $clean = fn (mixed $value, int $limit = 4000): string => $this->sanitizeString((string) $value, $knownCves, $limit);

        $recommendations = [];
        foreach (array_slice(is_array($output['recommendations'] ?? null) ? $output['recommendations'] : [], 0, 8) as $recommendation) {
            if (! is_array($recommendation)) {
                continue;
            }
            $priority = strtolower((string) ($recommendation['priority'] ?? 'medium'));
            if (! in_array($priority, ['critical', 'high', 'medium', 'low'], true)) {
                $priority = 'medium';
            }
            $recommendations[] = [
                'title' => $clean($recommendation['title'] ?? 'Security recommendation', 300),
                'priority' => $priority,
                'description' => $clean($recommendation['description'] ?? '', 1000),
                'remediation' => $clean($recommendation['remediation'] ?? '', 1000),
            ];
        }

        $insights = [];
        foreach (array_slice(is_array($output['finding_insights'] ?? null) ? $output['finding_insights'] : [], 0, 10) as $insight) {
            if (! is_array($insight)) {
                continue;
            }
            $insights[] = [
                'title' => $clean($insight['title'] ?? 'Finding', 300),
                'severity' => $clean($insight['severity'] ?? 'info', 20),
                'insight' => $clean($insight['insight'] ?? '', 1500),
                'next_step' => $clean($insight['next_step'] ?? '', 1000),
            ];
        }

        $verificationSteps = [];
        foreach (array_slice(is_array($output['verification_steps'] ?? null) ? $output['verification_steps'] : [], 0, 8) as $step) {
            if (is_string($step) && trim($step) !== '') {
                $verificationSteps[] = $clean($step, 500);
            }
        }

        return [
            'summary' => $clean($output['summary'] ?? '', 4000),
            'risk_assessment' => $clean($output['risk_assessment'] ?? '', 3000),
            'recommendations' => $recommendations,
            'finding_insights' => $insights,
            'verification_steps' => $verificationSteps,
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * @param  array<int, string>  $knownCves
     */
    private function sanitizeString(string $value, array $knownCves, int $limit): string
    {
        $value = strip_tags($value);
        $value = preg_replace_callback(
            '/\bCVE-\d{4}-\d{4,8}\b/i',
            function (array $matches) use ($knownCves): string {
                $cve = strtoupper($matches[0]);

                return in_array($cve, $knownCves, true) ? $cve : 'CVE (unverified)';
            },
            $value,
        ) ?? $value;

        return Str::limit(trim($value), $limit, '…');
    }
}
