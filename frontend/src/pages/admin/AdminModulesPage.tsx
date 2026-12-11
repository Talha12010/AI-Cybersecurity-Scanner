import { Blocks, ScanLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { PageHeader } from '../../components/PageHeader'
import { Card } from '../../components/ui/Card'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { Switch } from '../../components/ui/Switch'
import { titleCase } from '../../lib/utils'
import type { ScannerModule } from '../../types'

const categoryDescriptions: Record<string, string> = {
  transport: 'Encryption in transit and certificate trust.',
  browser: 'Headers that constrain how browsers render and load content.',
  exposure: 'Files, endpoints and settings that leak information.',
  'supply-chain': 'Third-party software versions with known advisories.',
  application: 'Application behavior observed through safe, passive requests.',
  infrastructure: 'Domain and email authentication posture.',
}

export function AdminModulesPage() {
  const [modules, setModules] = useState<ScannerModule[] | null>(null)
  const [updating, setUpdating] = useState<string | null>(null)

  useEffect(() => {
    adminApi
      .modules()
      .then(setModules)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load scanning modules.')))
  }, [])

  async function toggle(module: ScannerModule, enabled: boolean) {
    if (!modules) return
    setUpdating(module.key)
    const previous = modules
    setModules(modules.map((item) => (item.key === module.key ? { ...item, enabled } : item)))
    try {
      const updated = await adminApi.updateModules({ [module.key]: enabled })
      setModules(updated)
      toast.success(`${module.name} module ${enabled ? 'enabled' : 'disabled'}.`)
    } catch (error) {
      setModules(previous)
      toast.error(apiErrorMessage(error, 'Unable to update the module.'))
    } finally {
      setUpdating(null)
    }
  }

  if (!modules) {
    return <FullPageSpinner label="Loading scanning modules" />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security modules"
        description="Globally enable or disable scanning modules. Disabled modules are skipped for every plan."
      />

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs leading-relaxed text-blue-900">
        <p className="font-semibold">Module availability is enforced server-side.</p>
        <p className="mt-1">
          A website is scanned only with modules that are both globally enabled here and included in the
          customer&apos;s subscription plan. Disabling a module also prevents retries of scans that requested it.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((module) => (
          <Card key={module.key} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <ScanLine className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{module.name}</p>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">{titleCase(module.category)}</p>
                </div>
              </div>
              <Switch
                checked={module.enabled}
                disabled={updating === module.key}
                onCheckedChange={(checked) => void toggle(module, checked)}
                aria-label={`Toggle ${module.name} module`}
              />
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500">{module.description}</p>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Blocks className="h-3.5 w-3.5" />
              {categoryDescriptions[module.category] ?? 'Security analysis module.'}
            </p>
            <p className="mt-4">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${module.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                {module.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </p>
          </Card>
        ))}
      </div>
    </div>
  )
}
