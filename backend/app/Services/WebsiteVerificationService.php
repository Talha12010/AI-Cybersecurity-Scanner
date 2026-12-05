<?php

namespace App\Services;

use App\Contracts\DnsResolver;
use App\Contracts\UrlFetcher;
use App\Models\User;
use App\Models\Website;
use App\Models\WebsiteVerification;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class WebsiteVerificationService
{
    public const METHODS = ['dns', 'http_file', 'meta_tag'];

    public function __construct(
        private readonly DnsResolver $dns,
        private readonly UrlFetcher $fetcher,
    ) {}

    /**
     * @return array{verified:bool, method:string, message:string, details:array<string,mixed>}
     */
    public function verify(Website $website, string $method, ?User $actor = null): array
    {
        if (! in_array($method, self::METHODS, true)) {
            throw new RuntimeException('Unsupported verification method.');
        }

        $details = [];
        $verified = false;
        $message = '';

        try {
            $verified = match ($method) {
                'dns' => $this->verifyDns($website, $details),
                'http_file' => $this->verifyHttpFile($website, $details),
                'meta_tag' => $this->verifyMetaTag($website, $details),
            };
            $message = $verified
                ? 'Ownership verified successfully.'
                : 'The verification token was not found. Confirm the record is published and try again.';
        } catch (RuntimeException $exception) {
            $message = $exception->getMessage();
            $details['error'] = $message;
            Log::info('Website verification failed', [
                'website_id' => $website->id,
                'method' => $method,
                'error' => $message,
            ]);
        }

        WebsiteVerification::create([
            'website_id' => $website->id,
            'method' => $method,
            'status' => $verified ? 'verified' : 'failed',
            'token' => $website->verification_token,
            'details' => $details,
            'checked_at' => now(),
        ]);

        if ($verified && ! $website->isVerified()) {
            $website->forceFill([
                'verified_at' => now(),
                'verification_method' => $method,
                'status' => 'active',
            ])->save();
        }

        AuditLogger::record(
            $verified ? 'website.verified' : 'website.verification_failed',
            $website,
            $message,
            ['method' => $method],
            $actor
        );

        return [
            'verified' => $verified,
            'method' => $method,
            'message' => $message,
            'details' => $details,
        ];
    }

    private function verifyDns(Website $website, array &$details): bool
    {
        $expected = 'sentinel-ai-verification='.$website->verification_token;
        $names = ['_sentinel-ai.'.$website->domain, $website->domain];
        $details['expected_value'] = $expected;
        $details['queried_names'] = $names;

        foreach ($names as $name) {
            $records = $this->dns->txt($name);
            $details['records'][$name] = array_map(fn ($record) => $this->maskRecord($record, $expected), $records);
            foreach ($records as $record) {
                if (hash_equals($expected, trim($record))) {
                    $details['matched_name'] = $name;

                    return true;
                }
            }
        }

        return false;
    }

    private function verifyHttpFile(Website $website, array &$details): bool
    {
        $urls = [
            'https://'.$website->domain.'/.well-known/sentinel-ai-verification.txt',
            'http://'.$website->domain.'/.well-known/sentinel-ai-verification.txt',
        ];

        foreach ($urls as $url) {
            try {
                $response = $this->fetcher->fetch($url, 512);
            } catch (RuntimeException $exception) {
                $details['attempts'][$url] = ['error' => $exception->getMessage()];

                continue;
            }
            $body = trim($response['body']);
            $details['attempts'][$url] = ['status' => $response['status'], 'matched' => false];
            if ($response['status'] === 200 && hash_equals($website->verification_token, $body)) {
                $details['attempts'][$url]['matched'] = true;

                return true;
            }
        }

        return false;
    }

    private function verifyMetaTag(Website $website, array &$details): bool
    {
        $urls = ['https://'.$website->domain.'/', 'http://'.$website->domain.'/'];
        $token = preg_quote($website->verification_token, '#');

        foreach ($urls as $url) {
            try {
                $response = $this->fetcher->fetch($url, 262144);
            } catch (RuntimeException $exception) {
                $details['attempts'][$url] = ['error' => $exception->getMessage()];

                continue;
            }

            $body = $response['body'];
            $patterns = [
                '#<meta[^>]+name=["\']sentinel-ai-verification["\'][^>]+content=["\']'.$token.'["\']#i',
                '#<meta[^>]+content=["\']'.$token.'["\'][^>]+name=["\']sentinel-ai-verification["\']#i',
            ];
            $matched = false;
            foreach ($patterns as $pattern) {
                if (preg_match($pattern, $body) === 1) {
                    $matched = true;
                    break;
                }
            }
            $details['attempts'][$url] = ['status' => $response['status'], 'matched' => $matched];
            if ($matched) {
                return true;
            }
        }

        return false;
    }

    private function maskRecord(string $record, string $expected): string
    {
        if (hash_equals($expected, trim($record))) {
            return 'sentinel-ai-verification=<token matched>';
        }

        return strlen($record) > 120 ? substr($record, 0, 120).'...' : $record;
    }
}
