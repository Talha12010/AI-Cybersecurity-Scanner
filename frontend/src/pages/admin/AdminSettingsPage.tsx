import { Save, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { PageHeader } from '../../components/PageHeader'
import { Button } from '../../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { Input, Textarea } from '../../components/ui/Input'
import { Label } from '../../components/ui/Label'
import { Switch } from '../../components/ui/Switch'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { titleCase } from '../../lib/utils'

interface Setting {
  key: string
  value: unknown
  type: string
  group: string
  description?: string | null
  is_public: boolean
}

export function AdminSettingsPage() {
  const [settings, setSettings] = useState<Setting[]>([])
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  function applySettings(list: Setting[]) {
    setSettings(list)
    const next: Record<string, unknown> = {}
    for (const setting of list) {
      next[setting.key] = setting.type === 'json' ? JSON.stringify(setting.value, null, 2) : setting.value
    }
    setValues(next)
  }

  useEffect(() => {
    adminApi
      .settings()
      .then((list) => applySettings(list as Setting[]))
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load platform settings.')))
      .finally(() => setLoading(false))
  }, [])

  async function save() {
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {}
      for (const setting of settings) {
        const draft = values[setting.key]
        if (setting.type === 'json') {
          try {
            payload[setting.key] = JSON.parse(String(draft))
          } catch {
            toast.error(`Invalid JSON for "${setting.key}".`)
            setSaving(false)
            return
          }
        } else if (setting.type === 'integer') {
          payload[setting.key] = Number(draft)
        } else if (setting.type === 'boolean') {
          payload[setting.key] = Boolean(draft)
        } else {
          payload[setting.key] = draft
        }
      }
      await adminApi.updateSettings(payload)
      toast.success('Platform settings saved.')
      const refreshed = await adminApi.settings()
      applySettings(refreshed as Setting[])
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to save platform settings.'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <FullPageSpinner label="Loading platform settings" />
  }

  const groups = Array.from(new Set(settings.map((setting) => setting.group)))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform settings"
        description="Control registration, scanner modules, limits and AI configuration."
        actions={
          <Button onClick={() => void save()} loading={saving}>
            <Save className="h-4 w-4" /> Save settings
          </Button>
        }
      />

      {settings.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            <SlidersHorizontal className="mx-auto mb-2 h-6 w-6 text-slate-300" />
            No platform settings are defined.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {groups.map((group) => (
            <Card key={group}>
              <CardHeader>
                <CardTitle>{titleCase(group)}</CardTitle>
                <CardDescription>Settings applied to every workspace.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {settings
                  .filter((setting) => setting.group === group)
                  .map((setting) => (
                    <div key={setting.key}>
                      <div className="flex items-center justify-between gap-3">
                        <Label htmlFor={`setting-${setting.key}`} className="mb-0">
                          {setting.key}
                          {setting.is_public ? (
                            <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">public</span>
                          ) : null}
                        </Label>
                        {setting.type === 'boolean' ? (
                          <Switch
                            checked={Boolean(values[setting.key])}
                            onCheckedChange={(checked) => setValues((current) => ({ ...current, [setting.key]: checked }))}
                          />
                        ) : null}
                      </div>
                      {setting.description ? <p className="mt-1 text-xs text-slate-500">{setting.description}</p> : null}
                      {setting.type === 'boolean' ? null : setting.type === 'json' ? (
                        <Textarea
                          id={`setting-${setting.key}`}
                          className="mt-2 font-mono text-xs"
                          rows={6}
                          value={String(values[setting.key] ?? '')}
                          onChange={(event) => setValues((current) => ({ ...current, [setting.key]: event.target.value }))}
                        />
                      ) : (
                        <Input
                          id={`setting-${setting.key}`}
                          className="mt-2"
                          type={setting.type === 'integer' ? 'number' : 'text'}
                          value={String(values[setting.key] ?? '')}
                          onChange={(event) => setValues((current) => ({ ...current, [setting.key]: event.target.value }))}
                        />
                      )}
                    </div>
                  ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={() => void save()} loading={saving}>
          <Save className="h-4 w-4" /> Save settings
        </Button>
      </div>
    </div>
  )
}
