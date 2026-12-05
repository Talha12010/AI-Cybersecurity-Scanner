import ipaddress

import pytest

from app.core.ssrf import (
    SSRFError,
    is_forbidden_ip,
    parse_target,
    resolve_and_validate,
)


class FakeResolver:
    def __init__(self, answers: dict[str, list[str]]):
        self.answers = answers

    async def resolve(self, name, record_type):
        values = self.answers.get(f"{name}:{record_type}", [])
        if not values:
            import dns.resolver

            raise dns.resolver.NoAnswer
        return [type("Record", (), {"address": value})() for value in values]


def test_private_and_reserved_ips_are_blocked():
    blocked = [
        "127.0.0.1",
        "10.0.0.1",
        "172.16.5.4",
        "192.168.1.10",
        "169.254.169.254",
        "100.100.100.200",
        "100.64.0.1",
        "0.0.0.0",
        "::1",
        "fd00::1",
        "fe80::1",
    ]
    for address in blocked:
        assert is_forbidden_ip(address) is True, address


def test_public_ips_are_allowed():
    for address in ("8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111"):
        assert is_forbidden_ip(address) is False, address


def test_ipv4_mapped_ipv6_loopback_is_blocked():
    assert is_forbidden_ip("::ffff:127.0.0.1") is True


def test_parse_target_rejects_dangerous_urls():
    with pytest.raises(SSRFError):
        parse_target("ftp://example.com/")
    with pytest.raises(SSRFError):
        parse_target("http://user:pass@example.com/")
    with pytest.raises(SSRFError):
        parse_target("http://example.com:8080/")
    with pytest.raises(SSRFError):
        parse_target("http://localhost/")
    with pytest.raises(SSRFError):
        parse_target("http://metadata.google.internal/")
    with pytest.raises(SSRFError):
        parse_target("http://intranet.local/")


def test_parse_target_accepts_public_http_and_https():
    scheme, hostname, path, port = parse_target("https://example.com/path?q=1")
    assert (scheme, hostname, path, port) == ("https", "example.com", "/path", 443)
    scheme, hostname, _, port = parse_target("http://example.com/")
    assert (scheme, port) == ("http", 80)


async def test_resolution_rejects_private_ip():
    resolver = FakeResolver({"example.com:A": ["10.0.0.5"]})
    with pytest.raises(SSRFError):
        await resolve_and_validate("https://example.com/", resolver=resolver)


async def test_resolution_rejects_mixed_public_and_private_answers():
    resolver = FakeResolver({"example.com:A": ["93.184.216.34", "192.168.0.1"]})
    with pytest.raises(SSRFError):
        await resolve_and_validate("https://example.com/", resolver=resolver)


async def test_resolution_accepts_public_addresses():
    resolver = FakeResolver({"example.com:A": ["93.184.216.34"]})
    target = await resolve_and_validate("https://example.com/", resolver=resolver)
    assert target.pinned_ip == "93.184.216.34"
    assert ipaddress.ip_address(target.pinned_ip).is_global


async def test_resolution_fails_for_unknown_host():
    resolver = FakeResolver({})
    with pytest.raises(SSRFError):
        await resolve_and_validate("https://does-not-exist.example/", resolver=resolver)
