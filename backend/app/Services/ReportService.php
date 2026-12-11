<?php

namespace App\Services;

use App\Models\AiAnalysisRecord;
use App\Models\Report;
use App\Models\Scan;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class ReportService
{
    public function generatePdf(Scan $scan, User $user): Report
    {
        return $this->generate($scan, $user, 'pdf');
    }

    public function generateCsv(Scan $scan, User $user): Report
    {
        return $this->generate($scan, $user, 'csv');
    }

    private function generate(Scan $scan, User $user, string $type): Report
    {
        $scan->loadMissing('website', 'findings', 'scanModules');

        $report = Report::create([
            'user_id' => $user->id,
            'website_id' => $scan->website_id,
            'scan_id' => $scan->id,
            'type' => $type,
            'status' => 'processing',
            'meta' => [
                'score' => $scan->overall_score,
                'grade' => $scan->grade,
                'finding_count' => $scan->findings->count(),
            ],
        ]);

        try {
            $path = sprintf(
                'reports/%d/%d/%s.%s',
                $user->id,
                $scan->id,
                Str::uuid()->toString(),
                $type,
            );

            $contents = $type === 'pdf'
                ? $this->renderPdf($scan)
                : $this->renderCsv($scan);

            Storage::disk('local')->put($path, $contents);

            $report->update([
                'status' => 'completed',
                'file_path' => $path,
                'file_size' => Storage::disk('local')->size($path),
                'generated_at' => now(),
                'error' => null,
            ]);

            AuditLogger::record('report.generated', $report, "Generated {$type} report", [
                'scan_id' => $scan->id,
                'type' => $type,
            ], $user);

            return $report->refresh();
        } catch (Throwable $exception) {
            $report->update([
                'status' => 'failed',
                'error' => Str::limit($exception->getMessage(), 2000),
            ]);

            throw new RuntimeException('The report could not be generated. Please try again.', previous: $exception);
        }
    }

    private function renderPdf(Scan $scan): string
    {
        $aiAnalysis = AiAnalysisRecord::query()
            ->where('scan_id', $scan->id)
            ->where('type', AiAnalysisService::TYPE_SCAN_SUMMARY)
            ->latest('id')
            ->first();

        $findings = $scan->findings
            ->sortBy(fn ($finding) => ['critical' => 0, 'high' => 1, 'medium' => 2, 'low' => 3, 'info' => 4][$finding->severity] ?? 5)
            ->values();

        return Pdf::loadView('reports.scan', [
            'scan' => $scan,
            'website' => $scan->website,
            'findings' => $findings,
            'categories' => $scan->category_scores ?? [],
            'counts' => $scan->severity_counts ?? [],
            'aiAnalysis' => $aiAnalysis,
            'scoringWeights' => SecurityScoringService::WEIGHTS,
            'scoringLabels' => SecurityScoringService::LABELS,
            'severityPoints' => SecurityScoringService::SEVERITY_POINTS,
            'generatedAt' => now(),
        ])->setPaper('a4')->output();
    }

    private function renderCsv(Scan $scan): string
    {
        $handle = fopen('php://temp', 'r+');
        if ($handle === false) {
            throw new RuntimeException('Unable to create the CSV stream.');
        }

        fputcsv($handle, [
            'Severity',
            'Category',
            'Title',
            'Affected URL',
            'CVE',
            'CVSS',
            'Confidence',
            'Description',
            'Remediation',
        ], escape: '\\');

        foreach ($scan->findings as $finding) {
            fputcsv($handle, [
                $finding->severity,
                $finding->category,
                $finding->title,
                $finding->affected_url,
                $finding->cve_id,
                $finding->cvss_score,
                $finding->confidence,
                $finding->description,
                $finding->remediation,
            ], escape: '\\');
        }

        rewind($handle);
        $contents = stream_get_contents($handle);
        fclose($handle);

        return "\xEF\xBB\xBF".($contents ?: '');
    }
}
