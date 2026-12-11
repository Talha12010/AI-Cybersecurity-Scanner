import { BadgeCheck, Check, Loader2, Minus, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { subscriptionApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { PublicFooter, PublicHeader } from '../components/PublicLayout'
import { useAuth } from '../contexts/AuthContext'
import { moduleLabels, titleCase } from '../lib/utils'
import type { SubscriptionPlan } from '../types'

const limitLabels: Record<string, string> = {
  max_websites: 'Verified websites',
  max_scans_per_month: 'Scans per month',
  max_scheduled_scans: 'Scheduled scans',
  max_team_members: 'Team members',
  max_concurrent_scans: 'Concurrent scans',
}

const featureLabels: Record<string, string> = {
  ai_remediation: 'AI remediation guidance',
  pdf_reports: 'PDF reports',
  scheduled_scans: 'Scheduled scanning',
  advanced_analytics: 'Advanced analytics',
  client_reports: 'Client-ready reports',
  priority_support: 'Priority support',
  api_access: 'API access',
  custom_integrations: 'Custom integrations',
}

const moduleKeys = ['ssl', 'headers', 'configuration', 'dependencies', 'vulnerabilities', 'dns']

function formatLimit(value: number | string | undefined): string {
  if (value === undefined) return '—'
  const numeric = Number(value)
  if (numeric === -1) return 'Unlimited'
  return String(numeric)
}

function formatPrice(plan: SubscriptionPlan): string {
  const price = Number(plan.price_monthly)
  return price === 0 ? '$0' : `$${price.toLocaleString()}`
}

export function PricingPage() {
  const { isAuthenticated } = useAuth()
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    subscriptionApi
      .plans()
      .then(setPlans)
      .catch((cause) => {
        const message = apiErrorMessage(cause, 'Unable to load plans right now.')
        setError(message)
        toast.error(message)
      })
  }, [])

  return (
    <div className="min-h-screen bg-ink-950 text-white">
      <PublicHeader />

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-brand-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Transparent SaaS pricing
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight">Plans that scale with your attack surface.</h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Start free with essential checks, then unlock every scanning module, AI remediation,
            scheduled monitoring and client-ready reports as you grow.
          </p>
        </div>

        {error ? (
          <div className="mx-auto mt-12 max-w-md rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center text-sm text-red-200">
            {error}
          </div>
        ) : !plans ? (
          <div className="flex justify-center py-24 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <>
            <div className="mt-12 grid gap-5 lg:grid-cols-4">
              {plans.map((plan) => {
                const highlighted = plan.slug === 'professional'
                return (
                  <div
                    key={plan.id}
                    className={`relative flex flex-col rounded-2xl border p-6 ${
                      highlighted
                        ? 'border-brand-500 bg-brand-600/10 shadow-2xl shadow-brand-900/40'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    {highlighted ? (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-1 text-[10px] font-bold uppercase tracking-widest">
                        Most popular
                      </span>
                    ) : null}
                    <h2 className="text-lg font-bold">{plan.name}</h2>
                    <p className="mt-1 min-h-10 text-xs leading-relaxed text-slate-400">{plan.description}</p>
                    <div className="mt-4 flex items-end gap-1">
                      <span className="text-3xl font-bold">{formatPrice(plan)}</span>
                      <span className="pb-1 text-xs text-slate-500">/ month</span>
                    </div>
                    {Number(plan.price_yearly) > 0 ? (
                      <p className="mt-1 text-[11px] text-slate-500">
                        or ${Number(plan.price_yearly).toLocaleString()} / year
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-500">No credit card required</p>
                    )}

                    <ul className="mt-6 space-y-2.5 text-xs text-slate-300">
                      {Object.entries(limitLabels).map(([key, label]) => (
                        <li key={key} className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">{label}</span>
                          <span className="font-semibold text-white">{formatLimit(plan.limits?.[key] as number | string | undefined)}</span>
                        </li>
                      ))}
                      <li className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Scanning modules</span>
                        <span className="font-semibold text-white">
                          {Array.isArray(plan.limits?.modules) ? (plan.limits.modules as string[]).length : 0} / {moduleKeys.length}
                        </span>
                      </li>
                    </ul>

                    <div className="my-5 h-px bg-white/10" />

                    <ul className="space-y-2 text-xs">
                      {Object.entries(featureLabels).map(([key, label]) => {
                        const included = Boolean(plan.features?.[key])
                        return (
                          <li key={key} className={`flex items-center gap-2 ${included ? 'text-slate-200' : 'text-slate-600'}`}>
                            {included ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Minus className="h-3.5 w-3.5" />
                            )}
                            {label}
                          </li>
                        )
                      })}
                    </ul>

                    <Link
                      to={isAuthenticated ? '/subscription' : '/register'}
                      className={`mt-6 inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                        highlighted
                          ? 'bg-brand-600 text-white hover:bg-brand-500'
                          : 'border border-white/15 text-slate-200 hover:bg-white/5'
                      }`}
                    >
                      {Number(plan.price_monthly) === 0 ? 'Start free' : 'Choose plan'}
                    </Link>
                  </div>
                )
              })}
            </div>

            <div className="mt-16 overflow-hidden rounded-2xl border border-white/10">
              <div className="border-b border-white/10 bg-white/[0.03] px-6 py-4">
                <h2 className="text-sm font-semibold">Module coverage by plan</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Module availability is enforced by the backend at scan creation time.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-widest text-slate-500">
                      <th className="px-6 py-3 font-semibold">Scanning module</th>
                      {plans.map((plan) => (
                        <th key={plan.id} className="px-4 py-3 text-center font-semibold">{plan.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {moduleKeys.map((key) => (
                      <tr key={key} className="border-b border-white/5 text-slate-300">
                        <td className="px-6 py-3">{moduleLabels[key] ?? titleCase(key)}</td>
                        {plans.map((plan) => {
                          const modules = (plan.limits?.modules as unknown as string[] | undefined) ?? []
                          return (
                            <td key={plan.id} className="px-4 py-3 text-center">
                              {modules.includes(key) ? (
                                <Check className="mx-auto h-4 w-4 text-emerald-400" />
                              ) : (
                                <Minus className="mx-auto h-4 w-4 text-slate-600" />
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-slate-500">
              <BadgeCheck className="h-4 w-4 text-emerald-400" />
              Plan limits are enforced server-side, not in the browser. Payment integration is modular and can be connected to any provider.
            </p>
          </>
        )}
      </main>

      <PublicFooter />
    </div>
  )
}
