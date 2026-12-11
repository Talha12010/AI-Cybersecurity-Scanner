import { ArrowRight, BadgeCheck, Lock, ScanLine, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { scanApi, subscriptionApi, websiteApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { FullPageSpinner } from '../components/ui/Spinner'
import { cn, moduleLabels } from '../lib/utils'
import type { ScanModuleId, SubscriptionSummary, Website } from '../types'

const moduleDescriptions: Record<ScanModuleId, string> = {
  ssl: 'Certificate chain, expiry, hostname matching and protocol versions.',
  headers: 'HSTS, CSP, frame protection, content type and cross-origin policies.',
  configuration: 'Exposed files, directory listing, debug mode, cookies and HTTP methods.',
  dependencies: 'CMS and JavaScript library versions checked against public advisories.',
  vulnerabilities: 'Passive, non-destructive checks for CORS, redirects and mixed content.',
  dns: 'SPF, DMARC, DKIM and DNSSEC configuration for the domain.',
}

const moduleKeys: ScanModuleId[] = ['ssl', 'headers', 'configuration', 'dependencies', 'vulnerabilities', 'dns']

export function NewScanPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [websites, setWebsites] = useState<Website[]>([])
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [websiteId, setWebsiteId] = useState<number | null>(null)
  const [selectedModules, setSelectedModules] = useState<ScanModuleId[]>([])
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    Promise.all([websiteApi.list({ per_page: 50 }), subscriptionApi.summary()])
      .then(([websiteResult, subscription]) => {
        const eligible = websiteResult.items
        setWebsites(eligible)
        setSummary(subscription)
        setSelectedModules(subscription.allowed_modules as ScanModuleId[])

        const requested = Number(searchParams.get('website_id'))
        const preferred =
          eligible.find((website) => website.id === requested) ??
          eligible.find((website) => website.verified || website.authorized) ??
          eligible[0]

        if (preferred) setWebsiteId(preferred.id)
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to prepare the scan form.')))
      .finally(() => setLoading(false))
  }, [searchParams])

  const selectedWebsite = useMemo(
    () => websites.find((website) => website.id === websiteId) ?? null,
    [websites, websiteId],
  )

  const allowedModules = (summary?.allowed_modules ?? []) as ScanModuleId[]
  const scansUsage = summary?.usage.scans_this_month

  function toggleModule(module: ScanModuleId) {
    if (!allowedModules.includes(module)) return
    setSelectedModules((current) =>
      current.includes(module) ? current.filter((item) => item !== module) : [...current, module],
    )
  }

  async function startScan() {
    if (!selectedWebsite) return

    if (!selectedWebsite.verified && !selectedWebsite.authorized) {
      toast.error('Verify ownership of this website before scanning it.')
      return
    }

    if (!authorized) {
      toast.error('Confirm you are authorized to test this website.')
      return
    }

    if (selectedModules.length === 0) {
      toast.error('Select at least one scanning module.')
      return
    }

    setSubmitting(true)
    try {
      const scan = await scanApi.create({ website_id: selectedWebsite.id, modules: selectedModules })
      toast.success('Scan queued. Live progress will appear below.')
      navigate(`/scans/${scan.id}`)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to start the scan.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <FullPageSpinner label="Preparing scan form" />
  }

  if (websites.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Start a new scan" description="Choose a verified website and the modules to run." />
        <Card>
          <div className="p-5">
            <EmptyState
              icon={ScanLine}
              title="No websites yet"
              description="Add and verify a website you own before running your first scan."
              action={<Link to="/websites"><Button><ShieldCheck className="h-4 w-4" /> Add a website</Button></Link>}
            />
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Start a new scan"
        description="Select an authorized website, choose the modules to run and confirm your authorization."
        actions={
          scansUsage ? (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {scansUsage.used} / {scansUsage.limit > 1_000_000 ? 'Unlimited' : scansUsage.limit} scans this month
            </span>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-6">
          <Card>
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">1. Choose a website</h2>
              <p className="mt-0.5 text-xs text-slate-500">Only websites that passed ownership verification can be scanned.</p>
            </div>
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              {websites.map((website) => {
                const eligible = website.verified || website.authorized
                return (
                  <button
                    key={website.id}
                    type="button"
                    disabled={!eligible}
                    onClick={() => setWebsiteId(website.id)}
                    className={cn(
                      'rounded-xl border p-4 text-left transition',
                      websiteId === website.id
                        ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20'
                        : 'border-slate-200 hover:border-slate-300',
                      !eligible && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{website.name}</p>
                        <p className="truncate text-xs text-slate-500">{website.domain}</p>
                      </div>
                      {eligible ? (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        {website.last_scan_at ? 'Previously scanned' : 'Never scanned'}
                      </span>
                      <span className="font-semibold text-slate-600">
                        {eligible ? (website.verified ? 'Verified' : 'Authorized') : 'Not verified'}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
            {websites.some((website) => !website.verified && !website.authorized) ? (
              <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                Some websites are locked until ownership verification completes.{' '}
                <Link to="/websites" className="font-semibold text-brand-600 hover:text-brand-700">Manage websites →</Link>
              </p>
            ) : null}
          </Card>

          <Card>
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">2. Select scanning modules</h2>
              <p className="mt-0.5 text-xs text-slate-500">Each module is independent and reports its own evidence and score.</p>
            </div>
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              {moduleKeys.map((module) => {
                const allowed = allowedModules.includes(module)
                const checked = selectedModules.includes(module)
                return (
                  <button
                    key={module}
                    type="button"
                    disabled={!allowed}
                    onClick={() => toggleModule(module)}
                    className={cn(
                      'rounded-xl border p-4 text-left transition',
                      checked ? 'border-brand-500 bg-brand-50/60' : 'border-slate-200 hover:border-slate-300',
                      !allowed && 'cursor-not-allowed bg-slate-50 opacity-70',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{moduleLabels[module]}</p>
                      <span
                        className={cn(
                          'flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold',
                          checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-transparent',
                        )}
                      >
                        ✓
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{moduleDescriptions[module]}</p>
                    {!allowed ? (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                        <Lock className="h-3 w-3" /> Upgrade to unlock
                      </p>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="lg:sticky lg:top-24">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">3. Confirm and launch</h2>
            </div>
            <div className="space-y-4 p-5">
              <div className="rounded-lg bg-slate-50 p-4 text-xs text-slate-600">
                <p className="font-semibold text-slate-900">Scan summary</p>
                <div className="mt-2 space-y-1.5">
                  <p className="flex justify-between gap-2"><span className="text-slate-500">Website</span><span className="font-medium text-slate-800">{selectedWebsite?.domain ?? '—'}</span></p>
                  <p className="flex justify-between gap-2"><span className="text-slate-500">Modules</span><span className="font-medium text-slate-800">{selectedModules.length} selected</span></p>
                  <p className="flex justify-between gap-2"><span className="text-slate-500">Mode</span><span className="font-medium text-slate-800">Non-destructive</span></p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                <input
                  type="checkbox"
                  checked={authorized}
                  onChange={(event) => setAuthorized(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                />
                <span>
                  I confirm I own <strong>{selectedWebsite?.domain ?? 'this website'}</strong> or have explicit written
                  authorization to test it. I understand scans are logged and use safe, non-destructive checks only.
                </span>
              </label>

              <Button
                className="w-full"
                onClick={() => void startScan()}
                disabled={submitting || !selectedWebsite || !authorized || selectedModules.length === 0}
              >
                {submitting ? 'Queueing scan…' : 'Start security scan'} <ArrowRight className="h-4 w-4" />
              </Button>

              <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Scanning arbitrary third-party systems without permission is prohibited. Private IPs, metadata
                endpoints and redirects to internal hosts are blocked automatically.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
