<?php

namespace App\Http\Controllers\Api\V1\Internal;

use App\Http\Controllers\Controller;
use App\Models\Scan;
use App\Services\ScanResultProcessor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ScannerCallbackController extends Controller
{
    public function __invoke(Request $request, ScanResultProcessor $processor): JsonResponse
    {
        $data = $request->validate([
            'scan_id' => ['required', 'integer'],
            'status' => ['required', 'string', Rule::in(['queued', 'running', 'completed', 'failed', 'cancelled'])],
            'progress' => ['nullable', 'integer', 'min:0', 'max:100'],
            'current_module' => ['nullable', 'string', 'max:100'],
            'message' => ['nullable', 'string', 'max:2000'],
            'result' => ['nullable', 'array'],
            'error' => ['nullable', 'string', 'max:5000'],
        ]);

        $scan = Scan::find($data['scan_id']);

        if (! $scan) {
            return $this->error('Unknown scan.', 404, 'scan_not_found');
        }

        match ($data['status']) {
            'running' => $processor->handleProgress($scan, $data),
            'completed' => $processor->handleCompleted($scan, $data),
            'failed' => $processor->handleFailed($scan, $data['error'] ?? $data['message'] ?? 'The scanner reported a failure.'),
            'cancelled' => $processor->handleCancelled($scan),
            default => null,
        };

        $scan->refresh();

        return $this->success([
            'scan_id' => $scan->id,
            'status' => $scan->status,
            'progress' => $scan->progress,
        ], 'Callback processed.');
    }
}
