"""Safe HTTP client used by every scanner module.

Design goals:

* DNS pinning: the connection is made to the exact IP that passed SSRF
  validation, while the ``Host`` header and TLS SNI carry the real hostname.
* No automatic redirects: each redirect hop is re-validated and re-resolved.
* Strict request budget, timeout, body-size cap and no environment proxies.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlsplit, urlunsplit

import httpx

from app.core.config import Settings, settings as default_settings
from app.core.ssrf import SSRFError, ResolvedTarget, resolve_and_validate


class SafeHttpError(Exception):
    pass


@dataclass
class SafeResponse:
    url: str
    status: int
    headers: httpx.Headers
    text: str
    body_bytes: int
    elapsed_ms: int
    truncated: bool = False
    history: list[tuple[str, int]] = field(default_factory=list)

    def header(self, name: str, default: str = "") -> str:
        return self.headers.get(name, default)

    @property
    def set_cookies(self) -> list[str]:
        return self.headers.get_list("set-cookie")

    @property
    def is_html(self) -> bool:
        content_type = self.header("content-type").lower()
        return "text/html" in content_type or "application/xhtml" in content_type

    @property
    def is_redirect(self) -> bool:
        return self.status in {301, 302, 303, 307, 308}

    def redirect_location(self) -> str | None:
        location = self.header("location").strip()
        return location or None


def _pinned_url(target: ResolvedTarget) -> str:
    ip = target.pinned_ip
    host_part = f"[{ip}]" if ":" in ip else ip
    default_port = 443 if target.scheme == "https" else 80
    netloc = host_part if target.port == default_port else f"{host_part}:{target.port}"
    parts = urlsplit(target.url)
    return urlunsplit((target.scheme, netloc, parts.path or "/", parts.query, ""))


def _host_header(target: ResolvedTarget) -> str:
    default_port = 443 if target.scheme == "https" else 80
    return target.hostname if target.port == default_port else f"{target.hostname}:{target.port}"


class SafeHttpClient:
    """A per-scan HTTP client with a shared request budget."""

    def __init__(
        self,
        config: Settings | None = None,
        *,
        max_requests: int | None = None,
        allow_active_checks: bool = True,
    ) -> None:
        self.config = config or default_settings
        self.max_requests = max_requests or self.config.max_requests_per_scan
        self.requests_made = 0
        self.allow_active_checks = allow_active_checks

    @property
    def budget_remaining(self) -> int:
        return max(0, self.max_requests - self.requests_made)

    async def request(
        self,
        method: str,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        follow_redirects: bool = True,
        max_body: int | None = None,
        timeout: float | None = None,
    ) -> SafeResponse:
        max_body = max_body or self.config.max_html_bytes
        current_url = url
        history: list[tuple[str, int]] = []
        redirects = 0
        started = time.perf_counter()

        while True:
            if self.requests_made >= self.max_requests:
                raise SafeHttpError("Scan request budget exhausted")
            target = await resolve_and_validate(current_url, self.config.allowed_port_list)
            self.requests_made += 1
            response, raw = await self._send(method, target, headers or {}, max_body, timeout)

            if follow_redirects and response.status_code in {301, 302, 303, 307, 308}:
                location = response.headers.get("location")
                if location:
                    history.append((current_url, response.status_code))
                    if redirects >= self.config.max_redirects:
                        raise SafeHttpError("Redirect limit exceeded")
                    next_url = urljoin(current_url, location)
                    self._assert_redirect_allowed(next_url)
                    if response.status_code in {301, 302, 303} and method.upper() not in {"GET", "HEAD"}:
                        method = "GET"
                    current_url = next_url
                    redirects += 1
                    continue

            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return SafeResponse(
                url=current_url,
                status=response.status_code,
                headers=response.headers,
                text=raw.decode("utf-8", errors="replace"),
                body_bytes=len(raw),
                elapsed_ms=elapsed_ms,
                truncated=len(raw) >= max_body,
                history=history,
            )

    async def get(self, url: str, **kwargs) -> SafeResponse:
        return await self.request("GET", url, **kwargs)

    async def head(self, url: str, **kwargs) -> SafeResponse:
        return await self.request("HEAD", url, **kwargs)

    async def options(self, url: str, **kwargs) -> SafeResponse:
        return await self.request("OPTIONS", url, **kwargs)

    def _assert_redirect_allowed(self, next_url: str) -> None:
        parts = urlsplit(next_url)
        if parts.scheme.lower() not in {"http", "https"}:
            raise SSRFError("Redirect target uses a disallowed scheme")
        if parts.username or parts.password:
            raise SSRFError("Redirect target contains credentials")
        # Full IP validation happens on the next loop iteration.

    async def _send(
        self,
        method: str,
        target: ResolvedTarget,
        extra_headers: dict[str, str],
        max_body: int,
        timeout: float | None,
    ) -> tuple[httpx.Response, bytes]:
        headers = {
            "Host": _host_header(target),
            "User-Agent": self.config.user_agent,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Cache-Control": "no-cache",
            "Connection": "close",
        }
        headers.update({k: v for k, v in extra_headers.items() if k.lower() not in {"host"}})

        extensions: dict[str, object] = {}
        if target.scheme == "https" and not target.is_ip_literal:
            extensions["sni_hostname"] = target.hostname

        request_url = _pinned_url(target)
        request = httpx.Request(
            method.upper(),
            request_url,
            headers=headers,
            extensions=extensions,
        )

        try:
            async with httpx.AsyncClient(
                verify=True,
                trust_env=False,
                timeout=httpx.Timeout(timeout or self.config.request_timeout),
                follow_redirects=False,
                limits=httpx.Limits(max_keepalive_connections=0, max_connections=1),
            ) as client:
                response = await client.send(request, stream=True)
                try:
                    chunks: list[bytes] = []
                    total = 0
                    async for chunk in response.aiter_bytes():
                        chunks.append(chunk)
                        total += len(chunk)
                        if total >= max_body:
                            break
                    raw = b"".join(chunks)[:max_body]
                finally:
                    await response.aclose()
                return response, raw
        except httpx.TimeoutException as exc:
            raise SafeHttpError(f"Request to {target.hostname} timed out") from exc
        except httpx.HTTPError as exc:
            raise SafeHttpError(f"Request to {target.hostname} failed: {exc.__class__.__name__}") from exc
        except OSError as exc:
            raise SafeHttpError(f"Connection to {target.hostname} failed") from exc
