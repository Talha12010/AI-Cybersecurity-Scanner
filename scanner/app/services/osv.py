from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.core.config import settings
from app.core.scoring import cvss_v3_base_score, severity_from_cvss, severity_from_label


@dataclass
class AdvisoryMatch:
    osv_id: str
    cve_id: str | None
    summary: str
    details: str
    severity: str
    cvss_score: float | None
    fixed_version: str | None
    references: list[str] = field(default_factory=list)
    affected_ranges: list[str] = field(default_factory=list)


class OsvClient:
    """Client for the OSV.dev API.

    OSV aggregates advisories from GitHub Security Advisories, NVD and many
    distribution security trackers. We only create findings when an exact
    package + version match is returned; package names alone are never enough.
    """

    def __init__(self, config=None) -> None:
        self.config = config or settings
        self._cache: dict[tuple[str, str, str], list[AdvisoryMatch]] = {}
        self.errors = 0

    async def query(self, package: str, version: str, ecosystem: str = "npm") -> list[AdvisoryMatch]:
        key = (package, version, ecosystem)
        if key in self._cache:
            return self._cache[key]
        if not self.config.enable_osv:
            self._cache[key] = []
            return []

        payload = {"package": {"name": package, "ecosystem": ecosystem}, "version": version}
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(12.0), trust_env=False, follow_redirects=True
            ) as client:
                response = await client.post(self.config.osv_api_url, json=payload)
                if response.status_code != 200:
                    self.errors += 1
                    self._cache[key] = []
                    return []
                data = response.json()
        except (httpx.HTTPError, ValueError):
            self.errors += 1
            self._cache[key] = []
            return []

        matches: list[AdvisoryMatch] = []
        for vuln in data.get("vulns", []) or []:
            match = self._to_match(vuln, package, version, ecosystem)
            if match:
                matches.append(match)
        self._cache[key] = matches
        return matches

    def _to_match(self, vuln: dict[str, Any], package: str, version: str, ecosystem: str) -> AdvisoryMatch | None:
        osv_id = str(vuln.get("id") or "")
        if not osv_id:
            return None

        aliases = [str(alias).upper() for alias in vuln.get("aliases", []) or []]
        cve_id = next((alias for alias in aliases if alias.startswith("CVE-")), None)
        if not cve_id and osv_id.upper().startswith("CVE-"):
            cve_id = osv_id.upper()

        cvss_score: float | None = None
        label: str | None = None
        for severity in vuln.get("severity", []) or []:
            score_value = severity.get("score")
            if severity.get("type", "").startswith("CVSS"):
                cvss_score = cvss_v3_base_score(score_value) or cvss_score
        database_specific = vuln.get("database_specific", {}) or {}
        label = database_specific.get("severity") or label
        severity = severity_from_cvss(cvss_score) if cvss_score is not None else severity_from_label(label)

        fixed_versions: list[str] = []
        ranges: list[str] = []
        matched_affected = False
        for affected in vuln.get("affected", []) or []:
            affected_package = affected.get("package", {}) or {}
            if affected_package.get("name", "").lower() != package.lower():
                continue
            affected_ecosystem = affected_package.get("ecosystem", "")
            if ecosystem and affected_ecosystem and affected_ecosystem.lower() != ecosystem.lower():
                continue
            matched_affected = True
            for affected_range in affected.get("ranges", []) or []:
                events = affected_range.get("events", []) or []
                for event in events:
                    if "fixed" in event:
                        fixed_versions.append(str(event["fixed"]))
                if affected_range.get("type") == "SEMVER":
                    introduced = next((e.get("introduced") for e in events if "introduced" in e), None)
                    if introduced:
                        ranges.append(f">={introduced}")

        if not matched_affected:
            return None

        fixed_version = self._closest_fixed_version(version, fixed_versions)

        references = []
        for ref in vuln.get("references", []) or []:
            url = ref.get("url")
            if url and url not in references:
                references.append(url)
        references = references[:5]

        summary = str(vuln.get("summary") or "").strip() or f"Security advisory {osv_id}"
        details = str(vuln.get("details") or "").strip()
        details = re.sub(r"\s+", " ", details)[:2000]

        return AdvisoryMatch(
            osv_id=osv_id,
            cve_id=cve_id,
            summary=summary[:300],
            details=details,
            severity=severity,
            cvss_score=cvss_score,
            fixed_version=fixed_version,
            references=references,
            affected_ranges=ranges[:5],
        )

    @staticmethod
    def _closest_fixed_version(current: str, fixed_versions: list[str]) -> str | None:
        if not fixed_versions:
            return None

        def parse(value: str) -> tuple[int, ...]:
            parts = re.findall(r"\d+", value)
            return tuple(int(part) for part in parts[:4]) if parts else (0,)

        current_tuple = parse(current)
        higher = [version for version in fixed_versions if parse(version) > current_tuple]
        if not higher:
            return fixed_versions[0]
        return sorted(higher, key=parse)[0]
