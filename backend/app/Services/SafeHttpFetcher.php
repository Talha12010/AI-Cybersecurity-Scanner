<?php

namespace App\Services;

use App\Contracts\UrlFetcher;
use RuntimeException;

class SafeHttpFetcher implements UrlFetcher
{
    private const ALLOWED_PORTS = [80, 443];

    private const BLOCKED_HOSTNAMES = [
        'localhost',
        'localhost.localdomain',
        'metadata',
        'metadata.google.internal',
        'metadata.goog',
        'instance-data',
        'kubernetes',
        'kubernetes.default',
        'kubernetes.default.svc',
    ];

    private const BLOCKED_SUFFIXES = [
        '.localhost',
        '.local',
        '.localdomain',
        '.internal',
        '.intranet',
        '.lan',
        '.home.arpa',
        '.corp',
        '.private',
        '.svc',
        '.cluster.local',
    ];

    private const BLOCKED_IPS = [
        '169.254.169.254',
        '169.254.170.2',
        '100.100.100.200',
        '192.0.0.192',
        'fd00:ec2::254',
    ];

    public function fetch(string $url, int $maxBytes = 131072): array
    {
        $currentUrl = $url;
        $redirects = 0;

        while (true) {
            $parts = $this->validatePublicUrl($currentUrl);
            $ips = $this->resolve($parts['host']);
            $ip = $this->pickAddress($ips);
            $result = $this->request($currentUrl, $parts, $ip, $maxBytes);

            if (in_array($result['status'], [301, 302, 303, 307, 308], true)) {
                $location = $result['headers']['location'][0] ?? null;
                if ($location) {
                    if ($redirects >= 3) {
                        throw new RuntimeException('Too many redirects while fetching the verification URL.');
                    }
                    $currentUrl = $this->resolveRedirect($currentUrl, $location);
                    $redirects++;

                    continue;
                }
            }

            $result['url'] = $currentUrl;

            return $result;
        }
    }

    /**
     * Validate that a URL is a public HTTP(S) URL. Throws on violations.
     *
     * @return array{scheme:string, host:string, port:int, path:string, query:string}
     */
    public function validatePublicUrl(string $url): array
    {
        if (! is_string($url) || strlen($url) > 2048) {
            throw new RuntimeException('The URL is missing or too long.');
        }

        $parts = parse_url(trim($url));
        if (! is_array($parts) || empty($parts['host'])) {
            throw new RuntimeException('The URL is not valid.');
        }

        $scheme = strtolower($parts['scheme'] ?? '');
        if (! in_array($scheme, ['http', 'https'], true)) {
            throw new RuntimeException('Only http and https URLs are supported.');
        }

        if (isset($parts['user']) || isset($parts['pass'])) {
            throw new RuntimeException('URLs containing credentials are not allowed.');
        }

        $host = strtolower(rtrim($parts['host'], '.'));
        $host = $this->normalizeHost($host);
        $this->assertHostnameAllowed($host);

        $port = (int) ($parts['port'] ?? ($scheme === 'https' ? 443 : 80));
        if (! in_array($port, self::ALLOWED_PORTS, true)) {
            throw new RuntimeException('Only standard HTTP and HTTPS ports are allowed.');
        }

        $isIp = filter_var($host, FILTER_VALIDATE_IP) !== false;
        if (! $isIp) {
            $ips = $this->resolve($host);
            foreach ($ips as $ip) {
                if ($this->isForbiddenIp($ip)) {
                    throw new RuntimeException('The URL resolves to a non-public network address.');
                }
            }
        } elseif ($this->isForbiddenIp($host)) {
            throw new RuntimeException('Private, loopback and reserved addresses cannot be fetched.');
        }

        return [
            'scheme' => $scheme,
            'host' => $host,
            'port' => $port,
            'path' => $parts['path'] ?? '/',
            'query' => isset($parts['query']) ? '?'.$parts['query'] : '',
        ];
    }

    private function normalizeHost(string $host): string
    {
        if (function_exists('idn_to_ascii')) {
            $ascii = idn_to_ascii($host, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46);
            if (is_string($ascii) && $ascii !== '') {
                return strtolower($ascii);
            }
        }

        return $host;
    }

    private function assertHostnameAllowed(string $host): void
    {
        if (in_array($host, self::BLOCKED_HOSTNAMES, true)) {
            throw new RuntimeException('This hostname is not allowed.');
        }

        foreach (self::BLOCKED_SUFFIXES as $suffix) {
            if ($host === ltrim($suffix, '.') || str_ends_with($host, $suffix)) {
                throw new RuntimeException('Internal hostnames cannot be verified.');
            }
        }

        if (filter_var($host, FILTER_VALIDATE_IP) === false) {
            if (! str_contains($host, '.')) {
                throw new RuntimeException('Single-label hostnames are not allowed.');
            }
            if (! preg_match('/^[a-z0-9]([a-z0-9\-_.]{0,251}[a-z0-9])?$/', $host)) {
                throw new RuntimeException('The hostname format is invalid.');
            }
        }
    }

    /**
     * @return array<int,string>
     */
    public function resolve(string $host): array
    {
        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return [$host];
        }

        $ips = [];
        $records = @dns_get_record($host, DNS_A | DNS_AAAA);
        if (is_array($records)) {
            foreach ($records as $record) {
                if (! empty($record['ip'])) {
                    $ips[] = $record['ip'];
                }
                if (! empty($record['ipv6'])) {
                    $ips[] = $record['ipv6'];
                }
            }
        }

        if ($ips === []) {
            $ipv4 = @gethostbynamel($host);
            if (is_array($ipv4)) {
                $ips = $ipv4;
            }
        }

        $ips = array_values(array_unique(array_filter($ips, fn ($ip) => filter_var($ip, FILTER_VALIDATE_IP) !== false)));
        if ($ips === []) {
            throw new RuntimeException('The hostname could not be resolved.');
        }

        return $ips;
    }

    public function isForbiddenIp(string $ip): bool
    {
        if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
            return true;
        }

        if (in_array($ip, self::BLOCKED_IPS, true)) {
            return true;
        }

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
            return true;
        }

        $packed = inet_pton($ip);
        if ($packed === false) {
            return true;
        }

        if (strlen($packed) === 4) {
            $octets = array_values(unpack('C4', $packed));
            if ($octets[0] === 100 && $octets[1] >= 64 && $octets[1] <= 127) {
                return true;
            }
            if ($octets[0] === 198 && in_array($octets[1], [18, 19], true)) {
                return true;
            }
            if ($octets[0] >= 240) {
                return true;
            }

            return false;
        }

        if ($packed === inet_pton('::') || $packed === inet_pton('::1')) {
            return true;
        }

        $first = ord($packed[0]);
        if (($first & 0xFE) === 0xFC) {
            return true;
        }
        if ($first === 0xFE && (ord($packed[1]) & 0xC0) === 0x80) {
            return true;
        }
        if ($first === 0xFF) {
            return true;
        }

        $prefix = substr($packed, 0, 12);
        if ($prefix === str_repeat("\0", 10)."\xFF\xFF") {
            $mapped = implode('.', array_values(unpack('C4', substr($packed, 12, 4))));

            return $this->isForbiddenIp($mapped);
        }

        return false;
    }

    /**
     * @param  array<int,string>  $ips
     */
    private function pickAddress(array $ips): string
    {
        foreach ($ips as $ip) {
            if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
                return $ip;
            }
        }

        return $ips[0];
    }

    private function resolveRedirect(string $baseUrl, string $location): string
    {
        if (preg_match('#^https?://#i', $location)) {
            return $location;
        }

        $parts = parse_url($baseUrl);
        $scheme = $parts['scheme'] ?? 'https';
        $host = $parts['host'] ?? '';
        $port = isset($parts['port']) ? ':'.$parts['port'] : '';

        if (str_starts_with($location, '//')) {
            return $scheme.':'.$location;
        }
        if (str_starts_with($location, '/')) {
            return $scheme.'://'.$host.$port.$location;
        }

        $directory = rtrim(dirname($parts['path'] ?? '/'), '/');

        return $scheme.'://'.$host.$port.$directory.'/'.ltrim($location, '/');
    }

    /**
     * @param  array{scheme:string, host:string, port:int, path:string, query:string}  $parts
     * @return array{status:int, headers:array<string,array<int,string>>, body:string, ip:string, truncated:bool}
     */
    private function request(string $url, array $parts, string $ip, int $maxBytes): array
    {
        $headers = [];
        $body = '';
        $truncated = false;

        $resolveAddress = str_contains($ip, ':') ? '['.$ip.']' : $ip;
        $pinned = $parts['host'].':'.$parts['port'].':'.$resolveAddress;

        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_TIMEOUT => 12,
            CURLOPT_USERAGENT => 'SentinelAI-Verifier/1.0 (+https://sentinel.ai)',
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_RESOLVE => [$pinned],
            CURLOPT_HTTPHEADER => ['Accept: text/plain, text/html;q=0.9, */*;q=0.5', 'Cache-Control: no-cache'],
            CURLOPT_HEADERFUNCTION => function ($handle, string $line) use (&$headers): int {
                $length = strlen($line);
                $trimmed = trim($line);
                if ($trimmed === '' || str_starts_with($trimmed, 'HTTP/')) {
                    return $length;
                }
                $pair = explode(':', $trimmed, 2);
                if (count($pair) === 2) {
                    $name = strtolower(trim($pair[0]));
                    $headers[$name][] = trim($pair[1]);
                }

                return $length;
            },
            CURLOPT_WRITEFUNCTION => function ($handle, string $data) use (&$body, &$truncated, $maxBytes): int {
                $remaining = $maxBytes - strlen($body);
                if ($remaining > 0) {
                    $body .= substr($data, 0, $remaining);
                }
                if (strlen($body) >= $maxBytes) {
                    $truncated = true;
                }

                return strlen($data);
            },
        ]);

        $ok = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($ok === false && $status === 0) {
            throw new RuntimeException('Could not fetch the verification URL: '.($error ?: 'connection failed'));
        }

        return [
            'status' => $status,
            'headers' => $headers,
            'body' => $body,
            'ip' => $ip,
            'truncated' => $truncated,
        ];
    }
}
