<?php

namespace App\Contracts;

interface DnsResolver
{
    /**
     * @return array<int,string>
     */
    public function txt(string $name): array;
}
