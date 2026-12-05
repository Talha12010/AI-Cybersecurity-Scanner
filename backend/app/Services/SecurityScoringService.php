<?php

namespace App\Services;

class SecurityScoringService
{
    public const SEVERITY_POINTS = [
        'critical' => 40.0,
        'high' => 20.0,
        'medium' => 8.0,
        'low' => 3.0,
        'info' => 0.0,
    ];

    public const WEIGHTS = [
        'ssl' => 0.20,
        'headers' => 0.20,
        'configuration' => 0.20,
        'dependencies' => 0.20,
        'vulnerabilities' => 0.10,
        'dns' => 0.10,
    ];

    public const LABELS = [
        'ssl' => 'SSL / TLS',
        'headers' => 'HTTP Security Headers',
        'configuration' => 'Server Configuration',
        'dependencies' => 'Dependencies & Software',
        'vulnerabilities' => 'Web Vulnerabilities',
        'dns' => 'DNS Security',
    ];

    public function categoryScore(array $findings): float
    {
        $deduction = 0.0;
        foreach ($findings as $finding) {
            $severity = strtolower((string) ($finding['severity'] ?? 'info'));
            $confidence = max(0.0, min(1.0, (float) ($finding['confidence'] ?? 1)));
            $deduction += (self::SEVERITY_POINTS[$severity] ?? 0.0) * $confidence;
        }

        return round(max(0.0, 100.0 - $deduction), 1);
    }

    public function grade(float $score): string
    {
        return match (true) {
            $score >= 90 => 'A',
            $score >= 80 => 'B',
            $score >= 70 => 'C',
            $score >= 60 => 'D',
            $score >= 50 => 'E',
            default => 'F',
        };
    }

    /**
     * @return array{overall:float, grade:string, categories:array<int,array<string,mixed>>, counts:array<string,int>}
     */
    public function fromScannerResult(array $result): array
    {
        $modules = is_array($result['modules'] ?? null) ? $result['modules'] : [];
        $allFindings = is_array($result['findings'] ?? null) ? $result['findings'] : [];
        $categories = [];
        $weighted = 0.0;
        $weightSum = 0.0;

        if ($modules !== []) {
            foreach ($modules as $module) {
                $moduleId = (string) ($module['id'] ?? 'unknown');
                $category = (string) ($module['category'] ?? $moduleId);
                $status = (string) ($module['status'] ?? 'pending');
                $findings = is_array($module['findings'] ?? null) ? $module['findings'] : [];
                $completed = $status === 'completed';
                $score = $completed ? $this->categoryScore($findings) : 0.0;
                $weight = self::WEIGHTS[$category] ?? 0.1;
                if ($completed) {
                    $weighted += $score * $weight;
                    $weightSum += $weight;
                }
                $categories[] = [
                    'key' => $category,
                    'label' => self::LABELS[$category] ?? (string) ($module['name'] ?? $moduleId),
                    'score' => $score,
                    'weight' => $weight,
                    'findings' => count($findings),
                ];
            }
        } else {
            $grouped = [];
            foreach ($allFindings as $finding) {
                $category = (string) ($finding['category'] ?? $finding['module'] ?? 'vulnerabilities');
                $grouped[$category][] = $finding;
            }
            foreach ($grouped as $category => $findings) {
                $weight = self::WEIGHTS[$category] ?? 0.1;
                $score = $this->categoryScore($findings);
                $weighted += $score * $weight;
                $weightSum += $weight;
                $categories[] = [
                    'key' => $category,
                    'label' => self::LABELS[$category] ?? ucfirst($category),
                    'score' => $score,
                    'weight' => $weight,
                    'findings' => count($findings),
                ];
            }
        }

        $overall = $weightSum > 0 ? round($weighted / $weightSum, 1) : 0.0;

        return [
            'overall' => $overall,
            'grade' => $this->grade($overall),
            'categories' => $categories,
            'counts' => $this->severityCounts($allFindings),
        ];
    }

    /**
     * @param  array<int,array<string,mixed>>  $findings
     * @return array<string,int>
     */
    public function severityCounts(array $findings): array
    {
        $counts = ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0, 'info' => 0];
        foreach ($findings as $finding) {
            $severity = strtolower((string) ($finding['severity'] ?? 'info'));
            if (array_key_exists($severity, $counts)) {
                $counts[$severity]++;
            }
        }

        return $counts;
    }
}
