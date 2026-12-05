import { ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink-950 px-12 py-10 text-white lg:flex lg:flex-col">
        <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />
        <Link to="/" className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <span>
            <span className="block text-lg font-bold leading-tight">Sentinel AI</span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-slate-400">Security platform</span>
          </span>
        </Link>

        <div className="relative my-auto max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">AI-powered attack surface visibility</p>
          <h1 className="mt-4 text-4xl font-bold leading-tight">
            Find weaknesses before attackers do.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Sentinel AI continuously inspects TLS, security headers, DNS, dependencies and web
            configuration, then turns the results into a prioritized remediation plan.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {[
              ['6 scanning modules', 'TLS, headers, DNS, config, dependencies, web vulnerabilities'],
              ['Actionable scoring', 'Transparent A–F grades with category-level insight'],
              ['AI remediation', 'Clear fixes and verification steps for every finding'],
              ['Continuous monitoring', 'Scheduled scans and change detection'],
            ].map(([title, copy]) => (
              <div key={title} className="rounded-lg border border-white/10 bg-white/5 p-4">
                <p className="text-sm font-semibold">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{copy}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-slate-500">
          Only scan systems you own or are authorized to test.
        </p>
      </div>

      <div className="flex items-center justify-center bg-slate-50 px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <span className="text-lg font-bold text-slate-900">Sentinel AI</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h2>
          {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          <div className="mt-6">{children}</div>
          {footer ? <div className="mt-6 text-center text-sm text-slate-500">{footer}</div> : null}
        </div>
      </div>
    </div>
  )
}
