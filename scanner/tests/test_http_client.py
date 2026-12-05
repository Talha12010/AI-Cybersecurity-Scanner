import ipaddress

import httpx
import pytest
import respx

from app.core.http import SafeHttpClient, SafeHttpError
from app.core.ssrf import ResolvedTarget, SSRFError


def target(url: str, hostname: str = "example.com", port: int = 80) -> ResolvedTarget:
    scheme = url.split(":", 1)[0]
    return ResolvedTarget(
        url=url,
        scheme=scheme,
        hostname=hostname,
        port=port,
        ips=[ipaddress.ip_address("93.184.216.34")],
    )


async def test_client_pins_ip_and_sends_original_host_header(monkeypatch):
    async def fake_resolve(url, allowed_ports=None, resolver=None):
        return target(url)

    monkeypatch.setattr("app.core.http.resolve_and_validate", fake_resolve)
    with respx.mock:
        route = respx.get("http://93.184.216.34/").mock(
            return_value=httpx.Response(200, headers={"content-type": "text/html"}, text="<html>ok</html>")
        )
        client = SafeHttpClient()
        response = await client.get("http://example.com/")
        assert response.status == 200
        assert "ok" in response.text
        assert route.calls[0].request.headers["host"] == "example.com"
        assert client.requests_made == 1


async def test_redirect_to_blocked_host_is_rejected(monkeypatch):
    async def fake_resolve(url, allowed_ports=None, resolver=None):
        if "internal.example" in url:
            raise SSRFError("blocked private address")
        return target(url)

    monkeypatch.setattr("app.core.http.resolve_and_validate", fake_resolve)
    with respx.mock:
        respx.get("http://93.184.216.34/").mock(
            return_value=httpx.Response(302, headers={"location": "http://internal.example/secret"})
        )
        client = SafeHttpClient()
        with pytest.raises(SSRFError):
            await client.get("http://example.com/")


async def test_body_is_truncated_to_limit(monkeypatch):
    async def fake_resolve(url, allowed_ports=None, resolver=None):
        return target(url)

    monkeypatch.setattr("app.core.http.resolve_and_validate", fake_resolve)
    with respx.mock:
        respx.get("http://93.184.216.34/").mock(
            return_value=httpx.Response(200, text="A" * 5000, headers={"content-type": "text/plain"})
        )
        client = SafeHttpClient()
        response = await client.get("http://example.com/", max_body=100)
        assert response.body_bytes == 100
        assert response.truncated is True


async def test_request_budget_is_enforced(monkeypatch):
    async def fake_resolve(url, allowed_ports=None, resolver=None):
        return target(url)

    monkeypatch.setattr("app.core.http.resolve_and_validate", fake_resolve)
    with respx.mock:
        respx.get("http://93.184.216.34/").mock(return_value=httpx.Response(200, text="ok"))
        client = SafeHttpClient(max_requests=1)
        await client.get("http://example.com/")
        with pytest.raises(SafeHttpError):
            await client.get("http://example.com/")
