import asyncio
import ipaddress

import pytest
from fastapi.testclient import TestClient

from app.api.jobs import JobState
from app.core.models import Finding, ModuleStatus, ScanOptions, ScanRequest
from app.core.ssrf import ResolvedTarget
from app.main import app
from app.modules.base import BaseModule
from app.services import scanner as scanner_module
from app.services.scanner import ScannerService


class FakeModule(BaseModule):
    id = "fake"
    name = "Fake Module"
    category = "headers"

    async def run(self, context):
        return [
            self.finding(
                title="Synthetic finding",
                severity="high",
                confidence=1.0,
                description="Test finding",
                affected_url=context.url,
            )
        ]


async def test_orchestrator_aggregates_and_scores(monkeypatch):
    async def fake_resolve(url, allowed_ports=None, resolver=None):
        return ResolvedTarget(url=url, scheme="https", hostname="example.com", port=443, ips=[ipaddress.ip_address("93.184.216.34")])

    monkeypatch.setattr(scanner_module, "MODULES", {"fake": FakeModule()})
    monkeypatch.setattr(scanner_module, "MODULE_ORDER", ["fake"])
    monkeypatch.setattr(scanner_module, "resolve_and_validate", fake_resolve)

    service = ScannerService()
    request = ScanRequest(
        scan_id="scan-1",
        url="https://example.com/",
        authorization_confirmed=True,
        options=ScanOptions(modules=["fake"]),
    )
    result = await service.run(request)
    assert result.status == "completed"
    assert result.overall_score == 80.0
    assert result.grade == "B"
    assert len(result.findings) == 1
    assert result.severity_counts["high"] == 1


class SlowModule(BaseModule):
    id = "slow"
    name = "Slow Module"
    category = "headers"

    async def run(self, context):
        await asyncio.sleep(5)
        return []


class BrokenModule(BaseModule):
    id = "broken"
    name = "Broken Module"
    category = "headers"

    async def run(self, context):
        raise RuntimeError("module exploded")


def _public_resolver(monkeypatch):
    async def fake_resolve(url, allowed_ports=None, resolver=None):
        return ResolvedTarget(url=url, scheme="https", hostname="example.com", port=443, ips=[ipaddress.ip_address("93.184.216.34")])

    monkeypatch.setattr(scanner_module, "resolve_and_validate", fake_resolve)


async def test_module_timeout_is_recorded(monkeypatch):
    _public_resolver(monkeypatch)
    monkeypatch.setattr(scanner_module, "MODULES", {"slow": SlowModule()})
    monkeypatch.setattr(scanner_module, "MODULE_ORDER", ["slow"])
    monkeypatch.setattr(scanner_module, "PER_MODULE_TIMEOUT", 0.05)

    service = ScannerService()
    request = ScanRequest(
        scan_id="scan-timeout",
        url="https://example.com/",
        authorization_confirmed=True,
        options=ScanOptions(modules=["slow"]),
    )
    result = await service.run(request)

    assert result.status == "completed"
    assert result.modules[0].status == ModuleStatus.failed
    assert "timed out" in (result.modules[0].error or "")
    assert result.overall_score == 0.0


async def test_failing_module_does_not_fail_scan(monkeypatch):
    _public_resolver(monkeypatch)
    monkeypatch.setattr(scanner_module, "MODULES", {"broken": BrokenModule()})
    monkeypatch.setattr(scanner_module, "MODULE_ORDER", ["broken"])

    service = ScannerService()
    request = ScanRequest(
        scan_id="scan-broken",
        url="https://example.com/",
        authorization_confirmed=True,
        options=ScanOptions(modules=["broken"]),
    )
    result = await service.run(request)

    assert result.status == "completed"
    assert result.modules[0].status == ModuleStatus.failed
    assert "RuntimeError" in (result.modules[0].error or "")


async def test_orchestrator_requires_authorization():
    service = ScannerService()
    request = ScanRequest(scan_id="scan-2", url="https://example.com/", authorization_confirmed=False)
    with pytest.raises(ValueError):
        await service.run(request)


def test_health_endpoint():
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_scan_start_requires_api_key(monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "scanner_api_key", "test-secret")
    client = TestClient(app)
    response = client.post("/api/v1/scans", json={"scan_id": "1", "url": "https://example.com/"})
    assert response.status_code == 401


def test_scan_start_requires_authorization(monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "scanner_api_key", "test-secret")
    client = TestClient(app)
    response = client.post(
        "/api/v1/scans",
        json={"scan_id": "1", "url": "https://example.com/", "authorization_confirmed": False},
        headers={"X-API-Key": "test-secret"},
    )
    assert response.status_code == 422


def test_scan_start_accepted(monkeypatch):
    from app.api import routes
    from app.core.config import settings

    monkeypatch.setattr(settings, "scanner_api_key", "test-secret")
    monkeypatch.setattr(
        routes.job_store,
        "start",
        lambda payload: JobState(scan_id=payload.scan_id, request=payload),
    )
    client = TestClient(app)
    response = client.post(
        "/api/v1/scans",
        json={"scan_id": "abc", "url": "https://example.com/", "authorization_confirmed": True},
        headers={"X-API-Key": "test-secret"},
    )
    assert response.status_code == 202
    assert response.json()["scan_id"] == "abc"


def test_unknown_scan_returns_404(monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "scanner_api_key", "test-secret")
    client = TestClient(app)
    response = client.get("/api/v1/scans/does-not-exist", headers={"X-API-Key": "test-secret"})
    assert response.status_code == 404
