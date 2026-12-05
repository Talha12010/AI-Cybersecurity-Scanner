<?php

namespace App\Providers;

use App\Contracts\AiProvider;
use App\Contracts\DnsResolver;
use App\Contracts\UrlFetcher;
use App\Models\Report;
use App\Models\Scan;
use App\Models\ScheduledScan;
use App\Models\Vulnerability;
use App\Models\Website;
use App\Policies\ReportPolicy;
use App\Policies\ScanPolicy;
use App\Policies\ScheduledScanPolicy;
use App\Policies\VulnerabilityPolicy;
use App\Policies\WebsitePolicy;
use App\Services\Ai\OpenAiCompatibleProvider;
use App\Services\Ai\RuleBasedProvider;
use App\Services\PhpDnsResolver;
use App\Services\SafeHttpFetcher;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(DnsResolver::class, PhpDnsResolver::class);
        $this->app->bind(UrlFetcher::class, SafeHttpFetcher::class);

        $this->app->bind(AiProvider::class, function (): AiProvider {
            $provider = strtolower((string) config('services.ai.provider'));
            $apiKey = (string) config('services.ai.api_key');

            if ($provider !== 'none' && $provider !== '' && $apiKey !== '') {
                return new OpenAiCompatibleProvider;
            }

            return new RuleBasedProvider;
        });
    }

    public function boot(): void
    {
        JsonResource::withoutWrapping();

        Gate::policy(Website::class, WebsitePolicy::class);
        Gate::policy(Scan::class, ScanPolicy::class);
        Gate::policy(Vulnerability::class, VulnerabilityPolicy::class);
        Gate::policy(Report::class, ReportPolicy::class);
        Gate::policy(ScheduledScan::class, ScheduledScanPolicy::class);

        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(90)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('auth', function (Request $request) {
            return Limit::perMinute(6)->by($request->ip());
        });

        RateLimiter::for('scans', function (Request $request) {
            return Limit::perMinute(12)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('ai', function (Request $request) {
            return Limit::perMinute(20)->by($request->user()?->id ?: $request->ip());
        });

        RateLimiter::for('verification', function (Request $request) {
            return Limit::perMinute(5)->by($request->user()?->id ?: $request->ip());
        });

        Password::defaults(function () {
            return Password::min(10)
                ->letters()
                ->mixedCase()
                ->numbers()
                ->symbols();
        });

        ResetPassword::createUrlUsing(function ($user, string $token) {
            return rtrim(config('app.frontend_url', 'http://localhost:5173'), '/')
                .'/reset-password?token='.urlencode($token).'&email='.urlencode($user->email);
        });
    }
}
