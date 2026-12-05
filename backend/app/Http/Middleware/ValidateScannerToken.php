<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ValidateScannerToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('services.scanner.callback_token');
        $provided = (string) $request->header('X-Scanner-Token', '');

        if ($expected === '' || ! hash_equals($expected, $provided)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid scanner callback token.',
                'error' => ['code' => 'invalid_scanner_token'],
            ], 401);
        }

        return $next($request);
    }
}
