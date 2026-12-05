<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ScannerClient;
use App\Services\ScannerException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController extends Controller
{
    public function index(ScannerClient $scanner): JsonResponse
    {
        $database = true;
        try {
            DB::select('select 1');
        } catch (Throwable) {
            $database = false;
        }

        $scannerStatus = 'unavailable';
        try {
            $scanner->health();
            $scannerStatus = 'ok';
        } catch (ScannerException) {
            $scannerStatus = 'unavailable';
        }

        $status = $database ? 'ok' : 'degraded';

        return $this->success([
            'status' => $status,
            'database' => $database,
            'scanner' => $scannerStatus,
            'timestamp' => now()->toIso8601String(),
        ], 'Sentinel AI is running.');
    }
}
