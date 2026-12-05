"""SSRF protection primitives.

Every outbound request made by the scanner goes through
:func:`resolve_and_validate`. The returned IP is the exact address the HTTP
client connects to (DNS pinning), which eliminates DNS-rebinding attacks:
the hostname is never resolved a second time by the socket layer.
"""

from __future__ import annotations

import asyncio
import ipaddress
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import dns.asyncresolver
import dns.exception

from app.core.config import settings

BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
    "metadata",
    "metadata.google.internal",
    "metadata.goog",
    "instance-data",
    "instance-data.ec2.internal",
    "kubernetes",
    "kubernetes.default",
    "kubernetes.default.svc",
}

BLOCKED_HOST_SUFFIXES = (
    ".localhost",
    ".local",
    ".localdomain",
    ".internal",
    ".intranet",
    ".lan",
    ".home.arpa",
    ".corp",
    ".private",
    ".svc",
    ".cluster.local",
)

# Explicit cloud metadata endpoints (in addition to link-local range checks).
BLOCKED_IPS = {
    ipaddress.ip_address("169.254.169.254"),
    ipaddress.ip_address("169.254.170.2"),
    ipaddress.ip_address("100.100.100.200"),
    ipaddress.ip_address("192.0.0.192"),
    ipaddress.ip_address("fd00:ec2::254"),
    ipaddress.ip_address("fd00:ec2::23"),
}

_HOSTNAME_RE = re.compile(r"^[a-z0-9]([a-z0-9\-_.]{0,251}[a-z0-9])?$")


class SSRFError(Exception):
    """Raised when a URL or hostname fails outbound request validation."""


@dataclass
class ResolvedTarget:
    url: str
    scheme: str
    hostname: str
    port: int
    ips: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = field(default_factory=list)

    @property
    def pinned_ip(self) -> str:
        for ip in self.ips:
            if isinstance(ip, ipaddress.IPv4Address):
                return str(ip)
        return str(self.ips[0])

    @property
    def is_ip_literal(self) -> bool:
        try:
            ipaddress.ip_address(self.hostname)
            return True
        except ValueError:
            return False


def normalize_hostname(hostname: str) -> str:
    hostname = (hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise SSRFError("Hostname is empty")
    try:
        hostname = hostname.encode("idna").decode("ascii").lower()
    except UnicodeError as exc:  # pragma: no cover - unusual IDN inputs
        raise SSRFError("Hostname is not a valid internationalized domain name") from exc
    return hostname


def is_forbidden_ip(ip: str | ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Return True when an IP must never be contacted by the scanner."""

    try:
        address = ipaddress.ip_address(ip) if not isinstance(ip, (ipaddress.IPv4Address, ipaddress.IPv6Address)) else ip
    except ValueError:
        return True

    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        return is_forbidden_ip(address.ipv4_mapped)

    if address in BLOCKED_IPS:
        return True
    if (
        address.is_private
        or address.is_loopback
        or address.is_link_local
        or address.is_multicast
        or address.is_reserved
        or address.is_unspecified
    ):
        return True
    if not address.is_global:
        return True
    return False


def _validate_hostname(hostname: str) -> None:
    if hostname in BLOCKED_HOSTNAMES:
        raise SSRFError(f"Hostname '{hostname}' is not allowed")
    for suffix in BLOCKED_HOST_SUFFIXES:
        if hostname == suffix.lstrip(".") or hostname.endswith(suffix):
            raise SSRFError(f"Hostname '{hostname}' belongs to a blocked internal namespace")

    # Allow IP literals through to IP validation.
    try:
        ipaddress.ip_address(hostname)
        return
    except ValueError:
        pass

    if not _HOSTNAME_RE.match(hostname):
        raise SSRFError(f"Hostname '{hostname}' has an invalid format")
    if "." not in hostname:
        raise SSRFError("Single-label hostnames are not allowed")


def parse_target(url: str, allowed_ports: set[int] | None = None) -> tuple[str, str, str, int]:
    """Parse and validate the static parts of a URL (scheme, host, port)."""

    allowed_ports = allowed_ports or settings.allowed_port_list
    if not isinstance(url, str) or len(url) > 2048:
        raise SSRFError("URL is missing or too long")

    parts = urlsplit(url.strip())
    scheme = parts.scheme.lower()
    if scheme not in {"http", "https"}:
        raise SSRFError("Only http and https URLs can be scanned")

    if parts.username or parts.password:
        raise SSRFError("URLs containing credentials are not allowed")

    try:
        hostname = normalize_hostname(parts.hostname or "")
    except ValueError as exc:  # pragma: no cover
        raise SSRFError("URL contains an invalid hostname") from exc

    _validate_hostname(hostname)

    try:
        port = parts.port
    except ValueError as exc:
        raise SSRFError("URL contains an invalid port") from exc
    if port is None:
        port = 443 if scheme == "https" else 80
    if port not in allowed_ports:
        raise SSRFError(f"Port {port} is not in the approved port allowlist")

    return scheme, hostname, parts.path or "/", port


async def _resolve(hostname: str, resolver: dns.asyncresolver.Resolver | None = None) -> list[str]:
    resolver = resolver or dns.asyncresolver.Resolver()
    resolver.lifetime = 6.0
    resolver.timeout = 4.0
    addresses: list[str] = []
    try:
        ipaddress.ip_address(hostname)
        return [hostname]
    except ValueError:
        pass

    for record_type in ("A", "AAAA"):
        try:
            answer = await resolver.resolve(hostname, record_type)
            addresses.extend(str(record.address) for record in answer)
        except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN, dns.resolver.NoNameservers, dns.exception.Timeout):
            continue
        except dns.exception.DNSException:
            continue
    if not addresses:
        raise SSRFError(f"Could not resolve hostname '{hostname}'")
    return addresses


async def resolve_and_validate(
    url: str,
    allowed_ports: set[int] | None = None,
    resolver: dns.asyncresolver.Resolver | None = None,
) -> ResolvedTarget:
    """Resolve a URL and validate every returned IP before use.

    All resolved addresses are validated. If *any* address is private,
    loopback, link-local or reserved the whole hostname is rejected, because a
    mixed DNS answer is a common DNS-rebinding / split-horizon attack pattern.
    """

    scheme, hostname, _, port = parse_target(url, allowed_ports)
    raw_addresses = await _resolve(hostname, resolver)

    validated: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = []
    for raw in raw_addresses:
        try:
            address = ipaddress.ip_address(raw)
        except ValueError:
            raise SSRFError("DNS returned an invalid address") from None
        if is_forbidden_ip(address):
            raise SSRFError(
                f"Hostname '{hostname}' resolves to a blocked address ({address}). "
                "Only publicly routable addresses can be scanned."
            )
        validated.append(address)

    if not validated:
        raise SSRFError("Hostname did not resolve to any usable address")

    return ResolvedTarget(url=url, scheme=scheme, hostname=hostname, port=port, ips=validated)


async def validate_url_static(url: str, allowed_ports: set[int] | None = None) -> None:
    """Cheap validation without DNS resolution (used by API-level checks)."""

    parse_target(url, allowed_ports)


def validate_url_static_sync(url: str, allowed_ports: set[int] | None = None) -> None:
    parse_target(url, allowed_ports)


async def resolve_many(url: str) -> list[str]:
    """Helper used by tests and diagnostics."""

    target = await resolve_and_validate(url)
    return [str(ip) for ip in target.ips]


def run_sync(coro):
    """Small helper for callers that are not async (e.g. CLI scripts)."""

    return asyncio.get_event_loop().run_until_complete(coro)
