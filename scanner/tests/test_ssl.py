from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

from app.modules.ssl_scanner import analyze_certificate, hostname_matches


def make_certificate(hostname="example.com", days_valid=90, expired=False, wildcard=False):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, hostname)])
    now = datetime.now(timezone.utc)
    if expired:
        not_before = now - timedelta(days=400)
        not_after = now - timedelta(days=10)
    else:
        not_before = now - timedelta(days=1)
        not_after = now + timedelta(days=days_valid)
    san_name = f"*.{hostname}" if wildcard else hostname
    return (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(not_before)
        .not_valid_after(not_after)
        .add_extension(x509.SubjectAlternativeName([x509.DNSName(san_name)]), critical=False)
        .sign(key, hashes.SHA256())
    )


def test_exact_hostname_match():
    certificate = make_certificate()
    assert hostname_matches("example.com", certificate) is True
    assert hostname_matches("www.example.com", certificate) is False


def test_wildcard_hostname_match():
    certificate = make_certificate(wildcard=True)
    assert hostname_matches("www.example.com", certificate) is True
    assert hostname_matches("a.b.example.com", certificate) is False


def test_certificate_analysis_reports_expiry():
    certificate = make_certificate(days_valid=20)
    info = analyze_certificate(certificate, "example.com")
    assert info["expired"] is False
    assert 18 <= info["days_remaining"] <= 20
    assert info["hostname_matches"] is True
    assert info["key_type"] == "RSA"
    assert info["key_size"] == 2048
    assert info["signature_algorithm"] == "sha256"


def test_expired_certificate_detected():
    certificate = make_certificate(expired=True)
    info = analyze_certificate(certificate, "example.com")
    assert info["expired"] is True
    assert info["days_remaining"] < 0
