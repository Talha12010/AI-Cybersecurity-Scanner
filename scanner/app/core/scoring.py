"""Transparent security scoring.

Methodology (also exposed by the API and the UI):

1. Every finding has a severity base deduction and a confidence multiplier.
   ``deduction = base_points[severity] * confidence``.
2. A module/category score is ``max(0, 100 - sum(deductions))``.
3. The overall score is the weighted average of completed module scores.
   Weights: SSL 20%, headers 20%, configuration 20%, dependencies 20%,
   safe vulnerability checks 10%, DNS 10%. If a module fails or is skipped its
   weight is redistributed proportionally, so a failure cannot inflate a score.
4. Grade: A >= 90, B >= 80, C >= 70, D >= 60, E >= 50, F < 50.
"""

from __future__ import annotations

import math
import re
from collections import Counter

from app.core.models import CategoryScore, Finding, ModuleResult, ModuleStatus

SEVERITY_BASE_POINTS: dict[str, float] = {
    "critical": 40.0,
    "high": 20.0,
    "medium": 8.0,
    "low": 3.0,
    "info": 0.0,
}

CATEGORY_WEIGHTS: dict[str, float] = {
    "ssl": 0.20,
    "headers": 0.20,
    "configuration": 0.20,
    "dependencies": 0.20,
    "vulnerabilities": 0.10,
    "dns": 0.10,
}

CATEGORY_LABELS: dict[str, str] = {
    "ssl": "SSL / TLS",
    "headers": "HTTP Security Headers",
    "configuration": "Server Configuration",
    "dependencies": "Dependencies & Software",
    "vulnerabilities": "Web Vulnerabilities",
    "dns": "DNS Security",
}

SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}


def finding_deduction(finding: Finding) -> float:
    base = SEVERITY_BASE_POINTS.get(finding.severity, 0.0)
    return base * max(0.0, min(1.0, finding.confidence))


def category_score(findings: list[Finding]) -> float:
    deduction = sum(finding_deduction(f) for f in findings)
    return round(max(0.0, 100.0 - deduction), 1)


def grade_for_score(score: float) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 60:
        return "D"
    if score >= 50:
        return "E"
    return "F"


def compute_scores(modules: list[ModuleResult]) -> tuple[float, str, list[CategoryScore]]:
    completed = [m for m in modules if m.status == ModuleStatus.completed]
    category_scores: list[CategoryScore] = []
    weighted_total = 0.0
    weight_sum = 0.0

    for module in modules:
        score = category_score(module.findings) if module.status == ModuleStatus.completed else 0.0
        if module.status == ModuleStatus.completed:
            weight = CATEGORY_WEIGHTS.get(module.category, 0.1)
            weighted_total += score * weight
            weight_sum += weight
        category_scores.append(
            CategoryScore(
                key=module.category,
                label=CATEGORY_LABELS.get(module.category, module.name),
                score=score if module.status == ModuleStatus.completed else 0.0,
                weight=CATEGORY_WEIGHTS.get(module.category, 0.1),
                findings=len(module.findings),
            )
        )

    overall = round(weighted_total / weight_sum, 1) if weight_sum > 0 else 0.0
    return overall, grade_for_score(overall), category_scores


def severity_counts(findings: list[Finding]) -> dict[str, int]:
    counts = Counter(f.severity for f in findings)
    return {level: counts.get(level, 0) for level in ("critical", "high", "medium", "low", "info")}


def sort_findings(findings: list[Finding]) -> list[Finding]:
    return sorted(findings, key=lambda f: (SEVERITY_ORDER.get(f.severity, 9), -f.confidence, f.title))


def severity_from_cvss(score: float | None) -> str:
    if score is None:
        return "medium"
    if score >= 9.0:
        return "critical"
    if score >= 7.0:
        return "high"
    if score >= 4.0:
        return "medium"
    if score > 0:
        return "low"
    return "info"


def severity_from_label(label: str | None) -> str:
    if not label:
        return "medium"
    normalized = label.strip().upper()
    mapping = {
        "CRITICAL": "critical",
        "HIGH": "high",
        "IMPORTANT": "high",
        "MODERATE": "medium",
        "MEDIUM": "medium",
        "LOW": "low",
        "INFO": "info",
        "INFORMATIONAL": "info",
        "UNKNOWN": "medium",
    }
    return mapping.get(normalized, "medium")


_CVSS_METRICS = {
    "AV": {"N": 0.85, "A": 0.62, "L": 0.55, "P": 0.2},
    "AC": {"L": 0.77, "H": 0.44},
    "UI": {"N": 0.85, "R": 0.62},
    "C": {"H": 0.56, "L": 0.22, "N": 0.0},
    "I": {"H": 0.56, "L": 0.22, "N": 0.0},
    "A": {"H": 0.56, "L": 0.22, "N": 0.0},
}

_CVSS_PR = {
    "U": {"N": 0.85, "L": 0.62, "H": 0.27},
    "C": {"N": 0.85, "L": 0.68, "H": 0.5},
}


def _roundup(value: float) -> float:
    int_input = round(value * 100000)
    if int_input % 10000 == 0:
        return int_input / 100000.0
    return (math.floor(int_input / 10000) + 1) / 10.0


def cvss_v3_base_score(vector: str | None) -> float | None:
    """Compute a CVSS v3.x base score from a vector string.

    Returns ``None`` when the vector is not a valid CVSS v3 base vector.
    """

    if not vector or not vector.startswith("CVSS:3"):
        return None
    metrics: dict[str, str] = {}
    for part in vector.split("/")[1:]:
        if ":" not in part:
            continue
        key, value = part.split(":", 1)
        metrics[key] = value

    try:
        scope = metrics["S"]
        if scope not in {"U", "C"}:
            return None
        av = _CVSS_METRICS["AV"][metrics["AV"]]
        ac = _CVSS_METRICS["AC"][metrics["AC"]]
        pr = _CVSS_PR[scope][metrics["PR"]]
        ui = _CVSS_METRICS["UI"][metrics["UI"]]
        confidentiality = _CVSS_METRICS["C"][metrics["C"]]
        integrity = _CVSS_METRICS["I"][metrics["I"]]
        availability = _CVSS_METRICS["A"][metrics["A"]]
    except KeyError:
        return None

    iss = 1 - (1 - confidentiality) * (1 - integrity) * (1 - availability)
    if scope == "U":
        impact = 6.42 * iss
    else:
        impact = 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15

    exploitability = 8.22 * av * ac * pr * ui
    if impact <= 0:
        return 0.0
    if scope == "U":
        return _roundup(min(impact + exploitability, 10.0))
    return _roundup(min(1.08 * (impact + exploitability), 10.0))


_CVE_RE = re.compile(r"CVE-\d{4}-\d{4,8}", re.IGNORECASE)


def extract_cves(text: str) -> list[str]:
    return sorted({match.upper() for match in _CVE_RE.findall(text or "")})
