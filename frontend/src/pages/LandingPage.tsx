import {
  ArrowRight,
  BadgeCheck,
  Bug,
  CalendarClock,
  FileText,
  Fingerprint,
  Globe,
  Lock,
  Network,
  Radar,
  ScanSearch,
  ServerCog,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PublicFooter, PublicHeader } from '../components/PublicLayout'
import { useAuth } from '../contexts/AuthContext'
import { moduleLabels } from '../lib/utils'

const modules = [
  {
    key: 'ssl',
    icon: Lock,
    title: moduleLabels.ssl,
    description: 'Certificate validity, chain, hostname matching, expiry warnings, HTTPS redirection and protocol versions.',
  },
  {
    key: 'headers',
    icon: ShieldCheck,
    title: moduleLabels.headers,
    description: 'HSTS, CSP, X-Frame-Options, Referrer-Policy and cross-origin isolation reviewed with real security context.',
  },
  {
    key: 'configuration',
    icon: ServerCog,
    title: moduleLabels.configuration,
    description: 'Exposed environment files, backups, directory listing, debug mode, cookie attributes and HTTP methods.',
  },
  {
    key: 'dependencies',
    icon: Bug,
    title: moduleLabels.dependencies,
    description: 'CMS and JavaScript library versions matched against OSV, NVD and vendor advisories — never by name alone.',
  },
  {
    key: 'vulnerabilities',
    icon: ScanSearch,
    title: moduleLabels.vulnerabilities,
    description: 'Passive, non-destructive checks for CORS, mixed content, unsafe redirects and reflected input markers.',
  },
  {
    key: 'dns',
    icon: Network,
    title: moduleLabels.dns,
    description: 'SPF, DMARC, DKIM and DNSSEC posture with concrete, environment-specific remediation steps.',
  },
]

const steps = [
  {
    icon: Fingerprint,
    title: 'Verify ownership',
    description: 'Prove control of every domain through DNS TXT, an HTTP verification file or an HTML meta-tag before any scan can run.',
  },
  {
    icon: Radar,
    title: 'Run a safe scan',
    description: 'Six independent modules inspect transport, headers, configuration, dependencies, web behavior and DNS with strict request limits.',
  },
  {
    icon: Sparkles,
    title: 'Get prioritized guidance',
    description: 'Deterministic scoring and AI-generated summaries translate verified evidence into a clear remediation plan.',
  },
  {
    icon: FileText,
    title: 'Track and report',
    description: 'Monitor score history, manage the vulnerability lifecycle and export client-ready PDF or CSV reports.',
  },
]

const assurances = [
  ['Authorization first', 'Scans are blocked until ownership is verified or an explicit authorization workflow is approved.'],
  ['SSRF hardened', 'Private ranges, link-local addresses and cloud metadata endpoints are resolved and rejected before every request.'],
  ['Non-destructive', 'No exploitation, brute force, denial-of-service or credential attacks. Evidence is minimized by design.'],
  ['Evidence-based scoring', 'A transparent 0–100 score with weighted categories. AI never invents findings or CVE identifiers.'],
]

export function LandingPage() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  useEffect(() => {
    if (!location.hash) return
    const target = document.getElementById(location.hash.slice(1))
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash])

  return (
    <div className="bg-ink-950 text-white">
      <PublicHeader />

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-brand-600/25 blur-3xl" />
          <div className="pointer-events-none absolute -right-32 top-32 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />

          <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-28">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-brand-300">
                <ShieldCheck className="h-3.5 w-3.5" /> AI-powered cybersecurity assessment
              </span>
              <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Find weaknesses before attackers do.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
                Sentinel AI continuously assesses the websites you are authorized to test — TLS, security
                headers, DNS, exposed configuration and outdated dependencies — then turns verified evidence
                into a prioritized, plain-language remediation plan.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-500"
                >
                  {isAuthenticated ? 'Open your dashboard' : 'Start scanning free'} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/5"
                >
                  View pricing
                </Link>
              </div>
              <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                <BadgeCheck className="h-4 w-4 text-emerald-400" />
                Only scan systems you own or are explicitly authorized to test.
              </p>
            </div>

            <div className="relative rounded-2xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs uppercase tracking-widest text-slate-400">Security posture</p>
                  <p className="mt-1 text-sm font-semibold">Example assessment summary</p>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">Verified</span>
              </div>
              <div className="mt-5 flex items-center gap-5">
                <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-brand-500/30">
                  <div className="absolute inset-1 rounded-full border-4 border-brand-500 border-r-transparent border-b-transparent" />
                  <span className="text-2xl font-bold">A-</span>
                </div>
                <div className="text-sm text-slate-300">
                  <p className="font-semibold text-white">Category scoring</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    TLS 96 · Headers 82 · Configuration 90 · Dependencies 74 · DNS 88
                  </p>
                </div>
              </div>
              <div className="mt-6 space-y-3">
                {[
                  ['Content-Security-Policy missing', 'High', 'Add a report-only policy, then enforce it.'],
                  ['jQuery 1.12.4 detected', 'Medium', 'Upgrade to a supported release with advisory mapping.'],
                  ['DMARC policy set to none', 'Low', 'Move to quarantine after monitoring.'],
                ].map(([title, severity, detail]) => (
                  <div key={title} className="rounded-lg border border-white/10 bg-ink-900/60 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-semibold">{title}</p>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">{severity}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{detail}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[10px] uppercase tracking-widest text-slate-500">Illustrative output — findings are generated from live scans</p>
            </div>
          </div>
        </section>

        <section id="features" className="border-t border-white/10 bg-ink-950 pb-20 pt-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">Six independent modules</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight">Complete coverage of your public attack surface.</h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Every module runs independently, reports its own score and can be scheduled or re-run on its
                own. Findings always include evidence, confidence, severity and remediation.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map(({ key, icon: Icon, title, description }) => (
                <div key={key} className="rounded-xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-brand-500/40 hover:bg-white/[0.05]">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600/15 text-brand-300">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-t border-white/10 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">How it works</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight">From authorization to remediation in four steps.</h2>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map(({ icon: Icon, title, description }, index) => (
                <div key={title} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600/15 text-brand-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-semibold text-slate-600">0{index + 1}</span>
                  </div>
                  <h3 className="mt-4 text-sm font-semibold">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-white/10 py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">Built responsibly</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight">Safe by design, accountable by default.</h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">
                Sentinel AI is an assessment platform, not an exploitation tool. Every scan is authenticated,
                rate-limited and logged, and every finding is traceable to real evidence.
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {assurances.map(([title, copy]) => (
                  <div key={title} className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" /> {title}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{copy}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-brand-600/20 via-ink-900 to-ink-950 p-8">
              <Globe className="h-8 w-8 text-brand-300" />
              <h3 className="mt-4 text-xl font-bold">Continuous monitoring that fits your workflow</h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-300">
                {[
                  'Daily, weekly or monthly scheduled scans per website',
                  'Critical-finding and SSL-expiry notifications in-app and by email',
                  'Full vulnerability lifecycle: open, review, progress, fixed, accepted risk or false positive',
                  'Team access with analyst roles for manual findings and remediation notes',
                  'PDF reports for management and CSV exports for engineering',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> {item}
                  </li>
                ))}
              </ul>
              <Link to="/register" className="mt-7 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-500">
                Create your workspace <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section className="border-t border-white/10 py-16">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 text-center sm:px-6">
            <CalendarClock className="h-8 w-8 text-brand-300" />
            <h2 className="max-w-2xl text-3xl font-bold tracking-tight">Keep your security score moving in the right direction.</h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-400">
              Start with a verified website and a single scan. Upgrade when you need AI remediation,
              scheduled monitoring or client-ready reporting.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to={isAuthenticated ? '/dashboard' : '/register'} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-500">
                {isAuthenticated ? 'Go to dashboard' : 'Start free'} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/pricing" className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/5">
                Compare plans
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
