<?php

namespace App\Contracts;

interface UrlFetcher
{
    /**
     * Fetch a public URL with SSRF protections.
     *
     * @return array{status:int, headers:array<string,array<int,string>>, body:string, url:string, ip:string, truncated:bool}
     */
    public function fetch(string $url, int $maxBytes = 131072): array;
}
