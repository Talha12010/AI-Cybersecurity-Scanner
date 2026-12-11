import { ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const currentYear = new Date().getFullYear()

export function PublicHeader() {
  const { isAuthenticated } = useAuth()

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink-950/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-bold leading-tight">Sentinel AI</span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-slate-400">Security platform</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-300 md:flex">
          <a href="/#features" className="transition hover:text-white">Features</a>
          <a href="/#how-it-works" className="transition hover:text-white">How it works</a>
          <Link to="/pricing" className="transition hover:text-white">Pricing</Link>
        </nav>

        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <Link
              to="/dashboard"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-500"
            >
              Go to dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:text-white">
                Sign in
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-500"
              >
                Start free
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="border-t border-white/10 bg-ink-950 py-10 text-slate-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <div className="flex items-center gap-2.5 text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold">Sentinel AI</span>
          </div>
          <p className="mt-3 text-xs leading-relaxed">
            AI-powered vulnerability assessment for systems you own or are explicitly authorized to test.
            Findings are evidence-based, non-destructive and mapped to transparent remediation guidance.
          </p>
        </div>
        <div className="flex gap-12 text-xs">
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Platform</p>
            <a href="/#features" className="block transition hover:text-white">Features</a>
            <a href="/#how-it-works" className="block transition hover:text-white">How it works</a>
            <Link to="/pricing" className="block transition hover:text-white">Pricing</Link>
          </div>
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Account</p>
            <Link to="/login" className="block transition hover:text-white">Sign in</Link>
            <Link to="/register" className="block transition hover:text-white">Create account</Link>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-8 max-w-6xl border-t border-white/5 px-4 pt-6 text-[11px] text-slate-600 sm:px-6">
        © {currentYear} Sentinel AI. Only scan assets you own or have written authorization to assess.
      </div>
    </footer>
  )
}
