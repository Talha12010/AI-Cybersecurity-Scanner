from __future__ import annotations

from collections.abc import Mapping

from app.modules.base import BaseModule, ScanContext

HEADER_DEFINITIONS = {
    "strict-transport-security": "Strict-Transport-Security",
    "content-security-policy": "Content-Security-Policy",
    "x-frame-options": "X-Frame-Options",
    "x-content-type-options": "X-Content-Type-Options",
    "referrer-policy": "Referrer-Policy",
    "permissions-policy": "Permissions-Policy",
    "cross-origin-resource-policy": "Cross-Origin-Resource-Policy",
    "cross-origin-opener-policy": "Cross-Origin-Opener-Policy",
}


def _normalize(headers: Mapping[str, str]) -> dict[str, str]:
    return {str(key).lower(): str(value).strip() for key, value in headers.items()}


def parse_csp(value: str) -> dict[str, list[str]]:
    directives: dict[str, list[str]] = {}
    for raw in value.split(";"):
        raw = raw.strip()
        if not raw:
            continue
        parts = raw.split()
        if not parts:
            continue
        directives[parts[0].lower()] = [part.lower() for part in parts[1:]]
    return directives


def parse_hsts(value: str) -> dict[str, object]:
    result: dict[str, object] = {"max_age": None, "include_subdomains": False, "preload": False}
    for part in value.split(";"):
        part = part.strip()
        if not part:
            continue
        if "=" in part:
            key, raw_value = part.split("=", 1)
            if key.strip().lower() == "max-age":
                try:
                    result["max_age"] = int(raw_value.strip().strip('"'))
                except ValueError:
                    result["max_age"] = None
        elif part.lower() == "includesubdomains":
            result["include_subdomains"] = True
        elif part.lower() == "preload":
            result["preload"] = True
    return result


class HeadersScanner(BaseModule):
    id = "headers"
    name = "HTTP Security Headers"
    category = "headers"
    description = "Presence and configuration of browser security headers."

    async def run(self, context: ScanContext) -> list:
        response = await context.root_response()
        findings = self.evaluate(response.headers, context.url.startswith("https://"))

        present = {name: bool(response.header(name)) for name in HEADER_DEFINITIONS}
        findings.append(
            self.finding(
                title="Security header overview",
                severity="info",
                confidence=1.0,
                description="Overview of the HTTP security headers returned by the scanned page.",
                evidence={
                    "headers": {
                        display: {
                            "present": bool(response.header(name)),
                            "value": (response.header(name)[:300] if response.header(name) else None),
                        }
                        for name, display in HEADER_DEFINITIONS.items()
                    },
                    "present": present,
                    "status": response.status,
                },
                affected_url=response.url,
            )
        )
        return findings

    def evaluate(self, headers: Mapping[str, str], is_https: bool) -> list:
        headers = _normalize(headers)
        findings = []
        hsts = headers.get("strict-transport-security", "")
        csp = headers.get("content-security-policy", "")
        xfo = headers.get("x-frame-options", "")
        xcto = headers.get("x-content-type-options", "")
        referrer = headers.get("referrer-policy", "")
        permissions = headers.get("permissions-policy", "")
        corp = headers.get("cross-origin-resource-policy", "")
        coop = headers.get("cross-origin-opener-policy", "")

        if is_https:
            if not hsts:
                findings.append(
                    self.finding(
                        title="Missing Strict-Transport-Security header",
                        severity="medium",
                        confidence=0.85,
                        description=(
                            "HSTS is not configured. Without it, browsers may still attempt plain HTTP "
                            "connections on future visits, enabling downgrade attacks."
                        ),
                        impact="Users are more exposed to SSL-stripping and man-in-the-middle attacks.",
                        evidence={"header": "Strict-Transport-Security", "present": False},
                        remediation=(
                            "Return 'Strict-Transport-Security: max-age=31536000; includeSubDomains' on all "
                            "HTTPS responses. Add 'preload' only after confirming every subdomain supports HTTPS."
                        ),
                        references=["https://owasp.org/www-project-secure-headers/#strict-transport-security"],
                    )
                )
            else:
                parsed = parse_hsts(hsts)
                max_age = parsed["max_age"]
                if max_age is None:
                    findings.append(
                        self.finding(
                            title="Invalid HSTS configuration",
                            severity="medium",
                            confidence=0.9,
                            description="The HSTS header does not contain a valid max-age directive.",
                            impact="Browsers will ignore or misinterpret the HSTS policy.",
                            evidence={"value": hsts[:300]},
                            remediation="Use 'max-age=31536000; includeSubDomains'.",
                        )
                    )
                elif max_age < 15552000:
                    findings.append(
                        self.finding(
                            title="HSTS max-age is too short",
                            severity="low",
                            confidence=0.9,
                            description=f"HSTS max-age is {max_age} seconds, below the recommended 180 days.",
                            impact="Short HSTS lifetimes give attackers more opportunities to force HTTP connections.",
                            evidence={"max_age": max_age, "value": hsts[:300]},
                            remediation="Set max-age to at least 31536000 seconds (one year).",
                        )
                    )
                if not parsed["include_subdomains"]:
                    findings.append(
                        self.finding(
                            title="HSTS does not cover subdomains",
                            severity="low",
                            confidence=0.7,
                            description="The HSTS policy omits includeSubDomains.",
                            impact="Subdomains remain vulnerable to protocol downgrade attacks.",
                            evidence={"value": hsts[:300]},
                            remediation="Add includeSubDomains once all subdomains are served over HTTPS.",
                        )
                    )

        if not csp:
            findings.append(
                self.finding(
                    title="Missing Content-Security-Policy header",
                    severity="medium",
                    confidence=0.8,
                    description=(
                        "No Content-Security-Policy is defined. CSP is a defense-in-depth control that "
                        "restricts which scripts and resources the browser may execute or load."
                    ),
                    impact="The site has no browser-enforced mitigation against injected scripts and data exfiltration.",
                    evidence={"header": "Content-Security-Policy", "present": False},
                    remediation=(
                        "Deploy a restrictive policy such as \"default-src 'self'; script-src 'self' 'nonce-<random>'; "
                        "object-src 'none'; base-uri 'none'; frame-ancestors 'self'\". Roll it out in report-only mode first."
                    ),
                    references=["https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP"],
                )
            )
        else:
            directives = parse_csp(csp)
            sources = directives.get("script-src") or directives.get("default-src") or []
            if "'unsafe-inline'" in sources:
                findings.append(
                    self.finding(
                        title="CSP allows inline scripts",
                        severity="low",
                        confidence=0.9,
                        description="The CSP includes 'unsafe-inline', weakening protection against injected scripts.",
                        impact="Inline script injection (XSS) is not blocked by the policy.",
                        evidence={"directive": "script-src/default-src", "value": csp[:400]},
                        remediation="Replace 'unsafe-inline' with nonces or hashes for legitimate inline scripts.",
                    )
                )
            if "'unsafe-eval'" in sources:
                findings.append(
                    self.finding(
                        title="CSP allows eval()",
                        severity="low",
                        confidence=0.9,
                        description="The CSP includes 'unsafe-eval', allowing dynamic code execution.",
                        impact="DOM-based injection can execute code more easily.",
                        evidence={"value": csp[:400]},
                        remediation="Remove 'unsafe-eval' and refactor code that relies on eval/new Function.",
                    )
                )
            if not directives.get("default-src") and not directives.get("script-src"):
                findings.append(
                    self.finding(
                        title="CSP is missing script restrictions",
                        severity="low",
                        confidence=0.8,
                        description="The policy does not define default-src or script-src.",
                        impact="Script execution is not constrained by the policy.",
                        evidence={"value": csp[:400]},
                        remediation="Define default-src 'self' and a strict script-src policy.",
                    )
                )
            if "*" in sources:
                findings.append(
                    self.finding(
                        title="CSP uses a wildcard script source",
                        severity="medium",
                        confidence=0.9,
                        description="A wildcard source allows scripts from any origin.",
                        impact="The policy provides little protection against malicious third-party script loading.",
                        evidence={"value": csp[:400]},
                        remediation="Replace '*' with the specific trusted origins required by the application.",
                    )
                )

        if not xfo:
            has_frame_ancestors = bool(parse_csp(csp).get("frame-ancestors")) if csp else False
            if not has_frame_ancestors:
                findings.append(
                    self.finding(
                        title="Missing clickjacking protection",
                        severity="low",
                        confidence=0.75,
                        description=(
                            "Neither X-Frame-Options nor CSP frame-ancestors is configured, so the page can be "
                            "embedded in a third-party frame."
                        ),
                        impact="Attackers may overlay the page to trick users into unintended actions (clickjacking).",
                        evidence={"x_frame_options": None, "frame_ancestors": False},
                        remediation="Add 'X-Frame-Options: DENY' or a CSP 'frame-ancestors' directive.",
                    )
                )
        elif xfo.upper() not in {"DENY", "SAMEORIGIN"}:
            findings.append(
                self.finding(
                    title="Invalid X-Frame-Options value",
                    severity="low",
                    confidence=0.9,
                    description=f"The X-Frame-Options value '{xfo[:60]}' is invalid or deprecated.",
                    impact="Browsers may ignore the clickjacking protection.",
                    evidence={"value": xfo[:100]},
                    remediation="Use 'DENY' or 'SAMEORIGIN', or migrate to CSP frame-ancestors.",
                )
            )

        if not xcto:
            findings.append(
                self.finding(
                    title="Missing X-Content-Type-Options header",
                    severity="low",
                    confidence=0.85,
                    description="The X-Content-Type-Options header is absent, allowing MIME-type sniffing.",
                    impact="Browsers may interpret files as a different content type, enabling some XSS attacks.",
                    evidence={"present": False},
                    remediation="Return 'X-Content-Type-Options: nosniff' on every response.",
                )
            )
        elif xcto.lower() != "nosniff":
            findings.append(
                self.finding(
                    title="Invalid X-Content-Type-Options value",
                    severity="low",
                    confidence=0.9,
                    description=f"Expected 'nosniff' but received '{xcto[:60]}'.",
                    impact="MIME sniffing remains enabled.",
                    evidence={"value": xcto[:100]},
                    remediation="Set the header value to 'nosniff'.",
                )
            )

        if not referrer:
            findings.append(
                self.finding(
                    title="Missing Referrer-Policy header",
                    severity="low",
                    confidence=0.7,
                    description="No Referrer-Policy is configured, so browsers use their default referrer behavior.",
                    impact="Sensitive URL information may leak to third-party sites through the Referer header.",
                    evidence={"present": False},
                    remediation="Use 'Referrer-Policy: strict-origin-when-cross-origin' or a stricter policy.",
                )
            )
        elif referrer.lower() in {"unsafe-url", "no-referrer-when-downgrade"}:
            findings.append(
                self.finding(
                    title="Permissive Referrer-Policy",
                    severity="low",
                    confidence=0.85,
                    description=f"The policy '{referrer}' sends referrer information broadly.",
                    impact="URL paths and query strings can leak to external destinations.",
                    evidence={"value": referrer[:100]},
                    remediation="Use 'strict-origin-when-cross-origin' or 'no-referrer'.",
                )
            )

        if not permissions:
            findings.append(
                self.finding(
                    title="Missing Permissions-Policy header",
                    severity="info",
                    confidence=0.8,
                    description="Permissions-Policy is not configured to restrict powerful browser features.",
                    impact="Third-party content may request capabilities such as camera, microphone or geolocation.",
                    evidence={"present": False},
                    remediation="Define a Permissions-Policy that disables features the site does not use, e.g. 'camera=(), microphone=(), geolocation=()'.",
                )
            )

        if not corp:
            findings.append(
                self.finding(
                    title="Missing Cross-Origin-Resource-Policy header",
                    severity="info",
                    confidence=0.7,
                    description="CORP is not configured. This header limits which origins may embed the resource.",
                    impact="Cross-origin embedding protections are left to browser defaults.",
                    evidence={"present": False},
                    remediation="Set 'Cross-Origin-Resource-Policy: same-origin' or 'same-site' as appropriate.",
                )
            )
        elif corp.lower() not in {"same-origin", "same-site", "cross-origin"}:
            findings.append(
                self.finding(
                    title="Invalid Cross-Origin-Resource-Policy value",
                    severity="info",
                    confidence=0.8,
                    description=f"Unrecognized CORP value '{corp[:60]}'.",
                    impact="The header may be ignored by browsers.",
                    evidence={"value": corp[:100]},
                    remediation="Use 'same-origin', 'same-site' or 'cross-origin'.",
                )
            )

        if not coop:
            findings.append(
                self.finding(
                    title="Missing Cross-Origin-Opener-Policy header",
                    severity="info",
                    confidence=0.6,
                    description="COOP is not configured to isolate the browsing context.",
                    impact="Cross-window interactions such as XS-Leaks are easier to exploit.",
                    evidence={"present": False},
                    remediation="Set 'Cross-Origin-Opener-Policy: same-origin' where compatible.",
                )
            )
        elif coop.lower() not in {"same-origin", "same-origin-allow-popups", "unsafe-none"}:
            findings.append(
                self.finding(
                    title="Invalid Cross-Origin-Opener-Policy value",
                    severity="info",
                    confidence=0.8,
                    description=f"Unrecognized COOP value '{coop[:60]}'.",
                    impact="The header may be ignored by browsers.",
                    evidence={"value": coop[:100]},
                    remediation="Use 'same-origin' or 'same-origin-allow-popups'.",
                )
            )

        return findings
