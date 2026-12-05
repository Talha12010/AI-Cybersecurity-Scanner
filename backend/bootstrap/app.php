<?php

use App\Http\Middleware\EnsureAccountActive;
use App\Http\Middleware\EnsureEmailVerified;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\ValidateScannerToken;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'role' => EnsureRole::class,
            'verified.api' => EnsureEmailVerified::class,
            'scanner.token' => ValidateScannerToken::class,
            'account.active' => EnsureAccountActive::class,
        ]);

        $middleware->api(append: [
            EnsureAccountActive::class,
        ]);

        $middleware->throttleApi('api');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (Throwable $exception, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            $error = fn (string $message, int $status, string $code, ?array $details = null): JsonResponse => response()->json([
                'success' => false,
                'message' => $message,
                'error' => array_filter([
                    'code' => $code,
                    'details' => $details,
                ], fn ($value) => $value !== null),
            ], $status);

            if ($exception instanceof ValidationException) {
                return $error(
                    'The submitted data is invalid.',
                    422,
                    'validation_failed',
                    $exception->errors(),
                );
            }

            if ($exception instanceof AuthenticationException) {
                return $error('Authentication is required to access this resource.', 401, 'unauthenticated');
            }

            if ($exception instanceof AuthorizationException || $exception instanceof AccessDeniedHttpException) {
                return $error(
                    $exception->getMessage() ?: 'You do not have permission to perform this action.',
                    403,
                    'forbidden',
                );
            }

            if ($exception instanceof ModelNotFoundException || $exception instanceof NotFoundHttpException) {
                return $error('The requested resource was not found.', 404, 'not_found');
            }

            if ($exception instanceof ThrottleRequestsException) {
                return $error('Too many requests. Please slow down and try again.', 429, 'too_many_requests')
                    ->header('Retry-After', (string) ($exception->getHeaders()['Retry-After'] ?? 60));
            }

            if ($exception instanceof HttpExceptionInterface) {
                $status = $exception->getStatusCode();

                return response()->json([
                    'success' => false,
                    'message' => $exception->getMessage() ?: (Response::$statusTexts[$status] ?? 'Request failed.'),
                    'error' => ['code' => 'http_error'],
                ], $status, $exception->getHeaders());
            }

            return $error(
                config('app.debug') ? $exception->getMessage() : 'An unexpected error occurred. Please try again.',
                500,
                'server_error',
            );
        });
    })->create();
