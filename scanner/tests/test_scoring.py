from app.core.models import Finding, ModuleResult, ModuleStatus
from app.core.scoring import (
    category_score,
    compute_scores,
    cvss_v3_base_score,
    grade_for_score,
    severity_from_cvss,
    severity_from_label,
)


def finding(severity, confidence=1.0):
    return Finding(
        module="test",
        title="t",
        category="test",
        severity=severity,
        confidence=confidence,
        description="d",
    )


def test_category_score_uses_severity_and_confidence():
    findings = [finding("critical"), finding("medium", 0.5), finding("info")]
    assert category_score(findings) == 56.0


def test_score_never_goes_below_zero():
    assert category_score([finding("critical") for _ in range(10)]) == 0.0


def test_overall_score_weights_completed_modules_only():
    modules = [
        ModuleResult(id="ssl", name="SSL", category="ssl", status=ModuleStatus.completed, findings=[]),
        ModuleResult(id="headers", name="Headers", category="headers", status=ModuleStatus.completed, findings=[finding("high")]),
        ModuleResult(id="dns", name="DNS", category="dns", status=ModuleStatus.failed, findings=[]),
    ]
    overall, grade, categories = compute_scores(modules)
    assert overall == 90.0
    assert grade == "A"
    dns = next(category for category in categories if category.key == "dns")
    assert dns.score == 0.0


def test_all_modules_failed_results_in_zero():
    modules = [ModuleResult(id="ssl", name="SSL", category="ssl", status=ModuleStatus.failed)]
    overall, grade, _ = compute_scores(modules)
    assert overall == 0.0
    assert grade == "F"


def test_grade_boundaries():
    assert grade_for_score(90) == "A"
    assert grade_for_score(89.9) == "B"
    assert grade_for_score(70) == "C"
    assert grade_for_score(60) == "D"
    assert grade_for_score(50) == "E"
    assert grade_for_score(49.9) == "F"


def test_cvss_v3_known_vectors():
    assert cvss_v3_base_score("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H") == 9.8
    assert cvss_v3_base_score("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N") == 6.1
    assert cvss_v3_base_score("CVSS:3.1/AV:L/AC:H/PR:H/UI:R/S:U/C:N/I:N/A:N") == 0.0
    assert cvss_v3_base_score("not-a-vector") is None


def test_severity_mapping():
    assert severity_from_cvss(9.8) == "critical"
    assert severity_from_cvss(7.5) == "high"
    assert severity_from_cvss(5.0) == "medium"
    assert severity_from_cvss(1.0) == "low"
    assert severity_from_label("MODERATE") == "medium"
    assert severity_from_label("important") == "high"
