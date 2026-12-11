<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\SystemSetting;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminModuleController extends Controller
{
    public const MODULES = [
        'ssl' => [
            'name' => 'TLS / SSL',
            'category' => 'transport',
            'description' => 'Certificate validity, chain, hostname match, expiry, HTTPS redirection and TLS protocol versions.',
        ],
        'headers' => [
            'name' => 'Security headers',
            'category' => 'browser',
            'description' => 'HSTS, Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy and related headers.',
        ],
        'configuration' => [
            'name' => 'Configuration',
            'category' => 'exposure',
            'description' => 'Directory listing, exposed environment and backup files, debug mode, cookie attributes and allowed HTTP methods.',
        ],
        'dependencies' => [
            'name' => 'Dependencies',
            'category' => 'supply-chain',
            'description' => 'CMS and JavaScript library version detection matched against OSV, NVD and vendor advisories.',
        ],
        'vulnerabilities' => [
            'name' => 'Web vulnerabilities',
            'category' => 'application',
            'description' => 'Passive, non-destructive checks for CORS, mixed content, unsafe redirects and reflected input markers.',
        ],
        'dns' => [
            'name' => 'DNS & email',
            'category' => 'infrastructure',
            'description' => 'SPF, DMARC, DKIM, DNSSEC and mail-related DNS records.',
        ],
    ];

    public function index(): JsonResponse
    {
        return $this->success($this->modules());
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'modules' => ['required', 'array'],
            'modules.*' => ['boolean'],
        ]);

        $unknown = array_diff(array_keys($validated['modules']), array_keys(self::MODULES));
        if ($unknown !== []) {
            return $this->error('Unknown modules: '.implode(', ', $unknown).'.', 422, 'invalid_modules');
        }

        $enabled = array_merge($this->enabled(), $validated['modules']);

        SystemSetting::set(
            'scanner_modules',
            $enabled,
            'json',
            'scanner',
            'Globally enabled scanning modules',
            false,
        );

        AuditLogger::record('admin.modules_updated', null, 'Scanning modules updated', [
            'modules' => $validated['modules'],
        ], $request->user());

        return $this->success($this->modules(), 'Scanning modules updated.');
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function modules(): array
    {
        $enabled = $this->enabled();

        return collect(self::MODULES)
            ->map(fn (array $module, string $key) => array_merge(['key' => $key], $module, [
                'enabled' => (bool) ($enabled[$key] ?? true),
            ]))
            ->values()
            ->all();
    }

    /**
     * @return array<string, bool>
     */
    private function enabled(): array
    {
        $stored = SystemSetting::get('scanner_modules', []);

        return is_array($stored) ? $stored : [];
    }
}
