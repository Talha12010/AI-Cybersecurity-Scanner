from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

import httpx

from app.core.config import settings
from app.core.http import SafeHttpClient
from app.core.models import (
    Finding,
    ModuleResult,
    ModuleStatus,
    ScanRequest,
    ScanResult,
    utcnow,
)
from app.core.scoring import compute_scores, severity_counts, sort_findings
from app.core.ssrf import SSRFError, normalize_hostname, parse_target, resolve_and_validate
from app.modules.base import BaseModule, ScanContext
from app.modules.configuration_scanner import ConfigurationScanner
from app.modules.dependencies_scanner import DependenciesScanner
from app.modules.dns_scanner import DnsScanner
from app.modules.headers_scanner import HeadersScanner
from app.modules.ssl_scanner import SslScanner
from app.modules.vulnerabilities_scanner import VulnerabilitiesScanner

logger = logging.getLogger("sentinel.scanner")

MODULES: dict[str, BaseModule] = {
    module.id: module
    for module in [
        SslScanner(),
        HeadersScanner(),
        ConfigurationScanner(),
        DependenciesScanner(),
        VulnerabilitiesScanner(),
        DnsScanner(),
    ]
}

MODULE_ORDER = ["ssl", "headers", "configuration", "dependencies", "vulnerabilities", "dns"]
PER_MODULE_TIMEOUT = 90


class ScanCancelled(Exception):
    pass


class ScannerService:
    """Runs the configured modules and streams progress to the backend."""

    async def run(self, request: ScanRequest, on_progress=None, cancel_event: asyncio.Event | None = None) -> ScanResult:
        started = utcnow()
        if not request.authorization_confirmed:
            raise ValueError("Authorization confirmation is required before scanning")

        try:
            scheme, hostname, _, _ = parse_target(request.url)
            await resolve_and_validate(request.url)
        except SSRFError as exc:
            raise ValueError(str(exc)) from exc

        hostname = normalize_hostname(request.hostname or hostname)
        client = SafeHttpClient(
            settings,
            max_requests=request.options.max_requests,
            allow_active_checks=request.options.enable_active_checks,
        )
        context = ScanContext(request=request, url=request.url, hostname=hostname, client=client, config=settings)

        selected = request.options.modules or MODULE_ORDER
        modules = [MODULES[module_id] for module_id in MODULE_ORDER if module_id in selected and module_id in MODULES]
        results: list[ModuleResult] = []

        async def report(progress: int, module_id: str | None, message: str) -> None:
            if on_progress:
                try:
                    await on_progress(progress, module_id, message)
                except Exception:  # progress delivery must never break a scan
                    logger.warning("Progress callback failed", exc_info=True)

        await report(1, None, "Scan started")

        total = len(modules) or 1
        for index, module in enumerate(modules):
            if cancel_event and cancel_event.is_set():
                raise ScanCancelled()
            base_progress = int(5 + (index / total) * 85)
            await report(base_progress, module.id, f"Running {module.name}")
            module_started = datetime.now(timezone.utc)
            result = ModuleResult(
                id=module.id,
                name=module.name,
                category=module.category,
                status=ModuleStatus.running,
                started_at=module_started,
            )
            try:
                findings = await asyncio.wait_for(module.run(context), timeout=PER_MODULE_TIMEOUT)
                result.findings = sort_findings(findings)
                result.status = ModuleStatus.completed
                result.summary = self._summarize(module.name, result.findings)
            except asyncio.TimeoutError:
                result.status = ModuleStatus.failed
                result.error = f"Module timed out after {PER_MODULE_TIMEOUT} seconds"
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # a failing module must not fail the whole scan
                logger.exception("Module %s failed", module.id)
                result.status = ModuleStatus.failed
                result.error = f"{exc.__class__.__name__}: {str(exc)[:300]}"
            finally:
                result.finished_at = datetime.now(timezone.utc)
                result.duration_ms = int((result.finished_at - module_started).total_seconds() * 1000)
            results.append(result)
            await report(int(5 + ((index + 1) / total) * 85), module.id, f"{module.name} finished")

        if cancel_event and cancel_event.is_set():
            raise ScanCancelled()

        await report(95, None, "Calculating security score")
        all_findings: list[Finding] = []
        for module in results:
            all_findings.extend(module.findings)
        all_findings = sort_findings(all_findings)
        overall, grade, category_scores = compute_scores(results)
        finished = utcnow()

        return ScanResult(
            scan_id=request.scan_id,
            status="completed",
            overall_score=overall,
            grade=grade,
            category_scores=category_scores,
            modules=results,
            findings=all_findings,
            severity_counts=severity_counts(all_findings),
            started_at=started,
            finished_at=finished,
            duration_ms=int((finished - started).total_seconds() * 1000),
            metadata={
                "hostname": hostname,
                "url": request.url,
                "requests_made": client.requests_made,
                "modules_run": [module.id for module in results],
                "scanner_version": "1.0.0",
            },
        )

    @staticmethod
    def _summarize(name: str, findings: list[Finding]) -> str:
        actionable = [finding for finding in findings if finding.severity != "info"]
        if not actionable:
            return f"{name}: no actionable issues detected"
        critical = sum(1 for finding in actionable if finding.severity == "critical")
        high = sum(1 for finding in actionable if finding.severity == "high")
        return f"{name}: {len(actionable)} issue(s) detected ({critical} critical, {high} high)"


class CallbackProgress:
    """Delivers progress updates to the Laravel backend."""

    def __init__(self, scan_id: str, callback_url: str | None, token: str | None) -> None:
        self.scan_id = scan_id
        self.callback_url = callback_url
        self.token = token

    async def __call__(self, progress: int, module_id: str | None, message: str) -> None:
        if not self.callback_url:
            return
        payload = {
            "scan_id": self.scan_id,
            "status": "running",
            "progress": progress,
            "current_module": module_id,
            "message": message,
        }
        await self.post(payload)

    async def post(self, payload: dict) -> None:
        if not self.callback_url:
            return
        headers = {"X-Scanner-Token": self.token or "", "Content-Type": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(settings.callback_timeout), trust_env=False) as client:
                await client.post(self.callback_url, json=payload, headers=headers)
        except httpx.HTTPError:
            logger.warning("Could not deliver scanner callback for scan %s", self.scan_id)
