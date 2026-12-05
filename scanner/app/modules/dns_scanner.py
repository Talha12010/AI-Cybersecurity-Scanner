from __future__ import annotations

import re
from typing import Any

import dns.asyncresolver
import dns.exception
import dns.resolver

from app.modules.base import BaseModule, ScanContext

DKIM_SELECTORS = ["default", "google", "selector1", "selector2", "k1", "s1", "mail"]


class DnsScanner(BaseModule):
    id = "dns"
    name = "DNS Security"
    category = "dns"
    description = "Mail authentication (SPF, DMARC, DKIM), DNSSEC and core DNS records."

    async def run(self, context: ScanContext) -> list:
        hostname = context.hostname
        records = await self.collect(hostname)
        findings = self.evaluate(records, hostname)
        findings.append(
            self.finding(
                title="DNS records overview",
                severity="info",
                confidence=1.0,
                description="Public DNS records collected during the assessment.",
                evidence={
                    "a": records["a"][:10],
                    "aaaa": records["aaaa"][:10],
                    "mx": records["mx"][:10],
                    "ns": records["ns"][:10],
                    "txt": records["txt"][:20],
                    "dmarc": records["dmarc"][:5],
                    "dkim_selectors_found": records["dkim"],
                    "dnssec_ds": records["ds"][:5],
                },
                affected_url=f"https://{hostname}/",
            )
        )
        return findings

    async def collect(self, hostname: str) -> dict[str, Any]:
        resolver = dns.asyncresolver.Resolver()
        resolver.timeout = 4.0
        resolver.lifetime = 6.0

        async def query(name: str, record_type: str) -> list[str]:
            try:
                answer = await resolver.resolve(name, record_type)
                return [str(record).strip().strip('"') for record in answer]
            except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN, dns.resolver.NoNameservers, dns.exception.Timeout):
                return []
            except dns.exception.DNSException:
                return []

        a_records = await query(hostname, "A")
        aaaa_records = await query(hostname, "AAAA")
        mx_records = await query(hostname, "MX")
        ns_records = await query(hostname, "NS")
        txt_records = await query(hostname, "TXT")
        dmarc_records = await query(f"_dmarc.{hostname}", "TXT")
        ds_records = await query(hostname, "DS")

        dkim_found: dict[str, str] = {}
        for selector in DKIM_SELECTORS:
            txt = await query(f"{selector}._domainkey.{hostname}", "TXT")
            dkim_value = next((value for value in txt if "v=dkim1" in value.lower()), None)
            if dkim_value:
                dkim_found[selector] = dkim_value

        return {
            "a": a_records,
            "aaaa": aaaa_records,
            "mx": mx_records,
            "ns": ns_records,
            "txt": txt_records,
            "dmarc": dmarc_records,
            "dkim": dkim_found,
            "ds": ds_records,
        }

    def evaluate(self, records: dict[str, Any], hostname: str) -> list:
        findings = []
        has_mail = bool(records.get("mx"))
        txt_records = records.get("txt", []) or []
        spf_records = [value for value in txt_records if value.lower().startswith("v=spf1")]
        dmarc_records = records.get("dmarc", []) or []
        dmarc = next((value for value in dmarc_records if value.lower().startswith("v=dmarc1")), None)
        target = f"https://{hostname}/"

        if len(spf_records) > 1:
            findings.append(
                self.finding(
                    title="Multiple SPF records published",
                    severity="medium",
                    confidence=1.0,
                    description="More than one SPF record exists. Receivers treat multiple SPF records as a permanent error.",
                    impact="Email authentication fails, increasing spoofing and deliverability problems.",
                    evidence={"spf_records": spf_records[:5]},
                    affected_url=target,
                    remediation="Merge all mechanisms into a single v=spf1 record.",
                )
            )
        elif not spf_records:
            if has_mail:
                findings.append(
                    self.finding(
                        title="SPF record is missing",
                        severity="medium",
                        confidence=0.9,
                        description="The domain publishes MX records but no SPF policy.",
                        impact="Attackers can send email that appears to originate from this domain without an explicit authorization policy.",
                        evidence={"mx": records.get("mx", [])[:5]},
                        affected_url=target,
                        remediation="Publish a single v=spf1 record that authorizes only the sending services in use and ends with -all.",
                        references=["https://www.rfc-editor.org/rfc/rfc7208"],
                    )
                )
            else:
                findings.append(
                    self.finding(
                        title="No SPF record published",
                        severity="info",
                        confidence=0.7,
                        description="No SPF policy was found. The domain does not appear to publish MX records.",
                        impact="If the domain later sends email, spoofing protections will be absent.",
                        evidence={"txt": txt_records[:10]},
                        affected_url=target,
                        remediation="If the domain sends email, publish a strict SPF record.",
                    )
                )
        else:
            spf = spf_records[0]
            lowered = spf.lower()
            if re.search(r"(^|\s)\+all(\s|$)", lowered):
                findings.append(
                    self.finding(
                        title="SPF policy allows all senders",
                        severity="high",
                        confidence=1.0,
                        description="The SPF record ends with '+all', authorizing every server to send mail for the domain.",
                        impact="SPF provides no protection against email spoofing.",
                        evidence={"spf": spf[:500]},
                        affected_url=target,
                        remediation="Replace +all with -all after confirming all legitimate senders are listed.",
                        references=["https://www.rfc-editor.org/rfc/rfc7208"],
                    )
                )
            elif re.search(r"(^|\s)\?all(\s|$)", lowered):
                findings.append(
                    self.finding(
                        title="SPF policy uses a neutral qualifier",
                        severity="low",
                        confidence=0.9,
                        description="The SPF record ends with '?all', which explicitly takes no position on unauthorized senders.",
                        impact="Receivers cannot rely on SPF to reject spoofed messages.",
                        evidence={"spf": spf[:500]},
                        affected_url=target,
                        remediation="Use '-all' (hard fail) for domains that do not send email or have a complete sender list.",
                    )
                )

        if not dmarc:
            findings.append(
                self.finding(
                    title="DMARC record is missing",
                    severity="medium" if has_mail else "low",
                    confidence=0.9,
                    description="No DMARC policy was found at _dmarc.{hostname}.".replace("{hostname}", hostname),
                    impact="Domain owners receive no reporting and receivers have no policy for handling failed authentication.",
                    evidence={"queried": f"_dmarc.{hostname}"},
                    affected_url=target,
                    remediation="Publish a DMARC record such as 'v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com; pct=100'.",
                    references=["https://www.rfc-editor.org/rfc/rfc7489"],
                )
            )
        else:
            lowered = dmarc.lower()
            if "p=none" in lowered:
                findings.append(
                    self.finding(
                        title="DMARC policy is set to none",
                        severity="low",
                        confidence=0.9,
                        description="DMARC is in monitoring-only mode (p=none), so failing messages are still delivered.",
                        impact="Spoofed email is not blocked while the policy remains in p=none.",
                        evidence={"dmarc": dmarc[:500]},
                        affected_url=target,
                        remediation="Move to p=quarantine and then p=reject after reviewing DMARC aggregate reports.",
                    )
                )
            if "rua=" not in lowered and "ruf=" not in lowered:
                findings.append(
                    self.finding(
                        title="DMARC reporting is not configured",
                        severity="info",
                        confidence=0.9,
                        description="The DMARC record does not include aggregate (rua) or forensic (ruf) reporting addresses.",
                        impact="The organization cannot monitor authentication failures or spoofing attempts.",
                        evidence={"dmarc": dmarc[:500]},
                        affected_url=target,
                        remediation="Add a rua=mailto: address to receive aggregate reports.",
                    )
                )

        dkim = records.get("dkim", {}) or {}
        if not dkim and has_mail:
            findings.append(
                self.finding(
                    title="DKIM signing was not detected",
                    severity="low",
                    confidence=0.5,
                    description=(
                        "No DKIM key was found using common selectors. DKIM may use a custom selector, so this is not conclusive."
                    ),
                    impact="Without DKIM, message integrity depends only on SPF, which breaks on forwarding.",
                    evidence={"selectors_tried": DKIM_SELECTORS},
                    affected_url=target,
                    remediation="Enable DKIM signing and publish the public key at a documented selector.",
                )
            )

        if not records.get("ds"):
            findings.append(
                self.finding(
                    title="DNSSEC is not enabled",
                    severity="info",
                    confidence=0.8,
                    description="No DS record was found, so the domain does not appear to be DNSSEC-signed.",
                    impact="DNS answers can be spoofed or manipulated by attackers who can intercept DNS traffic.",
                    evidence={"ds": []},
                    affected_url=target,
                    remediation="Enable DNSSEC at the domain registrar and DNS provider.",
                    references=["https://www.icann.org/resources/pages/dnssec-what-is-it-why-important-2019-03-05-en"],
                )
            )

        if not records.get("ns"):
            findings.append(
                self.finding(
                    title="No NS records were returned",
                    severity="low",
                    confidence=0.6,
                    description="The authoritative nameserver records could not be retrieved.",
                    impact="DNS configuration could not be fully assessed.",
                    evidence={"ns": []},
                    affected_url=target,
                    remediation="Verify that the domain has authoritative nameservers configured.",
                )
            )

        return findings
