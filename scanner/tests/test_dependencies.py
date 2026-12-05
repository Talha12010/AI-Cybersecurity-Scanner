from app.modules.dependencies_scanner import detect_technologies
from app.services.osv import OsvClient

HTML = """
<html>
<head>
  <meta name="generator" content="WordPress 6.4.2">
  <script src="/wp-includes/js/jquery/jquery-3.6.0.min.js"></script>
  <link rel="stylesheet" href="/css/bootstrap.min.css?ver=5.2.3">
  <script src="/react.production.min.js?v=18.2.0"></script>
  <div ng-version="15.2.0"></div>
</head>
<body></body>
</html>
"""


def test_detects_frontend_and_cms_versions():
    technologies = {tech.name: tech for tech in detect_technologies(HTML, {}, [])}
    assert technologies["WordPress"].version == "6.4.2"
    assert technologies["jQuery"].version == "3.6.0"
    assert technologies["Bootstrap"].version == "5.2.3"
    assert technologies["React"].version == "18.2.0"
    assert technologies["Angular"].version == "15.2.0"


def test_detects_server_software_from_headers():
    technologies = {
        tech.name: tech
        for tech in detect_technologies("", {"server": "nginx/1.24.0", "x-powered-by": "PHP/8.1.12"}, [])
    }
    assert technologies["nginx"].version == "1.24.0"
    assert technologies["PHP"].version == "8.1.12"


def test_no_version_means_no_osv_package():
    technologies = {tech.name: tech for tech in detect_technologies("<script src='/wp-content/app.js'></script>", {}, [])}
    assert technologies["WordPress"].version is None


def test_osv_matching_requires_exact_package_and_extracts_fix():
    client = OsvClient()
    vuln = {
        "id": "GHSA-xxxx-yyyy-zzzz",
        "aliases": ["CVE-2023-12345"],
        "summary": "Test vulnerability",
        "details": "A test advisory.",
        "severity": [{"type": "CVSS_V3", "score": "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"}],
        "affected": [
            {
                "package": {"name": "jquery", "ecosystem": "npm"},
                "ranges": [{"type": "SEMVER", "events": [{"introduced": "0"}, {"fixed": "3.6.3"}]}],
            }
        ],
        "references": [{"url": "https://example.com/advisory"}],
    }
    match = client._to_match(vuln, "jquery", "3.6.0", "npm")
    assert match is not None
    assert match.cve_id == "CVE-2023-12345"
    assert match.fixed_version == "3.6.3"
    assert match.severity == "critical"
    assert match.cvss_score == 9.8
    assert match.references == ["https://example.com/advisory"]


def test_osv_matching_ignores_other_packages():
    client = OsvClient()
    vuln = {
        "id": "GHSA-1",
        "affected": [{"package": {"name": "lodash", "ecosystem": "npm"}, "ranges": []}],
    }
    match = client._to_match(vuln, "jquery", "3.6.0", "npm")
    assert match is None
