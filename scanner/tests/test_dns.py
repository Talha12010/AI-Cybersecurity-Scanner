from app.modules.dns_scanner import DnsScanner


def base_records(**overrides):
    records = {
        "a": ["93.184.216.34"],
        "aaaa": [],
        "mx": ["10 mail.example.com."],
        "ns": ["ns1.example.com."],
        "txt": [],
        "dmarc": [],
        "dkim": {},
        "ds": [],
    }
    records.update(overrides)
    return records


def titles(findings):
    return {finding.title for finding in findings}


def test_missing_spf_and_dmarc_are_medium_for_mail_domains():
    findings = DnsScanner().evaluate(base_records(), "example.com")
    spf = next(f for f in findings if f.title == "SPF record is missing")
    dmarc = next(f for f in findings if f.title == "DMARC record is missing")
    assert spf.severity == "medium"
    assert dmarc.severity == "medium"


def test_spf_allow_all_is_high():
    findings = DnsScanner().evaluate(base_records(txt=["v=spf1 include:_spf.example.com +all"]), "example.com")
    allow_all = next(f for f in findings if f.title == "SPF policy allows all senders")
    assert allow_all.severity == "high"


def test_multiple_spf_records_are_flagged():
    findings = DnsScanner().evaluate(
        base_records(txt=["v=spf1 -all", "v=spf1 include:other.example -all"]), "example.com"
    )
    assert "Multiple SPF records published" in titles(findings)


def test_dmarc_none_is_low():
    findings = DnsScanner().evaluate(
        base_records(txt=["v=spf1 -all"], dmarc=["v=DMARC1; p=none; rua=mailto:dmarc@example.com"]),
        "example.com",
    )
    dmarc_none = next(f for f in findings if f.title == "DMARC policy is set to none")
    assert dmarc_none.severity == "low"


def test_dnssec_and_dkim_are_informational():
    findings = DnsScanner().evaluate(base_records(), "example.com")
    dnssec = next(f for f in findings if f.title == "DNSSEC is not enabled")
    dkim = next(f for f in findings if f.title == "DKIM signing was not detected")
    assert dnssec.severity == "info"
    assert dkim.severity == "low"
