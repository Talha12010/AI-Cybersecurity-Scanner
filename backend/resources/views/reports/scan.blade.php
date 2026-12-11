<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Security Report - {{ $website->domain }}</title>
    <style>
        * { box-sizing: border-box; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; margin: 0; padding: 0; }
        .page { padding: 32px 36px; }
        .header { border-bottom: 3px solid #4f46e5; padding-bottom: 14px; margin-bottom: 22px; }
        .brand { font-size: 20px; font-weight: bold; color: #4f46e5; }
        .brand span { color: #111827; }
        .subtitle { color: #6b7280; font-size: 10px; margin-top: 3px; }
        .meta { float: right; text-align: right; color: #6b7280; font-size: 9px; line-height: 1.6; }
        h1 { font-size: 18px; margin: 0 0 4px; }
        h2 { font-size: 13px; margin: 22px 0 8px; color: #111827; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
        .clear { clear: both; }
        .summary-table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
        .summary-table td { vertical-align: top; }
        .score-box { width: 150px; text-align: center; border: 2px solid #4f46e5; border-radius: 6px; padding: 12px 8px; }
        .score-value { font-size: 34px; font-weight: bold; color: #4f46e5; line-height: 1; }
        .score-label { color: #6b7280; font-size: 9px; margin-top: 4px; }
        .grade { display: inline-block; margin-top: 6px; padding: 2px 10px; border-radius: 10px; background: #4f46e5; color: #fff; font-weight: bold; }
        .facts { padding-left: 18px; }
        .facts div { margin-bottom: 6px; }
        .facts .label { color: #6b7280; width: 90px; display: inline-block; }
        table.data { width: 100%; border-collapse: collapse; margin-top: 4px; }
        table.data th { background: #f3f4f6; text-align: left; padding: 6px; font-size: 9px; text-transform: uppercase; letter-spacing: .04em; color: #374151; border-bottom: 1px solid #d1d5db; }
        table.data td { padding: 6px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
        .severity { display: inline-block; padding: 1px 7px; border-radius: 8px; color: #fff; font-size: 8px; font-weight: bold; text-transform: uppercase; }
        .critical { background: #991b1b; }
        .high { background: #dc2626; }
        .medium { background: #d97706; }
        .low { background: #2563eb; }
        .info { background: #6b7280; }
        .count-grid { width: 100%; border-collapse: collapse; }
        .count-grid td { text-align: center; padding: 8px 4px; border: 1px solid #e5e7eb; }
        .count-number { font-size: 20px; font-weight: bold; }
        .count-label { font-size: 8px; color: #6b7280; text-transform: uppercase; }
        .category-row td { padding: 4px 6px; border-bottom: 1px solid #f3f4f6; }
        .bar { height: 7px; background: #e5e7eb; border-radius: 4px; }
        .bar-fill { height: 7px; border-radius: 4px; background: #4f46e5; }
        .ai-box { background: #eef2ff; border-left: 4px solid #4f46e5; padding: 10px 12px; margin-top: 6px; }
        .ai-box p { margin: 0 0 6px; line-height: 1.55; }
        .finding { margin-bottom: 10px; padding: 9px 10px; border: 1px solid #e5e7eb; border-left: 4px solid #dc2626; }
        .finding h3 { margin: 0 0 4px; font-size: 11px; }
        .finding .detail { color: #4b5563; margin: 3px 0; line-height: 1.5; }
        .muted { color: #6b7280; }
        .footer { margin-top: 26px; border-top: 1px solid #e5e7eb; padding-top: 10px; color: #9ca3af; font-size: 8px; text-align: center; }
        .page-break { page-break-before: always; }
    </style>
</head>
<body>
<div class="page">
    <div class="header">
        <div class="meta">
            Report generated {{ $generatedAt->format('M j, Y H:i') }} UTC<br>
            Scan #{{ $scan->id }} &middot; {{ ucfirst($scan->triggered_by ?? 'manual') }}
        </div>
        <div class="brand">Sentinel <span>AI</span></div>
        <div class="subtitle">Automated security assessment</div>
        <div class="clear"></div>
    </div>

    <h1>{{ $website->name }}</h1>
    <div class="muted">{{ $website->url }}</div>

    <h2>Executive Summary</h2>
    <table class="summary-table">
        <tr>
            <td>
                <div class="score-box">
                    <div class="score-value">{{ $scan->overall_score !== null ? number_format((float) $scan->overall_score, 1) : 'N/A' }}</div>
                    <div class="score-label">Overall security score</div>
                    <div class="grade">{{ $scan->grade ?? 'N/A' }}</div>
                </div>
            </td>
            <td class="facts">
                <div><span class="label">Domain</span><strong>{{ $website->domain }}</strong></div>
                <div><span class="label">Scan status</span><strong>{{ ucfirst($scan->status) }}</strong></div>
                <div><span class="label">Started</span>{{ $scan->started_at?->format('M j, Y H:i') ?? 'N/A' }}</div>
                <div><span class="label">Finished</span>{{ $scan->finished_at?->format('M j, Y H:i') ?? 'N/A' }}</div>
                <div><span class="label">Duration</span>{{ $scan->duration_ms ? round($scan->duration_ms / 1000, 1).' seconds' : 'N/A' }}</div>
                <div><span class="label">Requests</span>{{ number_format((int) $scan->requests_made) }}</div>
            </td>
        </tr>
    </table>

    <h2>Findings by Severity</h2>
    <table class="count-grid">
        <tr>
            @foreach (['critical', 'high', 'medium', 'low', 'info'] as $severity)
                <td>
                    <div class="count-number">{{ (int) ($counts[$severity] ?? 0) }}</div>
                    <div class="count-label">{{ $severity }}</div>
                </td>
            @endforeach
        </tr>
    </table>

    @if (! empty($categories))
        <h2>Category Scores</h2>
        <table class="data">
            <tr>
                <th>Category</th>
                <th style="width: 120px;">Score</th>
                <th style="width: 180px;">&nbsp;</th>
            </tr>
            @foreach ($categories as $key => $category)
                @php
                    $score = is_array($category) ? (float) ($category['score'] ?? 0) : (float) $category;
                    $label = is_array($category) ? ($category['label'] ?? ucfirst((string) $key)) : ucfirst((string) $key);
                @endphp
                <tr class="category-row">
                    <td>{{ $label }}</td>
                    <td>{{ number_format($score, 1) }} / 100</td>
                    <td>
                        <div class="bar"><div class="bar-fill" style="width: {{ max(0, min(100, $score)) }}%;"></div></div>
                    </td>
                </tr>
            @endforeach
        </table>
    @endif

    @if ($aiAnalysis && is_array($aiAnalysis->output))
        <h2>AI Security Analysis</h2>
        <div class="ai-box">
            @if (! empty($aiAnalysis->output['summary']))
                <p>{{ $aiAnalysis->output['summary'] }}</p>
            @endif
            @if (! empty($aiAnalysis->output['risk_assessment']))
                <p><strong>Risk assessment:</strong> {{ $aiAnalysis->output['risk_assessment'] }}</p>
            @endif
        </div>

        @if (! empty($aiAnalysis->output['recommendations']))
            <h2>Priority Recommendations</h2>
            @foreach ($aiAnalysis->output['recommendations'] as $recommendation)
                <div class="finding" style="border-left-color: #4f46e5;">
                    <h3>{{ $recommendation['title'] ?? 'Recommendation' }}</h3>
                    @if (! empty($recommendation['priority']))
                        <span class="severity {{ $recommendation['priority'] }}">{{ $recommendation['priority'] }}</span>
                    @endif
                    @if (! empty($recommendation['description']))
                        <div class="detail">{{ $recommendation['description'] }}</div>
                    @endif
                    @if (! empty($recommendation['remediation']))
                        <div class="detail"><strong>Fix:</strong> {{ $recommendation['remediation'] }}</div>
                    @endif
                </div>
            @endforeach
        @endif
    @endif

    <div class="page-break"></div>

    <h2>Detailed Findings ({{ $findings->count() }})</h2>

    @forelse ($findings as $finding)
        <div class="finding">
            <h3>
                <span class="severity {{ $finding->severity }}">{{ $finding->severity }}</span>
                {{ $finding->title }}
            </h3>
            <div class="detail"><strong>Category:</strong> {{ ucfirst($finding->category) }} &middot; <strong>Confidence:</strong> {{ (int) round(((float) $finding->confidence) * 100) }}%</div>
            @if ($finding->affected_url)
                <div class="detail"><strong>Affected URL:</strong> {{ $finding->affected_url }}</div>
            @endif
            @if ($finding->cve_id)
                <div class="detail"><strong>CVE:</strong> {{ $finding->cve_id }} @if ($finding->cvss_score) &middot; <strong>CVSS:</strong> {{ $finding->cvss_score }} @endif</div>
            @endif
            @if ($finding->package)
                <div class="detail"><strong>Package:</strong> {{ $finding->package }} {{ $finding->detected_version ? '(detected '.$finding->detected_version.')' : '' }} @if ($finding->fixed_version) &middot; fixed in {{ $finding->fixed_version }} @endif</div>
            @endif
            @if ($finding->description)
                <div class="detail">{{ $finding->description }}</div>
            @endif
            @if ($finding->impact)
                <div class="detail"><strong>Impact:</strong> {{ $finding->impact }}</div>
            @endif
            @if ($finding->remediation)
                <div class="detail"><strong>Remediation:</strong> {{ $finding->remediation }}</div>
            @endif
            @if (is_array($finding->references) && count($finding->references) > 0)
                <div class="detail"><strong>References:</strong> {{ implode(', ', array_slice($finding->references, 0, 4)) }}</div>
            @endif
        </div>
    @empty
        <p class="muted">No findings were recorded for this scan.</p>
    @endforelse

    <h2>Scan Methodology</h2>
    <p class="muted" style="line-height: 1.6;">
        Sentinel AI performs non-intrusive, evidence-based checks across {{ count($scoringWeights) }} categories. Each category starts at
        100 points, and severity deductions are applied per verified finding, scaled by confidence:
        @foreach ($severityPoints as $severity => $points)
            {{ $severity }} &minus;{{ number_format($points, 0) }}{{ ! $loop->last ? ',' : '.' }}
        @endforeach
        Completed categories are combined into the overall score using fixed weights:
        @foreach ($scoringWeights as $key => $weight)
            {{ $scoringLabels[$key] ?? $key }} {{ (int) round($weight * 100) }}%{{ ! $loop->last ? ',' : '.' }}
        @endforeach
        Grades map to A (&ge;90), B (&ge;80), C (&ge;70), D (&ge;60), E (&ge;50), and F (&lt;50).
    </p>

    <h2>Limitations &amp; Disclaimer</h2>
    <p class="muted" style="line-height: 1.6;">
        This assessment covers only the checks performed during the scan window and does not replace a manual penetration test.
        Authenticated areas, business logic, client-side behavior, and third-party integrations may not be fully evaluated.
        Results are a point-in-time snapshot and may change after configuration, dependency, or infrastructure updates.
        Only scan systems you are authorized to test. Sentinel AI accepts no liability for actions taken based on this report.
    </p>

    <div class="footer">
        Sentinel AI &middot; Automated security assessment &middot; Report generated {{ $generatedAt->toIso8601String() }}<br>
        This report reflects the state of the target at the time of scanning. Re-scan regularly to detect new risks.
    </div>
</div>
</body>
</html>
