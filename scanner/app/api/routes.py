from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.api.jobs import ScanCapacityExceeded, ScanConflict, job_store
from app.core.config import settings
from app.core.models import ScanRequest
from app.services.scanner import MODULES, MODULE_ORDER

router = APIRouter()


def require_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    if not settings.scanner_api_key:
        return
    if not x_api_key or not secrets.compare_digest(x_api_key, settings.scanner_api_key):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid scanner API key")


@router.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "service": "sentinel-ai-scanner",
        "version": "1.0.0",
        "running_scans": job_store.running_count(),
        "modules": MODULE_ORDER,
    }


@router.get("/api/v1/modules", dependencies=[Depends(require_api_key)])
async def list_modules() -> dict:
    return {
        "modules": [
            {
                "id": module_id,
                "name": MODULES[module_id].name,
                "category": MODULES[module_id].category,
                "description": MODULES[module_id].description,
            }
            for module_id in MODULE_ORDER
        ]
    }


@router.post("/api/v1/scans", status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(require_api_key)])
async def start_scan(payload: ScanRequest) -> dict:
    if not payload.authorization_confirmed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Authorization confirmation is required before scanning",
        )
    try:
        state = job_store.start(payload)
    except ScanConflict as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ScanCapacityExceeded as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    return {"scan_id": state.scan_id, "status": state.status, "message": "Scan queued"}


@router.get("/api/v1/scans/{scan_id}", dependencies=[Depends(require_api_key)])
async def get_scan(scan_id: str) -> dict:
    state = job_store.get(scan_id)
    if not state:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    return state.snapshot()


@router.post("/api/v1/scans/{scan_id}/cancel", dependencies=[Depends(require_api_key)])
async def cancel_scan(scan_id: str) -> dict:
    state = job_store.cancel(scan_id)
    if not state:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    return {"scan_id": scan_id, "status": state.status, "message": "Cancellation requested"}
