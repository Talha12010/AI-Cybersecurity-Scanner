import { Check, CreditCard, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/Dialog'
import { Input, Textarea } from '../../components/ui/Input'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { Switch } from '../../components/ui/Switch'
import { moduleLabels, titleCase } from '../../lib/utils'
import type { AdminPlan } from '../../types'

const limitKeys = [
  'max_websites',
  'max_scans_per_month',
  'max_scheduled_scans',
  'max_team_members',
  'max_concurrent_scans',
]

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

interface PlanForm {
  name: string
  description: string
  price_monthly: string
  price_yearly: string
  is_active: boolean
  is_public: boolean
  sort_order: string
  limits: Record<string, string>
  modules: string[]
  features: Record<string, boolean>
}

function toForm(plan: AdminPlan): PlanForm {
  const limits: Record<string, string> = {}
  for (const key of limitKeys) {
    limits[key] = String(plan.limits?.[key] ?? 0)
  }

  const features: Record<string, boolean> = {}
  for (const key of Object.keys(featureLabels)) {
    features[key] = Boolean(plan.features?.[key])
  }

  return {
    name: plan.name,
    description: plan.description ?? '',
    price_monthly: String(plan.price_monthly),
    price_yearly: plan.price_yearly === null || plan.price_yearly === undefined ? '' : String(plan.price_yearly),
    is_active: plan.is_active,
    is_public: plan.is_public,
    sort_order: String(plan.sort_order),
    limits,
    modules: Array.isArray(plan.limits?.modules) ? (plan.limits.modules as unknown as string[]) : [],
    features,
  }
}

export function AdminPlansPage() {
  const [plans, setPlans] = useState<AdminPlan[] | null>(null)
  const [editing, setEditing] = useState<AdminPlan | null>(null)
  const [form, setForm] = useState<PlanForm | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    adminApi
      .plans()
      .then(setPlans)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load subscription plans.')))
  }, [])

  function openEditor(plan: AdminPlan) {
    setEditing(plan)
    setForm(toForm(plan))
  }

  function closeEditor() {
    setEditing(null)
    setForm(null)
  }

  async function save() {
    if (!editing || !form) return
    setSaving(true)
    try {
      const updated = await adminApi.updatePlan(editing.id, {
        name: form.name,
        description: form.description || null,
        price_monthly: Number(form.price_monthly) || 0,
        price_yearly: form.price_yearly === '' ? null : Number(form.price_yearly) || 0,
        is_active: form.is_active,
        is_public: form.is_public,
        sort_order: Number(form.sort_order) || 0,
        limits: {
          ...Object.fromEntries(limitKeys.map((key) => [key, Number(form.limits[key]) || 0])),
          modules: form.modules,
        },
        features: form.features,
      })
      setPlans((current) => (current ?? []).map((plan) => (plan.id === updated.id ? updated : plan)))
      toast.success(`${updated.name} plan updated.`)
      closeEditor()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update the plan.'))
    } finally {
      setSaving(false)
    }
  }

  if (!plans) {
    return <FullPageSpinner label="Loading plans" />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription plans"
        description="Manage pricing, quotas, module coverage and features. Limits are enforced by the backend."
      />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => (
          <Card key={plan.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">{plan.name}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  ${Number(plan.price_monthly).toLocaleString()}
                  <span className="text-xs font-normal text-slate-500">/mo</span>
                </p>
              </div>
              <span className="rounded-full bg-brand-50 p-2 text-brand-600">
                <CreditCard className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 min-h-10 text-xs leading-relaxed text-slate-500">{plan.description}</p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${plan.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                {plan.is_active ? 'Active' : 'Inactive'}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${plan.is_public ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>
                {plan.is_public ? 'Public' : 'Hidden'}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {plan.subscribers_count ?? 0} subscribers
              </span>
            </div>

            <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
              {limitKeys.map((key) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">{limitLabels[key]}</dt>
                  <dd className="font-semibold text-slate-800">
                    {Number(plan.limits?.[key]) === -1 ? 'Unlimited' : plan.limits?.[key] ?? 0}
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Modules</dt>
                <dd className="font-semibold text-slate-800">
                  {Array.isArray(plan.limits?.modules) ? (plan.limits.modules as unknown as string[]).length : 0} / 6
                </dd>
              </div>
            </dl>

            <Button variant="outline" className="mt-4 w-full" onClick={() => openEditor(plan)}>
              <Pencil className="h-4 w-4" /> Edit plan
            </Button>
          </Card>
        ))}
      </div>

      <Dialog open={editing !== null && form !== null} onOpenChange={(open) => { if (!open) closeEditor() }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit {editing?.name} plan</DialogTitle>
            <DialogDescription>
              Changes apply to new subscriptions and are enforced server-side. Use -1 for unlimited quotas.
            </DialogDescription>
          </DialogHeader>

          {form ? (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Plan name</label>
                  <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </div>
                <div>
                  <label className="label">Sort order</label>
                  <Input
                    type="number"
                    min={0}
                    value={form.sort_order}
                    onChange={(event) => setForm({ ...form, sort_order: event.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Description</label>
                  <Textarea
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Monthly price (USD)</label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.price_monthly}
                    onChange={(event) => setForm({ ...form, price_monthly: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Yearly price (USD)</label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.price_yearly}
                    onChange={(event) => setForm({ ...form, price_yearly: event.target.value })}
                  />
                </div>
              </div>

              <div>
                <p className="label">Quotas</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {limitKeys.map((key) => (
                    <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
                      <span className="text-xs text-slate-600">{limitLabels[key]}</span>
                      <Input
                        type="number"
                        min={-1}
                        value={form.limits[key]}
                        onChange={(event) =>
                          setForm({ ...form, limits: { ...form.limits, [key]: event.target.value } })
                        }
                        className="w-24"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="label">Included scanning modules</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {moduleKeys.map((key) => {
                    const checked = form.modules.includes(key)
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            modules: checked ? form.modules.filter((item) => item !== key) : [...form.modules, key],
                          })
                        }
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition ${
                          checked ? 'border-brand-400 bg-brand-50 text-brand-800' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {moduleLabels[key] ?? titleCase(key)}
                        {checked ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="label">Features</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(featureLabels).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">
                      {label}
                      <Switch
                        checked={form.features[key] ?? false}
                        onCheckedChange={(checked) =>
                          setForm({ ...form, features: { ...form.features, [key]: checked } })
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
                  Active plan
                  <Switch checked={form.is_active} onCheckedChange={(checked) => setForm({ ...form, is_active: checked })} />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
                  Publicly listed
                  <Switch checked={form.is_public} onCheckedChange={(checked) => setForm({ ...form, is_public: checked })} />
                </label>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={closeEditor} disabled={saving}>Cancel</Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : 'Save plan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
