import { Check, CreditCard, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { subscriptionApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Progress } from '../components/ui/Progress'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDate } from '../lib/utils'
import type { SubscriptionPlan, SubscriptionSummary } from '../types'

const featureLabels: Record<string, string> = {
  ai_remediation: 'AI remediation guidance',
  pdf_reports: 'PDF reports',
  scheduled_scans: 'Scheduled scans',
  advanced_analytics: 'Advanced analytics',
  client_reports: 'Client-ready reports',
  priority_support: 'Priority support',
  api_access: 'API access',
  custom_integrations: 'Custom integrations',
}

const limitLabels: Record<string, string> = {
  max_websites: 'Websites',
  max_scans_per_month: 'Scans / month',
  max_scheduled_scans: 'Scheduled scans',
  max_team_members: 'Team members',
  max_concurrent_scans: 'Concurrent scans',
}

export function SubscriptionPage() {
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null)
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [changing, setChanging] = useState(false)
  const [pendingPlan, setPendingPlan] = useState<SubscriptionPlan | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [canceling, setCanceling] = useState(false)

  useEffect(() => {
    Promise.all([subscriptionApi.summary(), subscriptionApi.plans()])
      .then(([current, available]) => {
        setSummary(current)
        setPlans(available)
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load subscription details.')))
      .finally(() => setLoading(false))
  }, [])

  async function changePlan() {
    if (!pendingPlan) return
    setChanging(true)
    try {
      const updated = await subscriptionApi.change(pendingPlan.slug)
      setSummary(updated)
      setPendingPlan(null)
      toast.success(`You are now on the ${pendingPlan.name} plan.`)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to change your plan.'))
    } finally {
      setChanging(false)
    }
  }

  async function cancelSubscription() {
    setCanceling(true)
    try {
      const updated = await subscriptionApi.cancel()
      setSummary(updated)
      setCancelOpen(false)
      toast.success('Subscription canceled.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to cancel your subscription.'))
    } finally {
      setCanceling(false)
    }
  }

  if (loading || !summary) {
    return <FullPageSpinner label="Loading subscription" />
  }

  const currentPlan = summary.plan
  const usageItems = [
    { key: 'websites', label: 'Websites', ...summary.usage.websites },
    { key: 'scans', label: 'Scans this month', ...summary.usage.scans_this_month },
    { key: 'scheduled', label: 'Scheduled scans', ...summary.usage.scheduled_scans },
    { key: 'team', label: 'Team members', ...summary.usage.team_members },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription"
        description="Manage your plan, monitor usage and unlock additional scanning capacity."
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardDescription>Current plan</CardDescription>
                <CardTitle className="mt-1 flex items-center gap-2 text-2xl">
                  {currentPlan.name}
                  <Sparkles className="h-5 w-5 text-brand-500" />
                </CardTitle>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-slate-900">
                  {formatPrice(currentPlan.price_monthly, currentPlan.currency)}
                </p>
                <p className="text-xs text-slate-500">per month</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600">{currentPlan.description}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {usageItems.map((item) => {
                const unlimited = item.limit < 0
                const percent = unlimited || item.limit === 0 ? (unlimited ? 100 : 0) : Math.round((item.used / item.limit) * 100)
                return (
                  <div key={item.key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{item.label}</span>
                      <span className="text-slate-500">
                        {item.used} / {unlimited ? '∞' : item.limit}
                      </span>
                    </div>
                    <Progress
                      className="mt-1.5"
                      value={percent}
                      tone={percent >= 90 ? 'red' : percent >= 70 ? 'amber' : 'brand'}
                    />
                  </div>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <div className="text-xs text-slate-500">
                {summary.subscription
                  ? `${summary.subscription.status === 'canceled' ? 'Canceled' : 'Renews'} ${formatDate(summary.subscription.ends_at)}`
                  : 'Free plan — no renewal date'}
              </div>
              {summary.subscription && summary.subscription.status === 'active' && Number(currentPlan.price_monthly) > 0 ? (
                <Button variant="outline" size="sm" onClick={() => setCancelOpen(true)}>
                  Cancel subscription
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Plan features</CardTitle>
            <CardDescription>Everything included with {currentPlan.name}.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2">
              {Object.entries(currentPlan.features).map(([key, enabled]) => (
                <li key={key} className={`flex items-center gap-2 text-sm ${enabled ? 'text-slate-700' : 'text-slate-400'}`}>
                  {enabled ? <Check className="h-4 w-4 text-emerald-500" /> : <X className="h-4 w-4 text-slate-300" />}
                  {featureLabels[key] ?? key}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div>
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
          <CreditCard className="h-4 w-4" /> Available plans
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = plan.slug === currentPlan.slug
            return (
              <Card
                key={plan.id}
                className={`relative flex flex-col ${isCurrent ? 'border-brand-300 ring-2 ring-brand-100' : ''}`}
              >
                {isCurrent ? (
                  <span className="absolute right-4 top-4 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                    Current
                  </span>
                ) : null}
                <CardHeader>
                  <CardTitle>{plan.name}</CardTitle>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {formatPrice(plan.price_monthly, plan.currency)}
                    <span className="text-sm font-normal text-slate-500">/mo</span>
                  </p>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  <ul className="space-y-2 text-sm">
                    {Object.entries(plan.limits)
                      .filter(([key]) => limitLabels[key])
                      .map(([key, value]) => (
                        <li key={key} className="flex items-center justify-between text-slate-600">
                          <span>{limitLabels[key]}</span>
                          <span className="font-semibold text-slate-900">{value < 0 ? 'Unlimited' : value}</span>
                        </li>
                      ))}
                    {plan.limits.modules ? (
                      <li className="flex items-center justify-between text-slate-600">
                        <span>Modules</span>
                        <span className="font-semibold text-slate-900">
                          {Array.isArray(plan.limits.modules) ? (plan.limits.modules as unknown[]).length : plan.limits.modules}
                        </span>
                      </li>
                    ) : null}
                  </ul>
                  <Button
                    variant={isCurrent ? 'outline' : 'primary'}
                    disabled={isCurrent}
                    onClick={() => setPendingPlan(plan)}
                  >
                    {isCurrent ? 'Current plan' : `Switch to ${plan.name}`}
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      <ConfirmDialog
        open={pendingPlan !== null}
        onOpenChange={(open) => !open && setPendingPlan(null)}
        title={`Switch to ${pendingPlan?.name ?? 'this plan'}?`}
        description="Your plan changes immediately. Limits are applied right away."
        confirmLabel="Switch plan"
        tone="primary"
        onConfirm={() => void changePlan()}
        loading={changing}
      />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel your subscription?"
        description="You will be moved to the Free plan immediately and lose access to paid features."
        confirmLabel="Cancel subscription"
        onConfirm={() => void cancelSubscription()}
        loading={canceling}
      />
    </div>
  )
}

function formatPrice(price: number | string, currency: string) {
  const amount = Number(price)
  if (amount === 0) return 'Free'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  }).format(amount)
}
