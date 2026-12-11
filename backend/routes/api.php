<?php

use App\Http\Controllers\Api\V1\Admin\AdminAuditLogController;
use App\Http\Controllers\Api\V1\Admin\AdminModuleController;
use App\Http\Controllers\Api\V1\Admin\AdminPlanController;
use App\Http\Controllers\Api\V1\Admin\AdminScanController;
use App\Http\Controllers\Api\V1\Admin\AdminSettingController;
use App\Http\Controllers\Api\V1\Admin\AdminStatsController;
use App\Http\Controllers\Api\V1\Admin\AdminUserController;
use App\Http\Controllers\Api\V1\Admin\AdminWebsiteController;
use App\Http\Controllers\Api\V1\AiAnalysisController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\Internal\ScannerCallbackController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\ScanController;
use App\Http\Controllers\Api\V1\ScheduledScanController;
use App\Http\Controllers\Api\V1\SubscriptionController;
use App\Http\Controllers\Api\V1\TeamController;
use App\Http\Controllers\Api\V1\TwoFactorController;
use App\Http\Controllers\Api\V1\VulnerabilityController;
use App\Http\Controllers\Api\V1\WebsiteController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('health', [HealthController::class, 'index'])->name('health');
    Route::get('plans', [SubscriptionController::class, 'plans'])->name('plans.index');

    Route::post('internal/scanner/callback', ScannerCallbackController::class)
        ->middleware('scanner.token')
        ->name('internal.scanner.callback');

    Route::prefix('auth')->group(function () {
        Route::post('register', [AuthController::class, 'register'])->middleware('throttle:auth');
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:auth');
        Route::post('two-factor/challenge', [AuthController::class, 'twoFactorChallenge'])->middleware('throttle:auth');
        Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:auth');
        Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:auth');
        Route::get('email/verify/{id}/{hash}', [AuthController::class, 'verifyEmail'])
            ->middleware(['signed', 'throttle:verification'])
            ->name('verification.verify');

        Route::middleware('auth:sanctum')->group(function () {
            Route::post('logout', [AuthController::class, 'logout']);
            Route::get('me', [AuthController::class, 'me']);
            Route::post('email/verification-notification', [AuthController::class, 'resendVerification'])
                ->middleware('throttle:verification');

            Route::prefix('2fa')->group(function () {
                Route::post('enable', [TwoFactorController::class, 'enable']);
                Route::post('confirm', [TwoFactorController::class, 'confirm']);
                Route::post('disable', [TwoFactorController::class, 'disable']);
                Route::post('recovery-codes', [TwoFactorController::class, 'recoveryCodes']);
            });
        });
    });

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

        Route::put('profile', [ProfileController::class, 'update']);
        Route::put('profile/password', [ProfileController::class, 'updatePassword']);
        Route::delete('profile', [ProfileController::class, 'destroy']);

        Route::get('subscription', [SubscriptionController::class, 'show']);
        Route::post('subscription/change', [SubscriptionController::class, 'change']);
        Route::post('subscription/cancel', [SubscriptionController::class, 'cancel']);

        Route::get('notifications', [NotificationController::class, 'index']);
        Route::get('notifications/unread-count', [NotificationController::class, 'unreadCount']);
        Route::post('notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::delete('notifications/clear-read', [NotificationController::class, 'clearRead']);
        Route::post('notifications/{notification}/read', [NotificationController::class, 'markRead']);
        Route::delete('notifications/{notification}', [NotificationController::class, 'destroy']);

        Route::get('team', [TeamController::class, 'index']);
        Route::post('team', [TeamController::class, 'store']);
        Route::patch('team/{teamMember}', [TeamController::class, 'update']);
        Route::delete('team/{teamMember}', [TeamController::class, 'destroy']);

        Route::middleware('verified.api')->group(function () {
            Route::apiResource('websites', WebsiteController::class);
            Route::get('websites/{website}/verification', [WebsiteController::class, 'verification']);
            Route::post('websites/{website}/verify', [WebsiteController::class, 'verify']);
            Route::get('websites/{website}/analytics', [WebsiteController::class, 'analytics']);

            Route::get('scans', [ScanController::class, 'index']);
            Route::post('scans', [ScanController::class, 'store'])->middleware('throttle:scans');
            Route::get('scans/{scan}', [ScanController::class, 'show']);
            Route::get('scans/{scan}/status', [ScanController::class, 'status']);
            Route::post('scans/{scan}/pause', [ScanController::class, 'pause']);
            Route::post('scans/{scan}/resume', [ScanController::class, 'resume']);
            Route::post('scans/{scan}/cancel', [ScanController::class, 'cancel']);
            Route::post('scans/{scan}/retry', [ScanController::class, 'retry'])->middleware('throttle:scans');
            Route::get('scans/{scan}/findings', [ScanController::class, 'findings']);

            Route::post('scans/{scan}/ai-analysis', [AiAnalysisController::class, 'analyzeScan'])->middleware('throttle:ai');
            Route::get('scans/{scan}/ai-analyses', [AiAnalysisController::class, 'scanAnalyses']);
            Route::post('vulnerabilities/{vulnerability}/ai-analysis', [AiAnalysisController::class, 'analyzeVulnerability'])->middleware('throttle:ai');
            Route::get('vulnerabilities/{vulnerability}/ai-analyses', [AiAnalysisController::class, 'vulnerabilityAnalyses']);

            Route::get('vulnerabilities', [VulnerabilityController::class, 'index']);
            Route::post('websites/{website}/vulnerabilities', [VulnerabilityController::class, 'storeManual']);
            Route::get('vulnerabilities/{vulnerability}', [VulnerabilityController::class, 'show']);
            Route::patch('vulnerabilities/{vulnerability}', [VulnerabilityController::class, 'update']);

            Route::get('reports', [ReportController::class, 'index']);
            Route::post('scans/{scan}/reports', [ReportController::class, 'store']);
            Route::get('reports/{report}/download', [ReportController::class, 'download'])->name('reports.download');
            Route::delete('reports/{report}', [ReportController::class, 'destroy']);

            Route::apiResource('scheduled-scans', ScheduledScanController::class)
                ->parameters(['scheduled-scans' => 'scheduledScan']);
            Route::post('scheduled-scans/{scheduledScan}/run', [ScheduledScanController::class, 'runNow'])
                ->middleware('throttle:scans');
        });

        Route::prefix('admin')->middleware('role:super_admin')->group(function () {
            Route::get('stats', [AdminStatsController::class, 'index']);
            Route::get('users', [AdminUserController::class, 'index']);
            Route::get('users/{user}', [AdminUserController::class, 'show']);
            Route::patch('users/{user}', [AdminUserController::class, 'update']);
            Route::delete('users/{user}', [AdminUserController::class, 'destroy']);
            Route::get('websites', [AdminWebsiteController::class, 'index']);
            Route::get('websites/{website}', [AdminWebsiteController::class, 'show']);
            Route::get('scans', [AdminScanController::class, 'index']);
            Route::get('scans/{scan}', [AdminScanController::class, 'show']);
            Route::get('plans', [AdminPlanController::class, 'index']);
            Route::put('plans/{plan}', [AdminPlanController::class, 'update']);
            Route::get('modules', [AdminModuleController::class, 'index']);
            Route::put('modules', [AdminModuleController::class, 'update']);
            Route::get('settings', [AdminSettingController::class, 'index']);
            Route::put('settings', [AdminSettingController::class, 'update']);
            Route::get('audit-logs', [AdminAuditLogController::class, 'index']);
        });
    });
});
