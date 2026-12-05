from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Iterable

from bs4 import BeautifulSoup

from app.modules.base import BaseModule, ScanContext
from app.services.eol import EndOfLifeClient
from app.services.osv import OsvClient


@dataclass
class DetectedTech:
    name: str
    version: str | None
    source: str
    category: str
    osv_package: str | None = None
    osv_ecosystem: str = "npm"
    eol_product: str | None = None


VERSION_PATTERNS: dict[str, list[str]] = {
    "jQuery": [
        r"jquery[-.@/](\d+\.\d+(?:\.\d+)?)(?:\.min)?\.js",
        r"jquery[^\"'\s]*[?&]ver=(\d+\.\d+(?:\.\d+)?)",
        r"jQuery\s+v?(\d+\.\d+(?:\.\d+)?)",
        r"jquery@(\d+\.\d+(?:\.\d+)?)",
    ],
    "Bootstrap": [
        r"bootstrap(?:\.min)?\.(?:css|js)[^\"'\s]*[?&]ver=(\d+\.\d+(?:\.\d+)?)",
        r"bootstrap[/@-](\d+\.\d+(?:\.\d+)?)",
        r"Bootstrap\s+v(\d+\.\d+(?:\.\d+)?)",
    ],
    "React": [
        r"react(?:\.production|\.development)?(?:\.min)?\.js[^\"'\s]*[?&]v?=(\d+\.\d+(?:\.\d+)?)",
        r"react@(\d+\.\d+(?:\.\d+)?)",
    ],
    "Vue.js": [
        r"vue(?:\.min)?\.js[^\"'\s]*[?&]v=(\d+\.\d+(?:\.\d+)?)",
        r"vue@(\d+\.\d+(?:\.\d+)?)",
    ],
    "Angular": [
        r"ng-version=[\"'](\d+\.\d+(?:\.\d+)?)",
    ],
    "Lodash": [
        r"lodash(?:\.min)?\.js[^\"'\s]*[?&]v?=(\d+\.\d+(?:\.\d+)?)",
        r"lodash@(\d+\.\d+(?:\.\d+)?)",
    ],
    "Moment.js": [
        r"moment(?:\.min)?\.js[^\"'\s]*[?&]v?=(\d+\.\d+(?:\.\d+)?)",
        r"moment@(\d+\.\d+(?:\.\d+)?)",
    ],
    "Font Awesome": [
        r"font-?awesome(?:-free)?[/@-](\d+\.\d+(?:\.\d+)?)",
        r"@fortawesome/fontawesome-free@(\d+\.\d+(?:\.\d+)?)",
    ],
}

OSV_PACKAGES = {
    "jQuery": ("jquery", "npm"),
    "Bootstrap": ("bootstrap", "npm"),
    "React": ("react", "npm"),
    "Vue.js": ("vue", "npm"),
    "Angular": ("@angular/core", "npm"),
    "Lodash": ("lodash", "npm"),
    "Moment.js": ("moment", "npm"),
    "Font Awesome": ("@fortawesome/fontawesome-free", "npm"),
    "Drupal": ("drupal/core", "Packagist"),
}

EOL_PRODUCT_MAP = {
    "WordPress": "wordpress",
    "Drupal": "drupal",
    "Joomla": "joomla",
    "PHP": "php",
    "nginx": "nginx",
    "Apache": "apache",
    "MySQL": "mysql",
}

CMS_GENERATOR_PATTERNS = [
    ("WordPress", re.compile(r"WordPress\s*(\d+\.\d+(?:\.\d+)?)", re.IGNORECASE)),
    ("Drupal", re.compile(r"Drupal\s*(\d+(?:\.\d+)*)", re.IGNORECASE)),
    ("Joomla", re.compile(r"Joomla!?(?:\s*(\d+\.\d+(?:\.\d+)?))?", re.IGNORECASE)),
]


def extract_version(patterns: Iterable[str], text: str) -> str | None:
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            return match.group(1)
    return None


def detect_technologies(html: str, headers: dict[str, str], cookies: list[str]) -> list[DetectedTech]:
    soup = BeautifulSoup(html or "", "html.parser")
    asset_urls: list[str] = []
    for tag, attribute in (("script", "src"), ("link", "href"), ("img", "src")):
        for element in soup.find_all(tag):
            value = element.get(attribute)
            if value:
                asset_urls.append(str(value))
    inline_scripts = " ".join(script.get_text(" ", strip=False) for script in soup.find_all("script") if not script.get("src"))
    full_html = (html or "")[:1_000_000]
    haystack = " ".join(asset_urls) + " " + inline_scripts + " " + full_html

    detected: dict[str, DetectedTech] = {}

    for name, patterns in VERSION_PATTERNS.items():
        version = extract_version(patterns, haystack)
        if version:
            package, ecosystem = OSV_PACKAGES.get(name, (None, "npm"))
            detected[name] = DetectedTech(
                name=name,
                version=version,
                source="HTML asset reference",
                category="frontend",
                osv_package=package,
                osv_ecosystem=ecosystem,
            )
        elif name == "React" and re.search(r"(data-reactroot|react-dom|__REACT_DEVTOOLS)", full_html):
            detected[name] = DetectedTech("React", None, "HTML markers", "frontend")
        elif name == "Vue.js" and re.search(r"(data-v-[0-9a-f]{6,}|__VUE__)", full_html):
            detected[name] = DetectedTech("Vue.js", None, "HTML markers", "frontend")
        elif name == "Angular" and re.search(r"ng-app|ng-controller", full_html):
            detected[name] = DetectedTech("Angular", None, "HTML markers", "frontend")

    generator = soup.find("meta", attrs={"name": re.compile("^generator$", re.IGNORECASE)})
    generator_content = str(generator.get("content", "")) if generator else ""
    for cms_name, pattern in CMS_GENERATOR_PATTERNS:
        match = pattern.search(generator_content)
        if match:
            version = match.group(1) if match.groups() else None
            package, ecosystem = OSV_PACKAGES.get(cms_name, (None, "npm"))
            detected[cms_name] = DetectedTech(
                name=cms_name,
                version=version,
                source="meta generator",
                category="cms",
                osv_package=package,
                osv_ecosystem=ecosystem,
                eol_product=EOL_PRODUCT_MAP.get(cms_name),
            )

    if "WordPress" not in detected and re.search(r"/wp-(content|includes)/", full_html):
        version = extract_version([r"/wp-(?:includes|content)/[^\"'\s]*[?&]ver=(\d+\.\d+(?:\.\d+)?)"], haystack)
        detected["WordPress"] = DetectedTech(
            "WordPress", version, "wp-content paths", "cms", eol_product="wordpress"
        )

    server = headers.get("server", "")
    for name, pattern, eol in (
        ("nginx", r"nginx/(\d+\.\d+(?:\.\d+)?)", "nginx"),
        ("Apache", r"Apache/(\d+\.\d+(?:\.\d+)?)", "apache"),
    ):
        match = re.search(pattern, server, re.IGNORECASE)
        if match:
            detected[name] = DetectedTech(name, match.group(1), "Server header", "server", eol_product=eol)
        elif re.search(rf"\b{name}\b", server, re.IGNORECASE):
            detected[name] = DetectedTech(name, None, "Server header", "server", eol_product=eol)

    powered_by = headers.get("x-powered-by", "")
    php_match = re.search(r"PHP/(\d+\.\d+(?:\.\d+)?)", powered_by, re.IGNORECASE)
    if php_match:
        detected["PHP"] = DetectedTech("PHP", php_match.group(1), "X-Powered-By header", "server", eol_product="php")
    elif "php" in powered_by.lower():
        detected["PHP"] = DetectedTech("PHP", None, "X-Powered-By header", "server", eol_product="php")

    asp_match = re.search(r"ASP\.NET", powered_by, re.IGNORECASE) or headers.get("x-aspnet-version")
    if asp_match:
        detected["ASP.NET"] = DetectedTech("ASP.NET", headers.get("x-aspnet-version"), "Response headers", "framework")

    if re.search(r"/_next/static/", full_html):
        detected["Next.js"] = DetectedTech("Next.js", None, "Next.js asset paths", "framework")
    if "__NUXT__" in full_html:
        detected["Nuxt"] = DetectedTech("Nuxt", None, "Nuxt runtime marker", "framework")
    if headers.get("x-shopid") or "cdn.shopify.com" in full_html:
        detected["Shopify"] = DetectedTech("Shopify", None, "Shopify headers/assets", "platform")
    if any("laravel_session" in cookie for cookie in cookies):
        detected["Laravel"] = DetectedTech("Laravel", None, "Session cookie", "framework")
    if "cloudflare" in server.lower():
        detected["Cloudflare"] = DetectedTech("Cloudflare", None, "Server header", "cdn")

    return sorted(detected.values(), key=lambda tech: tech.name)


class DependenciesScanner(BaseModule):
    id = "dependencies"
    name = "Dependencies & Software"
    category = "dependencies"
    description = "Technology fingerprinting and exact-version advisory matching (OSV / NVD / GitHub)."

    def __init__(self) -> None:
        self.osv = OsvClient()
        self.eol = EndOfLifeClient()

    async def run(self, context: ScanContext) -> list:
        findings = []
        try:
            response = await context.root_response()
        except Exception:
            return findings

        headers = {key.lower(): value for key, value in response.headers.items()}
        technologies = detect_technologies(response.text, headers, response.set_cookies)

        if not technologies:
            findings.append(
                self.finding(
                    title="No reliably identifiable software versions",
                    severity="info",
                    confidence=0.6,
                    description="No technology versions could be reliably fingerprinted from public responses.",
                    impact="Dependency vulnerability matching could not be performed.",
                    evidence={"technologies": []},
                    affected_url=response.url,
                )
            )
            return findings

        findings.append(
            self.finding(
                title="Detected technologies and versions",
                severity="info",
                confidence=0.9,
                description="Technologies identified from public responses. Only exact version matches are checked against advisories.",
                evidence={
                    "technologies": [
                        {
                            "name": tech.name,
                            "version": tech.version,
                            "source": tech.source,
                            "category": tech.category,
                        }
                        for tech in technologies
                    ]
                },
                affected_url=response.url,
            )
        )

        osv_queries = 0
        osv_failures = 0
        seen_advisories: set[tuple[str, str]] = set()

        for tech in technologies:
            if not tech.version or not tech.osv_package:
                continue
            if osv_queries >= 10:
                break
            osv_queries += 1
            before_errors = self.osv.errors
            advisories = await self.osv.query(tech.osv_package, tech.version, tech.osv_ecosystem)
            if self.osv.errors > before_errors:
                osv_failures += 1
            for advisory in advisories:
                key = (tech.osv_package, advisory.osv_id)
                if key in seen_advisories:
                    continue
                seen_advisories.add(key)
                identifier = advisory.cve_id or advisory.osv_id
                fixed = advisory.fixed_version
                findings.append(
                    self.finding(
                        title=f"{tech.name} {tech.version} is affected by {identifier}",
                        severity=advisory.severity,
                        confidence=0.95,
                        description=(
                            f"{advisory.summary}. Detected {tech.name} version {tech.version} matches the affected "
                            f"range in advisory {advisory.osv_id}. {advisory.details}"
                        ).strip()[:2500],
                        impact="The detected version is explicitly listed as affected by a published security advisory.",
                        evidence={
                            "package": tech.osv_package,
                            "detected_version": tech.version,
                            "osv_id": advisory.osv_id,
                            "cve": advisory.cve_id,
                            "fixed_version": fixed,
                            "affected_ranges": advisory.affected_ranges,
                            "match_basis": "exact package name + detected version",
                        },
                        affected_url=response.url,
                        remediation=(
                            f"Upgrade {tech.name} to version {fixed} or later."
                            if fixed
                            else f"Upgrade {tech.name} to a supported release that is not affected by {advisory.osv_id}."
                        ),
                        references=advisory.references,
                        cve_id=advisory.cve_id,
                        cvss_score=advisory.cvss_score,
                        package=tech.osv_package,
                        detected_version=tech.version,
                        fixed_version=fixed,
                    )
                )

        if osv_queries and osv_failures == osv_queries and self.osv.config.enable_osv:
            findings.append(
                self.finding(
                    title="Vulnerability database lookup was unavailable",
                    severity="info",
                    confidence=0.5,
                    description="OSV.dev could not be reached, so dependency advisories could not be matched during this scan.",
                    impact="Dependency findings may be incomplete. Re-run the scan when external connectivity is available.",
                    evidence={"osv_queries": osv_queries},
                    affected_url=response.url,
                )
            )

        eol_checks = 0
        for tech in technologies:
            if not tech.version or not tech.eol_product:
                continue
            if eol_checks >= 6:
                break
            eol_checks += 1
            result = await self.eol.check(tech.eol_product, tech.version)
            if not result:
                continue
            if result.eol:
                findings.append(
                    self.finding(
                        title=f"{tech.name} {tech.version} is end-of-life",
                        severity="high",
                        confidence=0.9,
                        description=(
                            f"{tech.name} {tech.version} belongs to an end-of-life release cycle"
                            + (f" (end of life: {result.eol_date})" if result.eol_date else "")
                            + ". Security fixes are no longer provided for this cycle."
                        ),
                        impact="Known vulnerabilities in the software will not receive official security patches.",
                        evidence={
                            "product": result.product,
                            "cycle": result.cycle,
                            "eol_date": result.eol_date,
                            "latest": result.latest,
                        },
                        affected_url=response.url,
                        remediation=f"Upgrade to a supported {tech.name} release (latest available: {result.latest or 'see vendor'}).",
                        references=[f"https://endoflife.date/{result.product}"],
                    )
                )
            elif result.outdated and result.latest:
                findings.append(
                    self.finding(
                        title=f"{tech.name} is not on the latest patch release",
                        severity="low",
                        confidence=0.7,
                        description=f"Detected {tech.name} {tech.version}, while {result.latest} is available for this release cycle.",
                        impact="Older patch releases may miss security and reliability fixes.",
                        evidence={"detected_version": tech.version, "latest": result.latest, "cycle": result.cycle},
                        affected_url=response.url,
                        remediation=f"Update to {tech.name} {result.latest}.",
                        references=[f"https://endoflife.date/{result.product}"],
                    )
                )

        return findings
