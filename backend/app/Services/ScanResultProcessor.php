<?php

namespace App\Services;

use App\Models\Scan;
use App\Models\ScanFinding;
use App\Models\ScanModule;
use App\Models\SecurityScore;
use App\Models\Vulnerability;
use App\Models\VulnerabilityReference;
use App\Models\Website;
use App\Notifications\CriticalVulnerabilityNotification;
use App\Notifications\ScanCompletedNotification;
use App\Notifications\ScanFailedNotification;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ScanResultProcessor
{
    public function __construct(
        private readonly SecurityScoringService $scoring,
    ) {}

    public function handleProgress(Scan $scan, array $payload): void
    {
        if ($scan->isTerminal()) {
            return;
        }

        $scan->forceFill([
            'status' => 'running',
            'progress' => max(0, min(100, (int) ($payload['progress'] ?? $scan->progress))),
            'current_module' => $payload['current_module'] ?? $scan->current_module,
            'started_at' => $scan->started_at ?? now(),
        ])->save();
    }

    public function handleCompleted(Scan $scan, array $payload): Scan
    {
        if ($scan->status === 'completed') {
            return $scan;
        }

        $result = is_array($payload['result'] ?? null) ? $payload['result'] : $payload;
        $modules = is_array($result['modules'] ?? null) ? $result['modules'] : [];
        $findings = is_array($result['findings'] ?? null) ? $result['findings'] : [];
        $findings = array_slice($findings, 0, 1000);

        $scoring = $this->scoring->fromScannerResult([
            'modules' => $modules,
            'findings' => $findings,
        ]);

        $newHighRisk = [];
        $scan = DB::transaction(function () use ($scan, $result, $modules, $findings, $scoring, &$newHighRisk) {
            $scan->loadMissing('website');
            $website = $scan->website;
            $previousScore = $website->current_score;

            $scan->findings()->delete();
            $scan->scanModules()->delete();

            $moduleModels = [];
            foreach ($modules as $module) {
                if (! is_array($module)) {
                    continue;
                }
                $moduleFindings = is_array($module['findings'] ?? null) ? $module['findings'] : [];
                $moduleModels[(string) ($module['id'] ?? 'unknown')] = ScanModule::create([
                    'scan_id' => $scan->id,
                    'module' => (string) ($module['id'] ?? 'unknown'),
                    'name' => (string) ($module['name'] ?? 'Unknown module'),
                    'category' => (string) ($module['category'] ?? 'vulnerabilities'),
                    'status' => (string) ($module['status'] ?? 'completed'),
                    'score' => $this->scoring->categoryScore($moduleFindings),
                    'summary' => isset($module['summary']) ? mb_substr((string) $module['summary'], 0, 2000) : null,
                    'error' => isset($module['error']) ? mb_substr((string) $module['error'], 0, 2000) : null,
                    'started_at' => $this->parseDate($module['started_at'] ?? null),
                    'finished_at' => $this->parseDate($module['finished_at'] ?? null),
                    'duration_ms' => isset($module['duration_ms']) ? (int) $module['duration_ms'] : null,
                ]);
            }

            foreach ($findings as $finding) {
                if (! is_array($finding) || empty($finding['title'])) {
                    continue;
                }
                $moduleId = (string) ($finding['module'] ?? 'unknown');
                $vulnerability = $this->upsertVulnerability($website, $finding, $newHighRisk);
                ScanFinding::create([
                    'scan_id' => $scan->id,
                    'scan_module_id' => $moduleModels[$moduleId]->id ?? null,
                    'vulnerability_id' => $vulnerability->id,
                    'fingerprint' => $vulnerability->fingerprint,
                    'title' => mb_substr((string) $finding['title'], 0, 500),
                    'category' => (string) ($finding['category'] ?? $moduleId),
                    'module' => $moduleId,
                    'severity' => $this->normalizeSeverity($finding['severity'] ?? 'info'),
                    'confidence' => max(0, min(1, (float) ($finding['confidence'] ?? 1))),
                    'description' => (string) ($finding['description'] ?? ''),
                    'impact' => isset($finding['impact']) ? (string) $finding['impact'] : null,
                    'evidence' => $this->safeEvidence($finding['evidence'] ?? null),
                    'affected_url' => isset($finding['affected_url']) ? mb_substr((string) $finding['affected_url'], 0, 2048) : null,
                    'remediation' => isset($finding['remediation']) ? (string) $finding['remediation'] : null,
                    'references' => $this->safeReferences($finding['references'] ?? null),
                    'cve_id' => $this->normalizeCve($finding['cve_id'] ?? null),
                    'cvss_score' => isset($finding['cvss_score']) ? max(0, min(10, (float) $finding['cvss_score'])) : null,
                    'package' => isset($finding['package']) ? mb_substr((string) $finding['package'], 0, 255) : null,
                    'detected_version' => isset($finding['detected_version']) ? mb_substr((string) $finding['detected_version'], 0, 50) : null,
                    'fixed_version' => isset($finding['fixed_version']) ? mb_substr((string) $finding['fixed_version'], 0, 50) : null,
                ]);
            }

            $finishedAt = $this->parseDate($result['finished_at'] ?? null) ?? now();

            $scan->forceFill([
                'status' => 'completed',
                'progress' => 100,
                'current_module' => null,
                'started_at' => $this->parseDate($result['started_at'] ?? null) ?? $scan->started_at ?? now(),
                'finished_at' => $finishedAt,
                'duration_ms' => isset($result['duration_ms']) ? (int) $result['duration_ms'] : null,
                'overall_score' => $scoring['overall'],
                'previous_score' => $previousScore,
                'grade' => $scoring['grade'],
                'category_scores' => $scoring['categories'],
                'severity_counts' => $scoring['counts'],
                'requests_made' => isset($result['metadata']['requests_made']) ? (int) $result['metadata']['requests_made'] : null,
                'error' => null,
                'meta' => [
                    'hostname' => $result['metadata']['hostname'] ?? $website->domain,
                    'modules_run' => $result['metadata']['modules_run'] ?? array_keys($moduleModels),
                    'scanner_version' => $result['metadata']['scanner_version'] ?? null,
                    'finished_by' => 'scanner_callback',
                ],
            ])->save();

            $website->forceFill([
                'current_score' => $scoring['overall'],
                'grade' => $scoring['grade'],
                'last_scan_at' => $finishedAt,
                'status' => $website->isAuthorized() ? 'active' : $website->status,
            ])->save();

            SecurityScore::create([
                'website_id' => $website->id,
                'scan_id' => $scan->id,
                'overall_score' => $scoring['overall'],
                'grade' => $scoring['grade'],
                'category_scores' => $scoring['categories'],
                'severity_counts' => $scoring['counts'],
                'created_at' => $finishedAt,
            ]);

            return $scan;
        });

        $scan->loadMissing('website', 'user');
        $user = $scan->user;

        if ($user) {
            $user->notify(new ScanCompletedNotification($scan));
            if ($newHighRisk !== []) {
                $user->notify(new CriticalVulnerabilityNotification($scan, $newHighRisk));
            }
        }

        AuditLogger::record('scan.completed', $scan, 'Security scan completed', [
            'score' => $scan->overall_score,
            'grade' => $scan->grade,
            'severity_counts' => $scan->severity_counts,
        ], $user);

        Log::info('Scan completed', ['scan_id' => $scan->id, 'score' => $scan->overall_score]);

        return $scan;
    }

    public function handleFailed(Scan $scan, ?string $error): Scan
    {
        if ($scan->isTerminal()) {
            return $scan;
        }

        $scan->forceFill([
            'status' => 'failed',
            'finished_at' => now(),
            'error' => mb_substr((string) ($error ?: 'The scan failed unexpectedly.'), 0, 2000),
        ])->save();

        $scan->loadMissing('user');
        $scan->user?->notify(new ScanFailedNotification($scan));
        AuditLogger::record('scan.failed', $scan, 'Security scan failed', ['error' => $scan->error], $scan->user);

        return $scan;
    }

    public function handleCancelled(Scan $scan): Scan
    {
        if ($scan->isTerminal()) {
            return $scan;
        }

        $scan->forceFill([
            'status' => 'cancelled',
            'finished_at' => now(),
        ])->save();

        AuditLogger::record('scan.cancelled', $scan, 'Security scan cancelled', [], $scan->user);

        return $scan;
    }

    /**
     * @param  array<int,array<string,mixed>>  $newHighRisk
     */
    private function upsertVulnerability(Website $website, array $finding, array &$newHighRisk): Vulnerability
    {
        $fingerprint = $this->fingerprint($website, $finding);
        $severity = $this->normalizeSeverity($finding['severity'] ?? 'info');
        $references = $this->safeReferences($finding['references'] ?? null);

        $vulnerability = Vulnerability::withTrashed()
            ->where('website_id', $website->id)
            ->where('fingerprint', $fingerprint)
            ->first();

        $data = [
            'website_id' => $website->id,
            'fingerprint' => $fingerprint,
            'source' => 'scan',
            'title' => mb_substr((string) $finding['title'], 0, 500),
            'category' => (string) ($finding['category'] ?? 'vulnerabilities'),
            'module' => isset($finding['module']) ? (string) $finding['module'] : null,
            'severity' => $severity,
            'confidence' => max(0, min(1, (float) ($finding['confidence'] ?? 1))),
            'description' => (string) ($finding['description'] ?? ''),
            'impact' => isset($finding['impact']) ? (string) $finding['impact'] : null,
            'evidence' => $this->safeEvidence($finding['evidence'] ?? null),
            'affected_url' => isset($finding['affected_url']) ? mb_substr((string) $finding['affected_url'], 0, 2048) : null,
            'remediation' => isset($finding['remediation']) ? (string) $finding['remediation'] : null,
            'references' => $references,
            'cve_id' => $this->normalizeCve($finding['cve_id'] ?? null),
            'cvss_score' => isset($finding['cvss_score']) ? max(0, min(10, (float) $finding['cvss_score'])) : null,
            'package' => isset($finding['package']) ? mb_substr((string) $finding['package'], 0, 255) : null,
            'detected_version' => isset($finding['detected_version']) ? mb_substr((string) $finding['detected_version'], 0, 50) : null,
            'fixed_version' => isset($finding['fixed_version']) ? mb_substr((string) $finding['fixed_version'], 0, 50) : null,
            'last_detected_at' => now(),
        ];

        if ($vulnerability) {
            if ($vulnerability->trashed()) {
                $vulnerability->restore();
            }
            if ($vulnerability->status === 'fixed') {
                $data['status'] = 'open';
                $data['resolved_at'] = null;
                $newHighRisk[] = ['title' => $data['title'], 'severity' => $severity, 'reopened' => true];
            }
            $vulnerability->fill($data)->save();
        } else {
            $vulnerability = Vulnerability::create($data + [
                'status' => 'open',
                'first_detected_at' => now(),
            ]);
            if (in_array($severity, ['critical', 'high'], true)) {
                $newHighRisk[] = ['title' => $data['title'], 'severity' => $severity, 'reopened' => false];
            }
        }

        $vulnerability->referenceLinks()->delete();
        foreach (array_slice($references, 0, 10) as $url) {
            VulnerabilityReference::create([
                'vulnerability_id' => $vulnerability->id,
                'label' => parse_url($url, PHP_URL_HOST) ?: 'Advisory',
                'url' => $url,
            ]);
        }

        return $vulnerability;
    }

    private function fingerprint(Website $website, array $finding): string
    {
        $affected = (string) ($finding['affected_url'] ?? '');
        $parts = parse_url($affected);
        $normalizedUrl = isset($parts['host'])
            ? strtolower(($parts['scheme'] ?? 'https').'://'.$parts['host'].($parts['path'] ?? '/'))
            : '';

        return hash('sha256', implode('|', [
            $website->id,
            strtolower(trim((string) ($finding['category'] ?? ''))),
            strtolower(trim((string) ($finding['title'] ?? ''))),
            $normalizedUrl,
            strtoupper((string) ($finding['cve_id'] ?? '')),
            strtolower((string) ($finding['package'] ?? '')),
        ]));
    }

    private function normalizeSeverity(mixed $severity): string
    {
        $severity = strtolower((string) $severity);

        return in_array($severity, ['critical', 'high', 'medium', 'low', 'info'], true) ? $severity : 'info';
    }

    private function normalizeCve(mixed $cve): ?string
    {
        if (! is_string($cve)) {
            return null;
        }
        $cve = strtoupper(trim($cve));

        return preg_match('/^CVE-\d{4}-\d{4,8}$/', $cve) ? $cve : null;
    }

    /**
     * @return array<int,string>
     */
    private function safeReferences(mixed $references): array
    {
        if (! is_array($references)) {
            return [];
        }

        return array_values(array_filter(array_map(
            fn ($reference) => is_string($reference) && filter_var($reference, FILTER_VALIDATE_URL) ? mb_substr($reference, 0, 2048) : null,
            $references
        )));
    }

    private function safeEvidence(mixed $evidence): ?array
    {
        if (! is_array($evidence)) {
            return null;
        }

        $encoded = json_encode($evidence);
        if ($encoded === false) {
            return null;
        }
        if (strlen($encoded) > 65536) {
            return ['truncated' => true, 'note' => 'Evidence exceeded the storage limit.'];
        }

        return $evidence;
    }

    private function parseDate(mixed $value): ?Carbon
    {
        if (! is_string($value) || $value === '') {
            return null;
        }

        try {
            return Carbon::parse($value)->utc();
        } catch (\Throwable) {
            return null;
        }
    }
}
