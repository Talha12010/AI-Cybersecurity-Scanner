from __future__ import annotations

import asyncio
import socket
import ssl
from datetime import datetime, timezone
from typing import Any

import certifi
from cryptography import x509
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.x509.oid import NameOID

from app.core.http import SafeHttpError
from app.core.ssrf import SSRFError, parse_target, resolve_and_validate
from app.modules.base import BaseModule, ScanContext


def _name_attr(name: x509.Name, oid: x509.ObjectIdentifier) -> str | None:
    values = name.get_attributes_for_oid(oid)
    return values[0].value if values else None


def hostname_matches(hostname: str, certificate: x509.Certificate) -> bool:
    hostname = hostname.lower().rstrip(".")
    try:
        san = certificate.extensions.get_extension_for_class(x509.SubjectAlternativeName)
        dns_names = [str(name).lower().rstrip(".") for name in san.value.get_values_for_type(x509.DNSName)]
        ip_names = [str(name) for name in san.value.get_values_for_type(x509.IPAddress)]
    except x509.ExtensionNotFound:
        dns_names = []
        ip_names = []
        common_name = _name_attr(certificate.subject, NameOID.COMMON_NAME)
        if common_name:
            dns_names = [common_name.lower().rstrip(".")]

    if hostname in ip_names:
        return True

    for pattern in dns_names:
        if pattern == hostname:
            return True
        if pattern.startswith("*.") and hostname.count(".") == pattern.count("."):
            suffix = pattern[1:]
            if hostname.endswith(suffix) and hostname[: -len(suffix)] not in {"", "."}:
                return True
    return False


def analyze_certificate(certificate: x509.Certificate, hostname: str) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    not_after = certificate.not_valid_after_utc
    not_before = certificate.not_valid_before_utc
    public_key = certificate.public_key()

    key_type = "unknown"
    key_size: int | None = None
    if isinstance(public_key, rsa.RSAPublicKey):
        key_type = "RSA"
        key_size = public_key.key_size
    elif isinstance(public_key, ec.EllipticCurvePublicKey):
        key_type = "EC"
        key_size = public_key.curve.key_size

    try:
        san = certificate.extensions.get_extension_for_class(x509.SubjectAlternativeName)
        san_names = [str(name) for name in san.value.get_values_for_type(x509.DNSName)]
    except x509.ExtensionNotFound:
        san_names = []

    return {
        "subject": certificate.subject.rfc4514_string(),
        "issuer": certificate.issuer.rfc4514_string(),
        "issuer_org": _name_attr(certificate.issuer, NameOID.ORGANIZATION_NAME),
        "common_name": _name_attr(certificate.subject, NameOID.COMMON_NAME),
        "serial_number": format(certificate.serial_number, "x"),
        "not_before": not_before.isoformat(),
        "not_after": not_after.isoformat(),
        "days_remaining": (not_after - now).days,
        "expired": not_after <= now,
        "not_yet_valid": not_before > now,
        "signature_algorithm": certificate.signature_hash_algorithm.name
        if certificate.signature_hash_algorithm
        else "unknown",
        "key_type": key_type,
        "key_size": key_size,
        "san": san_names,
        "hostname_matches": hostname_matches(hostname, certificate),
    }


async def _tls_handshake(
    hostname: str,
    port: int,
    *,
    verify: bool,
    tls_version: ssl.TLSVersion | None = None,
    allow_legacy: bool = False,
) -> dict[str, Any]:
    target = await resolve_and_validate(f"https://{hostname}:{port}/")

    def _connect() -> dict[str, Any]:
        context = ssl.create_default_context()
        if verify:
            context.load_verify_locations(certifi.where())
        else:
            context.check_hostname = False
            context.verify_mode = ssl.CERT_NONE
        if tls_version is not None:
            context.minimum_version = tls_version
            context.maximum_version = tls_version
        if allow_legacy:
            try:
                context.set_ciphers("DEFAULT:@SECLEVEL=0")
            except ssl.SSLError:
                pass

        raw_sock = socket.create_connection((target.pinned_ip, port), timeout=10)
        raw_sock.settimeout(10)
        try:
            tls_sock = context.wrap_socket(raw_sock, server_hostname=hostname)
            try:
                der = tls_sock.getpeercert(binary_form=True)
                return {
                    "ok": True,
                    "der": der,
                    "version": tls_sock.version(),
                    "cipher": tls_sock.cipher()[0] if tls_sock.cipher() else None,
                }
            finally:
                tls_sock.close()
        finally:
            try:
                raw_sock.close()
            except OSError:
                pass

    try:
        return await asyncio.wait_for(asyncio.to_thread(_connect), timeout=15)
    except ssl.SSLCertVerificationError as exc:
        return {"ok": False, "error": "certificate_verification_failed", "detail": exc.verify_message}
    except ssl.SSLError as exc:
        return {"ok": False, "error": "tls_error", "detail": str(exc)}
    except (socket.timeout, TimeoutError):
        return {"ok": False, "error": "timeout"}
    except (OSError, SSRFError) as exc:
        return {"ok": False, "error": "connection_failed", "detail": str(exc)}


class SslScanner(BaseModule):
    id = "ssl"
    name = "SSL / TLS Security"
    category = "ssl"
    description = "Certificate validity, trust chain, protocol versions and HTTPS enforcement."

    async def run(self, context: ScanContext) -> list:
        findings = []
        scheme, hostname, _, _ = parse_target(context.url)
        port = 443

        https_attempt = await _tls_handshake(hostname, port, verify=True)
        unverified = await _tls_handshake(hostname, port, verify=False)

        certificate_info: dict[str, Any] | None = None
        if unverified.get("ok") and unverified.get("der"):
            certificate = x509.load_der_x509_certificate(unverified["der"])
            certificate_info = analyze_certificate(certificate, hostname)
            certificate_info["tls_version"] = unverified.get("version")
            certificate_info["cipher"] = unverified.get("cipher")

        if not https_attempt.get("ok") and not unverified.get("ok"):
            error = https_attempt.get("error")
            findings.append(
                self.finding(
                    title="HTTPS is not available",
                    severity="critical",
                    confidence=0.95,
                    description=(
                        "The scanner could not establish a TLS connection to port 443. "
                        "Traffic to this website cannot be protected in transit."
                    ),
                    impact="Attackers on the network path can read and modify traffic in plaintext.",
                    evidence={"error": error, "port": port},
                    affected_url=f"https://{hostname}/",
                    remediation=(
                        "Install a valid TLS certificate from a trusted certificate authority, "
                        "serve the site over HTTPS and redirect all HTTP traffic to HTTPS."
                    ),
                    references=["https://owasp.org/www-project-transport-layer-protection-cheat-sheet/"],
                )
            )
            return findings

        if certificate_info is None:
            findings.append(
                self.finding(
                    title="TLS certificate could not be retrieved",
                    severity="high",
                    confidence=0.6,
                    description="A TLS connection succeeded but the certificate could not be parsed.",
                    evidence={"error": https_attempt.get("error")},
                    affected_url=f"https://{hostname}/",
                    remediation="Verify the server TLS configuration and certificate chain.",
                )
            )
            return findings

        days = certificate_info["days_remaining"]
        cert_url = f"https://{hostname}/"
        if certificate_info["expired"]:
            findings.append(
                self.finding(
                    title="SSL certificate has expired",
                    severity="critical",
                    confidence=1.0,
                    description=f"The TLS certificate expired on {certificate_info['not_after']}.",
                    impact="Browsers will show a security warning and users cannot trust the connection.",
                    evidence=certificate_info,
                    affected_url=cert_url,
                    remediation="Renew the certificate and automate renewal to prevent recurrence.",
                    references=["https://letsencrypt.org/docs/expiration-emails/"],
                )
            )
        elif certificate_info["not_yet_valid"]:
            findings.append(
                self.finding(
                    title="SSL certificate is not yet valid",
                    severity="high",
                    confidence=1.0,
                    description=f"The certificate becomes valid on {certificate_info['not_before']}.",
                    impact="Clients will reject the certificate until its validity period starts.",
                    evidence=certificate_info,
                    affected_url=cert_url,
                    remediation="Check the server clock and install a certificate with a valid start date.",
                )
            )
        elif days <= 15:
            findings.append(
                self.finding(
                    title="SSL certificate expires very soon",
                    severity="high",
                    confidence=1.0,
                    description=f"The certificate expires in {days} day(s) on {certificate_info['not_after']}.",
                    impact="The site will become untrusted and unavailable to secure clients after expiry.",
                    evidence=certificate_info,
                    affected_url=cert_url,
                    remediation="Renew the certificate immediately and configure automated renewal monitoring.",
                )
            )
        elif days <= 30:
            findings.append(
                self.finding(
                    title="SSL certificate expires soon",
                    severity="medium",
                    confidence=1.0,
                    description=f"The certificate expires in {days} day(s).",
                    impact="The certificate will expire within a month unless renewed.",
                    evidence=certificate_info,
                    affected_url=cert_url,
                    remediation="Schedule certificate renewal and verify automated renewal is working.",
                )
            )

        if not https_attempt.get("ok"):
            error = https_attempt.get("error")
            detail = https_attempt.get("detail", "")
            if error == "certificate_verification_failed":
                title = "TLS certificate is not trusted by clients"
                description = (
                    "The certificate chain could not be verified against trusted roots. "
                    f"Verification error: {detail or 'certificate verify failed'}."
                )
                remediation = (
                    "Install the complete certificate chain (leaf + intermediates), use a certificate "
                    "issued by a publicly trusted CA, and verify the hostname is covered by the certificate."
                )
            else:
                title = "TLS handshake failed during verified connection"
                description = f"A verified TLS handshake failed: {detail or error}."
                remediation = "Review the TLS configuration, certificate chain and supported protocol versions."
            findings.append(
                self.finding(
                    title=title,
                    severity="high",
                    confidence=0.95,
                    description=description,
                    impact="Clients may reject the connection or be unable to establish a secure session.",
                    evidence={"error": error, "detail": detail},
                    affected_url=cert_url,
                    remediation=remediation,
                    references=["https://www.ssllabs.com/ssltest/"],
                )
            )

        if not certificate_info["hostname_matches"]:
            findings.append(
                self.finding(
                    title="Certificate does not match the scanned hostname",
                    severity="high",
                    confidence=1.0,
                    description=f"The certificate names do not cover {hostname}.",
                    impact="Browsers will reject the certificate with a hostname mismatch error.",
                    evidence={"hostname": hostname, "san": certificate_info.get("san", [])},
                    affected_url=cert_url,
                    remediation="Issue a certificate that includes the correct hostname in its Subject Alternative Names.",
                )
            )

        signature = (certificate_info.get("signature_algorithm") or "").lower()
        if signature in {"md5", "sha1"}:
            findings.append(
                self.finding(
                    title=f"Weak certificate signature algorithm ({signature.upper()})",
                    severity="high",
                    confidence=1.0,
                    description=f"The certificate is signed using the deprecated {signature.upper()} algorithm.",
                    impact="Collision attacks against the signature algorithm can undermine certificate trust.",
                    evidence={"signature_algorithm": signature},
                    affected_url=cert_url,
                    remediation="Reissue the certificate using SHA-256 or stronger.",
                )
            )

        if certificate_info.get("key_type") == "RSA" and (certificate_info.get("key_size") or 0) < 2048:
            findings.append(
                self.finding(
                    title="Weak RSA key size",
                    severity="medium",
                    confidence=1.0,
                    description=f"The certificate uses a {certificate_info.get('key_size')}-bit RSA key.",
                    impact="Short RSA keys are increasingly feasible to factor with modern hardware.",
                    evidence={"key_size": certificate_info.get("key_size")},
                    affected_url=cert_url,
                    remediation="Reissue the certificate with an RSA key of at least 2048 bits (4096 recommended) or an ECDSA P-256 key.",
                )
            )

        protocols: dict[str, bool] = {}
        for label, version, legacy in (
            ("TLS 1.3", ssl.TLSVersion.TLSv1_3, False),
            ("TLS 1.2", ssl.TLSVersion.TLSv1_2, False),
            ("TLS 1.1", ssl.TLSVersion.TLSv1_1, True),
            ("TLS 1.0", ssl.TLSVersion.TLSv1, True),
        ):
            result = await _tls_handshake(hostname, port, verify=False, tls_version=version, allow_legacy=legacy)
            protocols[label] = bool(result.get("ok"))

        if protocols.get("TLS 1.0"):
            findings.append(
                self.finding(
                    title="Deprecated TLS 1.0 protocol is enabled",
                    severity="high",
                    confidence=0.9,
                    description="The server accepts TLS 1.0 connections, a protocol deprecated by RFC 8996.",
                    impact="TLS 1.0 has known weaknesses and is not compliant with modern security standards.",
                    evidence={"protocols": protocols},
                    affected_url=cert_url,
                    remediation="Disable TLS 1.0 and TLS 1.1; allow only TLS 1.2 and TLS 1.3.",
                    references=["https://datatracker.ietf.org/doc/rfc8996/"],
                )
            )
        if protocols.get("TLS 1.1"):
            findings.append(
                self.finding(
                    title="Deprecated TLS 1.1 protocol is enabled",
                    severity="medium",
                    confidence=0.9,
                    description="The server accepts TLS 1.1 connections, a protocol deprecated by RFC 8996.",
                    impact="TLS 1.1 lacks modern cipher requirements and should not be used.",
                    evidence={"protocols": protocols},
                    affected_url=cert_url,
                    remediation="Disable TLS 1.1 and allow only TLS 1.2 and TLS 1.3.",
                    references=["https://datatracker.ietf.org/doc/rfc8996/"],
                )
            )

        await self._check_http_redirect(context, hostname, findings)

        findings.append(
            self.finding(
                title="TLS configuration summary",
                severity="info",
                confidence=1.0,
                description="Certificate and protocol details collected during the assessment.",
                evidence={
                    "certificate": certificate_info,
                    "protocols_enabled": protocols,
                    "verified_handshake": https_attempt.get("ok", False),
                },
                affected_url=cert_url,
            )
        )
        return findings

    async def _check_http_redirect(self, context: ScanContext, hostname: str, findings: list) -> None:
        try:
            http_response = await context.client.get(
                f"http://{hostname}/", follow_redirects=False, max_body=2048
            )
        except SafeHttpError:
            return

        if http_response.is_redirect:
            location = (http_response.redirect_location() or "").lower()
            if not location.startswith("https://"):
                findings.append(
                    self.finding(
                        title="HTTP redirect does not upgrade to HTTPS",
                        severity="medium",
                        confidence=0.9,
                        description="The HTTP endpoint redirects to a non-HTTPS destination.",
                        impact="Users can be downgraded to an insecure connection.",
                        evidence={"status": http_response.status, "location": location[:200]},
                        affected_url=f"http://{hostname}/",
                        remediation="Redirect all HTTP requests to the HTTPS URL of the same host.",
                    )
                )
            return

        if 200 <= http_response.status < 300 and http_response.body_bytes > 0:
            findings.append(
                self.finding(
                    title="Website content is served over plain HTTP",
                    severity="high",
                    confidence=0.9,
                    description="The HTTP endpoint returns content instead of redirecting to HTTPS.",
                    impact="Users connecting over HTTP are exposed to interception and modification.",
                    evidence={"status": http_response.status, "content_type": http_response.header("content-type")},
                    affected_url=f"http://{hostname}/",
                    remediation=(
                        "Redirect every HTTP request to HTTPS with a 301 response and enable HSTS "
                        "with a long max-age after verifying all subdomains support HTTPS."
                    ),
                )
            )
