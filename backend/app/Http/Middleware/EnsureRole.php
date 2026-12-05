<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Authentication required.',
                'error' => ['code' => 'unauthenticated'],
            ], 401);
        }

        if (! $user->hasRole($roles)) {
            return response()->json([
                'success' => false,
                'message' => 'You do not have permission to perform this action.',
                'error' => ['code' => 'forbidden'],
            ], 403);
        }

        return $next($request);
    }
}
