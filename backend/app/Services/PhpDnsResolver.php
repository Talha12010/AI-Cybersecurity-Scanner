<?php

namespace App\Services;

use App\Contracts\DnsResolver;

class PhpDnsResolver implements DnsResolver
{
    public function txt(string $name): array
    {
        $records = @dns_get_record($name, DNS_TXT);
        if (! is_array($records)) {
            return [];
        }

        $values = [];
        foreach ($records as $record) {
            $txt = $record['txt'] ?? '';
            if (is_array($txt)) {
                $txt = implode('', $txt);
            }
            $txt = trim((string) $txt);
            if ($txt !== '') {
                $values[] = $txt;
            }
        }

        return $values;
    }
}
