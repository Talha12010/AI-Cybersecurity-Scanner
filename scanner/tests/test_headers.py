from app.modules.headers_scanner import HeadersScanner


def severities(findings):
    return {finding.severity for finding in findings}


def test_missing_headers_are_not_critical():
    findings = HeadersScanner().evaluate({}, is_https=True)
    assert "critical" not in severities(findings)
    assert "high" not in severities(findings)
    titles = {finding.title for finding in findings}
    assert "Missing Strict-Transport-Security header" in titles
    assert "Missing Content-Security-Policy header" in titles
    assert "Missing X-Content-Type-Options header" in titles


def test_short_hsts_max_age_is_flagged():
    findings = HeadersScanner().evaluate(
        {"strict-transport-security": "max-age=600"}, is_https=True
    )
    titles = [finding.title for finding in findings]
    assert "HSTS max-age is too short" in titles
    assert "HSTS does not cover subdomains" in titles


def test_csp_unsafe_directives_are_flagged():
    headers = {
        "content-security-policy": "default-src *; script-src * 'unsafe-inline' 'unsafe-eval'",
        "x-frame-options": "DENY",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "camera=()",
        "cross-origin-resource-policy": "same-origin",
        "cross-origin-opener-policy": "same-origin",
        "strict-transport-security": "max-age=31536000; includeSubDomains",
    }
    findings = HeadersScanner().evaluate(headers, is_https=True)
    titles = {finding.title for finding in findings}
    assert "CSP allows inline scripts" in titles
    assert "CSP allows eval()" in titles
    assert "CSP uses a wildcard script source" in titles


def test_frame_ancestors_compensates_for_missing_x_frame_options():
    headers = {
        "content-security-policy": "default-src 'self'; frame-ancestors 'self'",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "permissions-policy": "camera=()",
        "cross-origin-resource-policy": "same-origin",
        "cross-origin-opener-policy": "same-origin",
        "strict-transport-security": "max-age=31536000; includeSubDomains",
    }
    findings = HeadersScanner().evaluate(headers, is_https=True)
    titles = {finding.title for finding in findings}
    assert "Missing clickjacking protection" not in titles


def test_fully_configured_headers_have_no_actionable_findings():
    headers = {
        "strict-transport-security": "max-age=31536000; includeSubDomains",
        "content-security-policy": "default-src 'self'; script-src 'self' 'nonce-abc123'; object-src 'none'; frame-ancestors 'self'",
        "x-frame-options": "DENY",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "camera=(), microphone=()",
        "cross-origin-resource-policy": "same-origin",
        "cross-origin-opener-policy": "same-origin",
    }
    findings = HeadersScanner().evaluate(headers, is_https=True)
    actionable = [finding for finding in findings if finding.severity != "info"]
    assert actionable == []


def test_hsts_ignored_on_plain_http():
    findings = HeadersScanner().evaluate({}, is_https=False)
    titles = {finding.title for finding in findings}
    assert "Missing Strict-Transport-Security header" not in titles
