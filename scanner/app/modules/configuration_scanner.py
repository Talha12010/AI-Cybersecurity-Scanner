from __future__ import annotations

import asyncio
import re

from app.core.http import SafeHttpError
from app.modules.base import BaseModule, ScanContext

# Strict allowlist of non-destructive configuration probes.
# Only status codes, content types and tiny signature matches are retained.
FILE_PROBES = [
    {
        "path": "/.env",
        "severity": "critical",
        "title": "Environment file is publicly accessible",
        "signatures": ["APP_KEY=", "DB_PASSWORD=", "DB_CONNECTION="],
        "description": "A Laravel-style .env file is served by the web server.",
        "impact": "Application secrets, database credentials and API keys may be exposed to anyone.",
        "remediation": "Block dotfiles at the web server and rotate every credential contained in the file immediately.",
    },
    {
        "path": "/.env.local",
        "severity": "critical",
        "title": "Local environment file is publicly accessible",
        "signatures": ["APP_KEY=", "DB_PASSWORD=", "DB_CONNECTION="],
        "description": "A .env.local file is served by the web server.",
        "impact": "Application secrets and credentials may be exposed.",
        "remediation": "Block dotfiles at the web server and rotate exposed credentials.",
    },
    {
        "path": "/.env.backup",
        "severity": "critical",
        "title": "Environment backup file is publicly accessible",
        "signatures": ["APP_KEY=", "DB_PASSWORD=", "DB_CONNECTION="],
        "description": "An environment backup file is served by the web server.",
        "impact": "Historical secrets and credentials may be exposed.",
        "remediation": "Remove backup files from the web root, block dotfiles and rotate credentials.",
    },
    {
        "path": "/.git/config",
        "severity": "high",
        "title": "Git repository metadata is exposed",
        "signatures": ["[core]", "repositoryformatversion"],
        "description": "The .git directory is accessible, exposing repository metadata.",
        "impact": "Source code, commit history and potentially secrets can be reconstructed.",
        "remediation": "Block access to .git and remove repository metadata from the deployed web root.",
    },
    {
        "path": "/.git/HEAD",
        "severity": "high",
        "title": "Git repository HEAD is exposed",
        "signatures": ["ref: refs/heads/"],
        "description": "The .git/HEAD file is publicly readable.",
        "impact": "Repository internals can be downloaded and analyzed.",
        "remediation": "Block access to the .git directory at the web server.",
    },
    {
        "path": "/wp-config.php.bak",
        "severity": "critical",
        "title": "WordPress configuration backup is exposed",
        "signatures": ["DB_NAME", "DB_PASSWORD"],
        "description": "A backup copy of wp-config.php is accessible.",
        "impact": "Database credentials and WordPress salts may be exposed.",
        "remediation": "Remove the backup file, block backup extensions and rotate database credentials.",
    },
    {
        "path": "/wp-config.php~",
        "severity": "critical",
        "title": "WordPress configuration editor backup is exposed",
        "signatures": ["DB_NAME", "DB_PASSWORD"],
        "description": "An editor backup of wp-config.php is accessible.",
        "impact": "Database credentials may be exposed.",
        "remediation": "Remove the backup file and rotate credentials.",
    },
    {
        "path": "/config.php.bak",
        "severity": "high",
        "title": "PHP configuration backup is exposed",
        "signatures": ["<?php", "password", "database"],
        "description": "A backup of a PHP configuration file is accessible.",
        "impact": "Application configuration and credentials may be exposed.",
        "remediation": "Remove backup files from the web root and block backup file extensions.",
    },
    {
        "path": "/phpinfo.php",
        "severity": "high",
        "title": "phpinfo() page is publicly accessible",
        "signatures": ["PHP Version", "phpinfo()"],
        "description": "A phpinfo page exposes detailed server configuration.",
        "impact": "Attackers learn software versions, file paths and configuration details.",
        "remediation": "Remove phpinfo scripts from production and restrict diagnostics to authenticated administrators.",
    },
    {
        "path": "/info.php",
        "severity": "high",
        "title": "PHP information page is publicly accessible",
        "signatures": ["PHP Version", "phpinfo()"],
        "description": "A PHP information page exposes server configuration.",
        "impact": "Attackers learn software versions and configuration details.",
        "remediation": "Remove diagnostic PHP scripts from production.",
    },
    {
        "path": "/server-status",
        "severity": "medium",
        "title": "Apache server-status is publicly accessible",
        "signatures": ["Apache Server Status", "Server Version"],
        "description": "The Apache mod_status page is exposed.",
        "impact": "Current requests, client addresses and server details are disclosed.",
        "remediation": "Restrict /server-status to localhost or remove mod_status in production.",
    },
    {
        "path": "/server-info",
        "severity": "medium",
        "title": "Apache server-info is publicly accessible",
        "signatures": ["Apache Server Information", "Server Settings"],
        "description": "The Apache mod_info page is exposed.",
        "impact": "Detailed server module and configuration information is disclosed.",
        "remediation": "Restrict /server-info to trusted networks or disable mod_info.",
    },
    {
        "path": "/database.sql",
        "severity": "critical",
        "title": "Database dump is publicly accessible",
        "signatures": ["CREATE TABLE", "INSERT INTO"],
        "description": "A SQL dump file is served from the web root.",
        "impact": "Sensitive application data may be downloadable.",
        "remediation": "Remove the dump from the web root, store backups outside the document root and rotate credentials.",
    },
    {
        "path": "/dump.sql",
        "severity": "critical",
        "title": "Database dump is publicly accessible",
        "signatures": ["CREATE TABLE", "INSERT INTO"],
        "description": "A SQL dump file is served from the web root.",
        "impact": "Sensitive application data may be downloadable.",
        "remediation": "Remove the dump from the web root and store backups in private storage.",
    },
    {
        "path": "/backup.zip",
        "severity": "high",
        "title": "Backup archive is publicly accessible",
        "signatures": [],
        "binary_magic": b"PK\x03\x04",
        "description": "A backup archive is served from the web root.",
        "impact": "Source code, configuration and data backups may be downloadable.",
        "remediation": "Remove the archive from the web root and store backups in private, access-controlled storage.",
    },
    {
        "path": "/backup.tar.gz",
        "severity": "high",
        "title": "Backup archive is publicly accessible",
        "signatures": [],
        "binary_magic": b"\x1f\x8b",
        "description": "A compressed backup archive is served from the web root.",
        "impact": "Source code and data backups may be downloadable.",
        "remediation": "Remove the archive from the web root and store backups in private storage.",
    },
    {
        "path": "/.DS_Store",
        "severity": "low",
        "title": "macOS metadata file is exposed",
        "signatures": [],
        "binary_magic": b"\x00\x00\x00\x01Bud1",
        "description": "A .DS_Store file is served by the web server.",
        "impact": "Directory and file names may be disclosed to attackers.",
        "remediation": "Block dotfiles and remove .DS_Store files from deployed content.",
    },
]

DIRECTORY_PATHS = ["/", "/uploads/", "/images/", "/files/", "/backup/", "/static/"]

DEBUG_MARKERS = [
    "Whoops! There was an error",
    "SQLSTATE[",
    "Fatal error:",
    "Stack trace:",
    "APP_DEBUG=true",
    "Symfony\\Component\\",
]

ADMIN_PATHS = ["/admin", "/admin/login", "/wp-admin/", "/administrator/"]


class ConfigurationScanner(BaseModule):
    id = "configuration"
    name = "Website Configuration"
    category = "configuration"
    description = "Exposed files, directory listings, debug output, cookies and HTTP methods."

    async def run(self, context: ScanContext) -> list:
        findings = []
        await self._check_files(context, findings)
        await self._check_directory_listing(context, findings)
        await self._check_debug_mode(context, findings)
        await self._check_cookies(context, findings)
        await self._check_server_headers(context, findings)
        await self._check_http_methods(context, findings)
        await self._check_admin_endpoints(context, findings)
        return findings

    async def _check_files(self, context: ScanContext, findings: list) -> None:
        for probe in FILE_PROBES:
            if context.client.budget_remaining <= 2:
                return
            url = f"{context.url.rstrip('/')}{probe['path']}"
            try:
                response = await context.client.get(
                    url,
                    follow_redirects=False,
                    max_body=min(4096, context.config.max_probe_body_bytes),
                )
            except SafeHttpError:
                continue
            await asyncio.sleep(0.05)
            if response.status != 200:
                continue

            matched = self._match_probe(response, probe)
            if not matched:
                continue

            findings.append(
                self.finding(
                    title=probe["title"],
                    severity=probe["severity"],
                    confidence=0.95,
                    description=probe["description"],
                    impact=probe["impact"],
                    evidence={
                        "path": probe["path"],
                        "status": response.status,
                        "content_type": response.header("content-type")[:120],
                        "signature_matched": matched,
                    },
                    affected_url=url,
                    remediation=probe["remediation"],
                    references=["https://owasp.org/www-project-top-ten/"],
                )
            )

    @staticmethod
    def _match_probe(response, probe) -> str | None:
        if probe.get("binary_magic"):
            content_type = response.header("content-type").lower()
            if any(token in content_type for token in ("zip", "gzip", "octet-stream", "x-tar")):
                return "content_type_signature"
            prefix = response.text[:8].encode("utf-8", "ignore")
            if prefix.startswith(probe["binary_magic"]):
                return "binary_signature"
            return None
        body = response.text[:4096]
        for signature in probe.get("signatures", []):
            if signature.lower() in body.lower():
                return signature
        return None

    async def _check_directory_listing(self, context: ScanContext, findings: list) -> None:
        base = context.url.rstrip("/")
        for path in DIRECTORY_PATHS:
            if context.client.budget_remaining <= 1:
                return
            url = f"{base}{path}"
            try:
                response = await context.client.get(url, follow_redirects=False, max_body=8192)
            except SafeHttpError:
                continue
            await asyncio.sleep(0.05)
            if response.status == 200 and re.search(r"<title>\s*Index of /", response.text, re.IGNORECASE):
                findings.append(
                    self.finding(
                        title="Directory listing is enabled",
                        severity="medium",
                        confidence=0.95,
                        description="The web server returns an automatic directory index for this path.",
                        impact="Files that are not meant to be listed become discoverable, including backups and configuration data.",
                        evidence={"path": path, "status": response.status, "title_matched": "Index of /"},
                        affected_url=url,
                        remediation="Disable autoindex/directory listing in the web server configuration.",
                        references=["https://owasp.org/www-community/attacks/Directory_traversal"],
                    )
                )

    async def _check_debug_mode(self, context: ScanContext, findings: list) -> None:
        try:
            response = await context.root_response()
        except SafeHttpError:
            return
        body = response.text[:50000]
        matched = next((marker for marker in DEBUG_MARKERS if marker.lower() in body.lower()), None)
        debug_header = response.header("x-debug-token") or response.header("x-debug-token-link")
        if matched or debug_header:
            findings.append(
                self.finding(
                    title="Application debug mode appears to be enabled",
                    severity="high",
                    confidence=0.85 if matched else 0.75,
                    description="The response contains debug markers or debug headers that should never appear in production.",
                    impact="Stack traces, file paths, SQL errors and environment details can leak to attackers.",
                    evidence={
                        "marker": matched,
                        "debug_header": debug_header or None,
                        "status": response.status,
                    },
                    affected_url=response.url,
                    remediation="Set the application environment to production and disable debug output. Route errors to secure logs.",
                )
            )

    async def _check_cookies(self, context: ScanContext, findings: list) -> None:
        try:
            response = await context.root_response()
        except SafeHttpError:
            return
        seen: set[str] = set()
        for raw_cookie in response.set_cookies:
            name = raw_cookie.split("=", 1)[0].strip()
            lowered = raw_cookie.lower()
            if not name or name in seen:
                continue
            seen.add(name)
            is_https = response.url.startswith("https://")
            session_like = bool(re.search(r"(session|auth|token|login|remember|csrf|xsrf)", name, re.IGNORECASE))
            missing_secure = is_https and "secure" not in lowered
            missing_httponly = session_like and "httponly" not in lowered
            missing_samesite = "samesite" not in lowered
            if not (missing_secure or missing_httponly or missing_samesite):
                continue
            issues = []
            if missing_secure:
                issues.append("Secure")
            if missing_httponly:
                issues.append("HttpOnly")
            if missing_samesite:
                issues.append("SameSite")
            severity = "medium" if (missing_secure and is_https) or missing_httponly else "low"
            findings.append(
                self.finding(
                    title=f"Cookie '{name}' is missing security attributes",
                    severity=severity,
                    confidence=0.9,
                    description=f"The cookie does not set: {', '.join(issues)}.",
                    impact="Cookies can be sent over insecure channels, read by scripts, or attached to cross-site requests.",
                    evidence={
                        "cookie_name": name,
                        "missing": issues,
                        "session_like": session_like,
                    },
                    affected_url=response.url,
                    remediation="Set Secure, HttpOnly and SameSite=Lax or Strict on session cookies.",
                    references=["https://owasp.org/www-project-secure-cookie-attributes/"],
                )
            )

    async def _check_server_headers(self, context: ScanContext, findings: list) -> None:
        try:
            response = await context.root_response()
        except SafeHttpError:
            return
        disclosures = {}
        for header in ("server", "x-powered-by", "x-aspnet-version", "x-generator", "via"):
            value = response.header(header)
            if value:
                disclosures[header] = value[:200]
        versioned = {
            name: value
            for name, value in disclosures.items()
            if re.search(r"\d+\.\d+", value) or name in {"x-powered-by", "x-aspnet-version"}
        }
        if versioned:
            findings.append(
                self.finding(
                    title="Server software version information is disclosed",
                    severity="low",
                    confidence=0.8,
                    description="Response headers reveal server software and version details.",
                    impact="Attackers can map disclosed versions to known vulnerabilities to prioritize attacks.",
                    evidence={"headers": versioned},
                    affected_url=response.url,
                    remediation="Remove or minimize Server, X-Powered-By and similar headers at the web server or application layer.",
                )
            )

    async def _check_http_methods(self, context: ScanContext, findings: list) -> None:
        try:
            response = await context.client.options(context.url, follow_redirects=False, max_body=2048)
        except SafeHttpError:
            return
        allow = response.header("allow")
        if not allow:
            return
        methods = {method.strip().upper() for method in allow.split(",")}
        risky = methods & {"TRACE", "TRACK", "PUT", "DELETE", "PATCH", "CONNECT"}
        if not risky:
            return
        severity = "medium" if {"TRACE", "TRACK"} & risky else "low"
        findings.append(
            self.finding(
                title="Potentially unsafe HTTP methods are advertised",
                severity=severity,
                confidence=0.75,
                description=f"The OPTIONS response advertises: {', '.join(sorted(risky))}.",
                impact="Methods such as TRACE can aid cross-site tracing; write methods increase the attack surface.",
                evidence={"allow": allow[:300], "risky_methods": sorted(risky)},
                affected_url=context.url,
                remediation="Disable TRACE/TRACK and restrict write methods to authenticated API endpoints.",
            )
        )

    async def _check_admin_endpoints(self, context: ScanContext, findings: list) -> None:
        base = context.url.rstrip("/")
        for path in ADMIN_PATHS:
            if context.client.budget_remaining <= 1:
                return
            url = f"{base}{path}"
            try:
                response = await context.client.get(url, follow_redirects=False, max_body=4096)
            except SafeHttpError:
                continue
            await asyncio.sleep(0.05)
            if response.status == 200 and re.search(
                r"(type=[\"']password[\"']|login|sign in|wp-login)", response.text[:20000], re.IGNORECASE
            ):
                findings.append(
                    self.finding(
                        title="Administrative login endpoint is publicly reachable",
                        severity="info",
                        confidence=0.7,
                        description=f"An administrative login form is publicly reachable at {path}.",
                        impact="Public admin panels increase exposure to credential attacks; this is informational unless additional weaknesses exist.",
                        evidence={"path": path, "status": response.status},
                        affected_url=url,
                        remediation="Restrict administrative panels by network allowlist, VPN or strong multi-factor authentication.",
                    )
                )
                return
