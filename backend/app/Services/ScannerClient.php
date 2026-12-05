<?php

namespace App\Services;

use App\Models\Scan;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class ScannerException extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 0)
    {
        parent::__construct($message);
    }
}

class ScannerClient
{
    public function start(Scan $scan): array
    {
        $scan->loadMissing('website');

        $payload = [
            'scan_id' => (string) $scan->id,
            'website_id' => $scan->website_id,
            'url' => $scan->website->url,
            'hostname' => $scan->website->domain,
            'authorization_confirmed' => true,
            'callback_url' => config('services.scanner.callback_url'),
            'callback_token' => config('services.scanner.callback_token'),
            'options' => [
                'modules' => $scan->modules ?: null,
                'enable_active_checks' => true,
            ],
        ];

        return $this->call('post', '/api/v1/scans', $payload, allowConflict: true);
    }

    public function status(int|string $scanId): array
    {
        return $this->call('get', '/api/v1/scans/'.rawurlencode((string) $scanId));
    }

    public function cancel(int|string $scanId): array
    {
        return $this->call('post', '/api/v1/scans/'.rawurlencode((string) $scanId).'/cancel');
    }

    public function modules(): array
    {
        return $this->call('get', '/api/v1/modules');
    }

    public function health(): array
    {
        return $this->call('get', '/health');
    }

    private function client(): PendingRequest
    {
        $baseUrl = (string) config('services.scanner.url');
        if ($baseUrl === '') {
            throw new ScannerException('Scanner service URL is not configured.', 503);
        }

        return Http::baseUrl($baseUrl)
            ->withHeaders([
                'X-API-Key' => (string) config('services.scanner.api_key'),
                'Accept' => 'application/json',
            ])
            ->timeout((int) config('services.scanner.timeout', 30))
            ->connectTimeout(5);
    }

    private function call(string $method, string $path, array $payload = [], bool $allowConflict = false): array
    {
        try {
            $response = $this->client()->{$method}($path, $payload);
        } catch (ConnectionException $exception) {
            throw new ScannerException('The scanning service is unreachable. Please try again shortly.', 503);
        }

        if ($response->successful()) {
            return $response->json() ?? [];
        }

        if ($allowConflict && $response->status() === 409) {
            return $response->json() ?? [];
        }

        $message = $response->json('detail')
            ?? $response->json('message')
            ?? 'The scanning service rejected the request.';

        throw new ScannerException(is_string($message) ? $message : 'Scanner request failed.', $response->status());
    }
}
