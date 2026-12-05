<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Report\StoreReportRequest;
use App\Http\Resources\ReportResource;
use App\Models\Report;
use App\Models\Scan;
use App\Services\AuditLogger;
use App\Services\ReportService;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 15)));

        $query = Report::query()
            ->whereHas('website', fn ($query) => $query->accessibleTo($request->user()))
            ->with('website');

        if ($websiteId = $request->integer('website_id')) {
            $query->where('website_id', $websiteId);
        }

        if ($type = $request->string('type')->toString()) {
            $query->where('type', $type);
        }

        $reports = $query->latest('created_at')->paginate($perPage);

        return $this->paginated($reports, ReportResource::class);
    }

    public function store(
        StoreReportRequest $request,
        Scan $scan,
        ReportService $reports,
        SubscriptionService $subscriptions,
    ): JsonResponse {
        $this->authorize('view', $scan);

        $format = $request->string('format')->toString();

        if ($format === 'pdf' && ! $subscriptions->canGeneratePdf($request->user())) {
            return $this->error('PDF reports are available on the Professional plan and above.', 403, 'plan_required');
        }

        $report = $format === 'pdf'
            ? $reports->generatePdf($scan, $request->user())
            : $reports->generateCsv($scan, $request->user());

        return $this->success(
            new ReportResource($report->load('website')),
            'Report generated.',
            201,
        );
    }

    public function download(Request $request, Report $report): JsonResponse|StreamedResponse
    {
        $this->authorize('download', $report);

        if ($report->status !== 'completed' || ! $report->file_path || ! Storage::disk('local')->exists($report->file_path)) {
            return $this->error('The report file is not available.', 404, 'report_not_found');
        }

        AuditLogger::record('report.downloaded', $report, 'Report downloaded', [
            'type' => $report->type,
        ], $request->user());

        return Storage::disk('local')->download($report->file_path, $report->downloadName());
    }

    public function destroy(Request $request, Report $report): JsonResponse
    {
        $this->authorize('view', $report);

        if ($report->file_path) {
            Storage::disk('local')->delete($report->file_path);
        }

        $report->delete();

        AuditLogger::record('report.deleted', $report, 'Report deleted', [], $request->user());

        return $this->success(null, 'Report deleted.');
    }
}
