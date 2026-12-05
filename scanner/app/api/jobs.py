from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone

from app.core.config import settings
from app.core.models import ScanRequest, ScanResult, utcnow
from app.services.scanner import CallbackProgress, ScanCancelled, ScannerService

logger = logging.getLogger("sentinel.scanner")


class ScanConflict(Exception):
    pass


class ScanCapacityExceeded(Exception):
    pass


@dataclass
class JobState:
    scan_id: str
    request: ScanRequest
    status: str = "queued"
    progress: int = 0
    current_module: str | None = None
    message: str | None = None
    result: ScanResult | None = None
    error: str | None = None
    cancel_event: asyncio.Event = field(default_factory=asyncio.Event)
    task: asyncio.Task | None = None
    created_at: datetime = field(default_factory=utcnow)
    updated_at: datetime = field(default_factory=utcnow)
    finished_at: datetime | None = None

    def snapshot(self) -> dict:
        return {
            "scan_id": self.scan_id,
            "status": self.status,
            "progress": self.progress,
            "current_module": self.current_module,
            "message": self.message,
            "error": self.error,
            "result": self.result.model_dump(mode="json") if self.result else None,
            "updated_at": self.updated_at.isoformat(),
        }


class JobStore:
    """In-process asynchronous job registry.

    Scans are short-lived and idempotent; the Laravel backend is the source of
    truth for persisted results. Jobs older than two hours are evicted.
    """

    def __init__(self) -> None:
        self.jobs: dict[str, JobState] = {}
        self.service = ScannerService()

    def _cleanup(self) -> None:
        cutoff = time.time() - 7200
        for scan_id, state in list(self.jobs.items()):
            if state.finished_at and state.finished_at.timestamp() < cutoff:
                self.jobs.pop(scan_id, None)

    def running_count(self) -> int:
        return sum(1 for job in self.jobs.values() if job.status in {"queued", "running"})

    def get(self, scan_id: str) -> JobState | None:
        self._cleanup()
        return self.jobs.get(scan_id)

    def start(self, request: ScanRequest) -> JobState:
        self._cleanup()
        if request.scan_id in self.jobs:
            existing = self.jobs[request.scan_id]
            if existing.status in {"queued", "running"}:
                raise ScanConflict("A scan with this ID is already running")
            raise ScanConflict("A scan with this ID has already been processed")
        if self.running_count() >= settings.max_concurrent_scans:
            raise ScanCapacityExceeded("Scanner concurrency limit reached")

        state = JobState(scan_id=request.scan_id, request=request)
        self.jobs[request.scan_id] = state
        state.task = asyncio.create_task(self._run(state))
        return state

    async def _run(self, state: JobState) -> None:
        callback = CallbackProgress(state.scan_id, state.request.callback_url, state.request.callback_token)
        state.status = "running"
        state.progress = 1
        state.message = "Scan started"
        state.updated_at = utcnow()

        async def on_progress(progress: int, module_id: str | None, message: str) -> None:
            state.progress = progress
            state.current_module = module_id
            state.message = message
            state.updated_at = utcnow()
            await callback(progress, module_id, message)

        try:
            result = await self.service.run(state.request, on_progress=on_progress, cancel_event=state.cancel_event)
            state.result = result
            state.status = "completed"
            state.progress = 100
            state.message = "Scan completed"
            state.finished_at = utcnow()
            state.updated_at = state.finished_at
            await callback.post(
                {
                    "scan_id": state.scan_id,
                    "status": "completed",
                    "progress": 100,
                    "message": "Scan completed",
                    "result": result.model_dump(mode="json"),
                }
            )
        except ScanCancelled:
            state.status = "cancelled"
            state.message = "Scan cancelled"
            state.finished_at = utcnow()
            state.updated_at = state.finished_at
            asyncio.create_task(
                callback.post({"scan_id": state.scan_id, "status": "cancelled", "progress": state.progress, "message": state.message})
            )
        except asyncio.CancelledError:
            state.status = "cancelled"
            state.message = "Scan cancelled"
            state.finished_at = utcnow()
            state.updated_at = state.finished_at
            asyncio.create_task(
                callback.post({"scan_id": state.scan_id, "status": "cancelled", "progress": state.progress, "message": state.message})
            )
        except ValueError as exc:
            state.status = "failed"
            state.error = str(exc)
            state.message = "Scan failed"
            state.finished_at = utcnow()
            state.updated_at = state.finished_at
            await callback.post(
                {"scan_id": state.scan_id, "status": "failed", "progress": state.progress, "error": str(exc), "message": "Scan failed"}
            )
        except Exception as exc:
            logger.exception("Scan %s failed", state.scan_id)
            state.status = "failed"
            state.error = f"{exc.__class__.__name__}: {str(exc)[:300]}"
            state.message = "Scan failed"
            state.finished_at = utcnow()
            state.updated_at = state.finished_at
            await callback.post(
                {
                    "scan_id": state.scan_id,
                    "status": "failed",
                    "progress": state.progress,
                    "error": state.error,
                    "message": "Scan failed",
                }
            )

    def cancel(self, scan_id: str) -> JobState | None:
        state = self.jobs.get(scan_id)
        if not state:
            return None
        if state.status not in {"queued", "running"}:
            return state
        state.cancel_event.set()
        if state.task and not state.task.done():
            state.task.cancel()
        return state


job_store = JobStore()
