from __future__ import annotations

import re
import secrets
from urllib.parse import urlencode, urlsplit, urlunsplit

from bs4 import BeautifulSoup

from app.core.http import SafeHttpError
from app.modules.base import BaseModule, ScanContext

PROBE_ORIGIN = "https://sentinel-ai-probe.example"
REDIRECT_MARKER_HOST = "sentinel-ai-open-redirect-check.invalid"
REDIRECT_PARAMS = ["next", "redirect", "return", "url"]
SENSITIVE_COMMENT_RE = re.compile(
    r"(password|passwd|api[_-]?key|secret|token|private[_-]?key|db[_-]?pass)", re.IGNORECASE
)


def _with_query(url: str, params: dict[str, str]) -> str:
    parts = urlsplit(url)
    query = parts.query
    extra = urlencode(params)
    query = f"{query}&{extra}" if query else extra
    return urlunsplit((parts.scheme, parts.netloc, parts.path or "/", query, ""))


class VulnerabilitiesScanner(BaseModule):
    id = "vulnerabilities"
    name = "Safe Web Vulnerability Checks"
    category = "vulnerabilities"
    description = "Passive and harmless active checks: CORS, mixed content, reflection, redirects, disclosure."

    async def run(self, context: ScanContext) -> list:
        findings = []
        try:
            response = await context.root_response()
        except SafeHttpError:
            return findings

        await self._check_mixed_content(context, response, findings)
        await self._check_cors(context, findings)
        if context.client.allow_active_checks:
            await self._check_reflection(context, findings)
            await self._check_open_redirect(context, findings)
        self._check_html_comments(response.text, response.url, findings)
        return findings

    async def _check_mixed_content(self, context: ScanContext, response, findings: list) -> None:
        if not response.url.startswith("https://") or not response.is_html:
            return
        soup = BeautifulSoup(response.text[:1_000_000], "html.parser")
        insecure: list[dict[str, str]] = []
        for tag, attribute in (
            ("script", "src"),
            ("link", "href"),
            ("img", "src"),
            ("iframe", "src"),
            ("form", "action"),
            ("audio", "src"),
            ("video", "src"),
            ("source", "src"),
        ):
            for element in soup.find_all(tag):
                value = str(element.get(attribute) or "")
                if value.startswith("http://"):
                    insecure.append({"tag": tag, "attribute": attribute, "url": value[:300]})
                    if len(insecure) >= 10:
                        break
            if len(insecure) >= 10:
                break
        if insecure:
            form_targets = [item for item in insecure if item["tag"] == "form"]
            findings.append(
                self.finding(
                    title="Mixed content: insecure resources loaded over HTTP",
                    severity="high" if form_targets else "medium",
                    confidence=0.95,
                    description=(
                        f"{len(insecure)} resource reference(s) use plain HTTP on an HTTPS page. "
                        "Browsers block or warn about mixed active content."
                    ),
                    impact=(
                        "HTTP resources can be modified by network attackers, undermining the integrity of the "
                        "secure page and enabling script injection when active content is involved."
                    ),
                    evidence={"insecure_resources": insecure, "count": len(insecure)},
                    affected_url=response.url,
                    remediation="Serve every resource over HTTPS and update hardcoded http:// references to https:// or protocol-relative URLs.",
                    references=["https://developer.mozilla.org/en-US/docs/Web/Security/Mixed_content"],
                )
            )

    async def _check_cors(self, context: ScanContext, findings: list) -> None:
        try:
            response = await context.client.get(
                context.url,
                headers={"Origin": PROBE_ORIGIN},
                follow_redirects=True,
                max_body=4096,
            )
        except SafeHttpError:
            return

        allow_origin = response.header("access-control-allow-origin")
        allow_credentials = response.header("access-control-allow-credentials").lower() == "true"
        if not allow_origin:
            return

        reflected = allow_origin.strip() == PROBE_ORIGIN or allow_origin.strip() == "null"
        wildcard = allow_origin.strip() == "*"

        if reflected and allow_credentials:
            findings.append(
                self.finding(
                    title="CORS reflects arbitrary origins with credentials",
                    severity="high",
                    confidence=0.95,
                    description=(
                        "The server reflects an attacker-controlled Origin header while allowing credentials. "
                        "Any website can make authenticated cross-origin requests and read the responses."
                    ),
                    impact="An attacker can read sensitive authenticated data from victim sessions.",
                    evidence={
                        "request_origin": PROBE_ORIGIN,
                        "access_control_allow_origin": allow_origin,
                        "access_control_allow_credentials": allow_credentials,
                    },
                    affected_url=response.url,
                    remediation=(
                        "Return Access-Control-Allow-Origin only for an explicit allowlist of trusted origins. "
                        "Never combine reflected origins with Access-Control-Allow-Credentials: true."
                    ),
                    references=["https://owasp.org/www-community/attacks/CORS_OriginHeaderScrutiny"],
                )
            )
        elif wildcard and allow_credentials:
            findings.append(
                self.finding(
                    title="CORS wildcard combined with credentials",
                    severity="medium",
                    confidence=0.9,
                    description=(
                        "The server returns Access-Control-Allow-Origin: * together with credentials. "
                        "Browsers reject this combination, but it signals a broken CORS policy."
                    ),
                    impact="Authenticated cross-origin access may be misconfigured or become exploitable after future changes.",
                    evidence={"access_control_allow_origin": allow_origin, "allow_credentials": True},
                    affected_url=response.url,
                    remediation="Use an explicit origin allowlist and remove wildcard CORS on authenticated endpoints.",
                )
            )
        elif reflected and not allow_credentials:
            findings.append(
                self.finding(
                    title="CORS reflects arbitrary origins",
                    severity="low",
                    confidence=0.7,
                    description=(
                        "The server reflects any Origin header without credentials. This may be intentional for a public API, "
                        "but it should be reviewed."
                    ),
                    impact="Public unauthenticated data can be read cross-origin; the risk grows if credentials are added later.",
                    evidence={"access_control_allow_origin": allow_origin, "allow_credentials": False},
                    affected_url=response.url,
                    remediation="Restrict Access-Control-Allow-Origin to known trusted origins.",
                )
            )

    async def _check_reflection(self, context: ScanContext, findings: list) -> None:
        marker = f"sentinelai{secrets.token_hex(6)}"
        probe_url = _with_query(context.url, {"sentinel_probe": marker})
        try:
            response = await context.client.get(probe_url, follow_redirects=True, max_body=1_000_000)
        except SafeHttpError:
            return
        if marker in response.text and response.is_html:
            findings.append(
                self.finding(
                    title="Reflected input detected (potential XSS)",
                    severity="low",
                    confidence=0.45,
                    description=(
                        "A harmless alphanumeric marker supplied in a query parameter was reflected in the HTML response. "
                        "This alone does not prove cross-site scripting, but reflected input requires careful output encoding."
                    ),
                    impact="If the reflected value is later placed into an executable context without encoding, it may enable XSS.",
                    evidence={"parameter": "sentinel_probe", "reflected": True, "marker": marker},
                    affected_url=probe_url,
                    remediation=(
                        "Contextually encode all reflected output and apply a strict Content-Security-Policy. "
                        "Validate that reflection is not placed inside script, style or attribute contexts."
                    ),
                    references=["https://owasp.org/www-community/attacks/Cross_Site_Scripting"],
                )
            )

    async def _check_open_redirect(self, context: ScanContext, findings: list) -> None:
        for param in REDIRECT_PARAMS[:3]:
            if context.client.budget_remaining <= 2:
                return
            probe_url = _with_query(context.url, {param: f"//{REDIRECT_MARKER_HOST}/"})
            try:
                response = await context.client.get(probe_url, follow_redirects=False, max_body=2048)
            except SafeHttpError:
                continue
            if not response.is_redirect:
                continue
            location = response.redirect_location() or ""
            normalized = location.strip().lower()
            if REDIRECT_MARKER_HOST in normalized:
                findings.append(
                    self.finding(
                        title="Potential open redirect",
                        severity="medium",
                        confidence=0.85,
                        description=(
                            f"The '{param}' parameter controls a redirect target and accepts an external host. "
                            "The scanner did not follow the redirect."
                        ),
                        impact="Attackers can use the trusted domain to redirect users to malicious sites for phishing.",
                        evidence={"parameter": param, "status": response.status, "location": location[:300]},
                        affected_url=probe_url,
                        remediation=(
                            "Only redirect to relative paths or an explicit allowlist of destinations. "
                            "Reject values containing scheme-relative URLs or external hosts."
                        ),
                        references=["https://owasp.org/www-community/attacks/Unvalidated_Redirects_and_Forwards_Cheat_Sheet"],
                    )
                )
                return

    def _check_html_comments(self, html: str, url: str, findings: list) -> None:
        if not html:
            return
        soup = BeautifulSoup(html[:1_000_000], "html.parser")
        matches: list[str] = []
        for comment in soup.find_all(string=lambda text: isinstance(text, type(soup.new_string("")))):
            text = str(comment)
            if SENSITIVE_COMMENT_RE.search(text):
                snippet = re.sub(r"\s+", " ", text).strip()[:160]
                if snippet not in matches:
                    matches.append(snippet)
            if len(matches) >= 3:
                break
        if matches:
            findings.append(
                self.finding(
                    title="Potentially sensitive information in HTML comments",
                    severity="low",
                    confidence=0.4,
                    description="HTML comments contain keywords that may indicate leaked implementation details.",
                    impact="Comments can reveal internal paths, credentials or implementation hints to attackers.",
                    evidence={"matches": matches},
                    affected_url=url,
                    remediation="Remove sensitive comments from production HTML and review template output.",
                )
            )
