from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

Severity = Literal["critical", "high", "medium", "low", "info"]
Confidence = float


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Finding(BaseModel):
    """A single verified finding produced by a scanning module."""

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    module: str
    title: str
    category: str
    severity: Severity
    confidence: Confidence = 1.0
    description: str
    impact: str = ""
    evidence: dict[str, Any] = Field(default_factory=dict)
    affected_url: str | None = None
    remediation: str = ""
    references: list[str] = Field(default_factory=list)
    cve_id: str | None = None
    cvss_score: float | None = None
    package: str | None = None
    detected_version: str | None = None
    fixed_version: str | None = None

    @field_validator("confidence")
    @classmethod
    def clamp_confidence(cls, value: float) -> float:
        return max(0.0, min(1.0, float(value)))


class ModuleStatus(str, Enum):
    pending = "pending"
    running = "running"
    completed = "completed"
    failed = "failed"
    skipped = "skipped"


class ModuleResult(BaseModel):
    id: str
    name: str
    category: str
    status: ModuleStatus = ModuleStatus.pending
    score: float = 100.0
    summary: str = ""
    findings: list[Finding] = Field(default_factory=list)
    error: str | None = None
    duration_ms: int | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None


class ScanOptions(BaseModel):
    modules: list[str] | None = None
    enable_active_checks: bool = True
    max_requests: int | None = None


class ScanRequest(BaseModel):
    """Payload sent by the Laravel backend to start an authorized scan."""

    scan_id: str
    website_id: str | int | None = None
    url: str
    hostname: str | None = None
    authorization_confirmed: bool = False
    callback_url: str | None = None
    callback_token: str | None = None
    options: ScanOptions = Field(default_factory=ScanOptions)

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("URL is required")
        return value


class ScanProgress(BaseModel):
    scan_id: str
    status: Literal["queued", "running", "completed", "failed", "cancelled"]
    progress: int = 0
    current_module: str | None = None
    message: str | None = None
    result: "ScanResult | None" = None
    error: str | None = None
    updated_at: datetime = Field(default_factory=utcnow)


class CategoryScore(BaseModel):
    key: str
    label: str
    score: float
    weight: float
    findings: int


class ScanResult(BaseModel):
    scan_id: str
    status: Literal["completed", "failed", "cancelled"]
    overall_score: float = 0.0
    grade: str = "F"
    category_scores: list[CategoryScore] = Field(default_factory=list)
    modules: list[ModuleResult] = Field(default_factory=list)
    findings: list[Finding] = Field(default_factory=list)
    severity_counts: dict[str, int] = Field(default_factory=dict)
    started_at: datetime = Field(default_factory=utcnow)
    finished_at: datetime | None = None
    duration_ms: int | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    error: str | None = None


ScanProgress.model_rebuild()
