<?php

namespace App\Services\Ai;

use App\Contracts\AiProvider;
use Illuminate\Support\Str;

class RuleBasedProvider implements AiProvider
{
    public function name(): string
    {
        return 'rule_based';
    }

    public function model(): ?string
    {
        return null;
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    public function analyze(string $analysisType, array $context): array
    {
        return $analysisType === 'vulnerability_explanation'
            ? $this->analyzeVulnerability($context)
            : $this->analyzeScan($context);
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    private function analyzeScan(array $context): array
    {
        $domain = (string) ($context['website']['domain'] ?? 'the website');
        $score = (float) ($context['score'] ?? 0);
        $grade = (string) ($context['grade'] ?? 'F');
        $counts = is_array($context['severity_counts'] ?? null) ? $context['severity_counts'] : [];
        $categories = is_array($context['categories'] ?? null) ? $context['categories'] : [];
        $findings = is_array($context['findings'] ?? null) ? $context['findings'] : [];

        $weakest = collect($categories)
            ->filter(fn ($category) => is_array($category) && isset($category['score']))
            ->sortBy('score')
            ->take(3)
            ->values();
        $strongest = collect($categories)
            ->filter(fn ($category) => is_array($category) && isset($category['score']))
            ->sortByDesc('score')
            ->take(2)
            ->values();

        $summary = sprintf(
            'This scan of %s produced an overall security score of %s/100 (grade %s). Sentinel AI identified %d critical, %d high, %d medium and %d low findings across %d completed module(s).',
            $domain,
            rtrim(rtrim(number_format($score, 1), '0'), '.'),
            $grade,
            $counts['critical'] ?? 0,
            $counts['high'] ?? 0,
            $counts['medium'] ?? 0,
            $counts['low'] ?? 0,
            count($categories),
        );

        if ($weakest->isNotEmpty()) {
            $summary .= ' The weakest areas are '.$weakest
                ->map(fn ($category) => ($category['label'] ?? $category['key']).' ('.($category['score'] ?? 0).'/100)')
                ->implode(', ').'.';
        }

        if ($strongest->isNotEmpty()) {
            $summary .= ' The strongest areas are '.$strongest
                ->map(fn ($category) => ($category['label'] ?? $category['key']).' ('.($category['score'] ?? 0).'/100)')
                ->implode(', ').'.';
        }

        $risk = match (true) {
            ($counts['critical'] ?? 0) > 0 => 'Immediate action is required: critical findings can lead to full compromise, data loss or service disruption. Address critical and high severity items before lower priority work.',
            ($counts['high'] ?? 0) > 0 => 'Elevated risk: high severity findings should be remediated within days. They are commonly exploitable and may expose sensitive data or functionality.',
            ($counts['medium'] ?? 0) > 0 => 'Moderate risk: medium severity findings weaken defense in depth and should be scheduled for remediation. Combined issues can become exploitable.',
            default => 'The scan did not detect high-risk findings. Continue monitoring and re-scan regularly to catch configuration drift and new vulnerabilities.',
        };

        $recommendations = $this->recommendationsFromFindings($findings, $categories);
        $insights = collect($findings)
            ->take(8)
            ->map(fn ($finding) => [
                'title' => (string) ($finding['title'] ?? 'Finding'),
                'severity' => (string) ($finding['severity'] ?? 'info'),
                'insight' => Str::limit((string) ($finding['description'] ?? 'No description was recorded.'), 400),
                'next_step' => Str::limit((string) ($finding['remediation'] ?? 'Review the finding details and apply the vendor-recommended fix.'), 400),
            ])
            ->values()
            ->all();

        return [
            'summary' => $summary,
            'risk_assessment' => $risk,
            'recommendations' => $recommendations,
            'finding_insights' => $insights,
            'verification_steps' => [
                'Apply the highest-priority remediation first and record the change.',
                'Re-run the scan and confirm the finding is no longer reported.',
                'Review the score change and investigate any new findings.',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $context
     * @return array<string, mixed>
     */
    private function analyzeVulnerability(array $context): array
    {
        $vulnerability = is_array($context['vulnerability'] ?? null) ? $context['vulnerability'] : [];
        $title = (string) ($vulnerability['title'] ?? 'The finding');
        $severity = (string) ($vulnerability['severity'] ?? 'info');
        $domain = (string) ($context['website']['domain'] ?? 'the website');
        $remediation = trim((string) ($vulnerability['remediation'] ?? ''));
        $cve = $vulnerability['cve_id'] ?? null;

        $risk = match ($severity) {
            'critical' => 'Critical: this issue is likely to be directly exploitable and should be fixed immediately.',
            'high' => 'High: this issue is commonly exploitable and should be fixed as soon as possible.',
            'medium' => 'Medium: this issue weakens your security posture and should be scheduled for remediation.',
            'low' => 'Low: this issue has limited direct impact but should be cleaned up as part of hardening.',
            default => 'Informational: this observation does not represent an immediate risk but may support hardening.',
        };

        return [
            'summary' => sprintf(
                '%s was detected on %s with %s severity.%s The finding belongs to the %s category and affects %s.',
                $title,
                $domain,
                $severity,
                $cve ? " It is associated with {$cve}." : '',
                (string) ($vulnerability['category'] ?? 'security'),
                (string) ($vulnerability['affected_url'] ?? 'the scanned site'),
            ),
            'risk_assessment' => $risk,
            'recommendations' => [[
                'title' => 'Remediate: '.$title,
                'priority' => $severity,
                'description' => Str::limit((string) ($vulnerability['description'] ?? 'Review the finding evidence and determine the root cause.'), 600),
                'remediation' => $remediation !== '' ? $remediation : 'Apply the vendor-recommended fix, then verify the change with a new scan.',
            ]],
            'finding_insights' => [[
                'title' => $title,
                'severity' => $severity,
                'insight' => Str::limit((string) ($vulnerability['impact'] ?? $vulnerability['description'] ?? 'Review the evidence recorded by the scanner.'), 500),
                'next_step' => $remediation !== '' ? $remediation : 'Review the evidence, apply the fix and re-scan to confirm.',
            ]],
            'verification_steps' => [
                'Apply the remediation to the affected component or configuration.',
                'Re-run the scan and confirm the finding is resolved.',
                'If the finding persists, review the evidence and escalate to your hosting or security provider.',
            ],
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $findings
     * @param  array<int, array<string, mixed>>  $categories
     * @return array<int, array<string, string>>
     */
    private function recommendationsFromFindings(array $findings, array $categories): array
    {
        $priorityRank = ['critical' => 0, 'high' => 1, 'medium' => 2, 'low' => 3, 'info' => 4];
        $recommendations = collect($findings)
            ->sortBy(fn ($finding) => $priorityRank[$finding['severity'] ?? 'info'] ?? 5)
            ->take(6)
            ->map(fn ($finding) => [
                'title' => (string) ($finding['title'] ?? 'Security finding'),
                'priority' => (string) ($finding['severity'] ?? 'medium'),
                'description' => Str::limit((string) ($finding['description'] ?? 'Review the finding evidence.'), 400),
                'remediation' => Str::limit((string) ($finding['remediation'] ?? 'Apply the vendor-recommended fix and re-scan.'), 400),
            ])
            ->values()
            ->all();

        $categoryAdvice = [
            'ssl' => 'Modernize TLS: use a trusted certificate, disable TLS 1.0/1.1 and prefer TLS 1.2+.',
            'headers' => 'Add the missing security headers: HSTS, Content-Security-Policy, X-Content-Type-Options, Referrer-Policy and frame protection.',
            'configuration' => 'Harden server configuration: remove exposed files, disable directory listing and restrict administrative interfaces.',
            'dependencies' => 'Update outdated dependencies and software to supported versions with security fixes.',
            'vulnerabilities' => 'Remediate confirmed web vulnerabilities and add regression tests for each fix.',
            'dns' => 'Harden DNS: publish SPF and DMARC records, enable DNSSEC where supported and review MX records.',
        ];

        foreach ($categories as $category) {
            if (count($recommendations) >= 8) {
                break;
            }
            if (! is_array($category) || ($category['score'] ?? 100) >= 80) {
                continue;
            }
            $advice = $categoryAdvice[$category['key'] ?? ''] ?? null;
            if ($advice === null) {
                continue;
            }
            $recommendations[] = [
                'title' => 'Improve '.($category['label'] ?? $category['key']),
                'priority' => ($category['score'] ?? 100) < 50 ? 'high' : 'medium',
                'description' => "This category scored {$category['score']}/100.",
                'remediation' => $advice,
            ];
        }

        return array_slice($recommendations, 0, 8);
    }
}
