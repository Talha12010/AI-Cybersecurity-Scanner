import { CalendarClock, Play, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { scheduledScanApi, subscriptionApi, websiteApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Select } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { Switch } from '../components/ui/Switch'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDateTime, moduleLabels, titleCase } from '../lib/utils'
import type { Paginated, ScheduledScan, SubscriptionSummary, Website } from '../types'

export function ScheduledScansPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<Paginated<ScheduledScan> | null>(null)
  const [websites, setWebsites] = useState<Website[]>([])
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ScheduledScan | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)

  function load(targetPage = page) {
    setLoading(true)
    Promise.all([
      scheduledScanApi.list({ page: targetPage, per_page: 15 }),
      websiteApi.list({ per_page: 50 }),
      subscriptionApi.summary().catch(() => null),
    ])
      .then(([schedules, websitePage, subscription]) => {
        setData(schedules)
        setWebsites(websitePage.items)
        setSummary(subscription)
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load scheduled scans.')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  async function toggleActive(schedule: ScheduledScan) {
    setBusyId(schedule.id)
    try {
      const updated = await scheduledScanApi.update(schedule.id, { is_active: !schedule.is_active })
      setData((current) =>
        current ? { ...current, items: current.items.map((item) => (item.id === updated.id ? updated : item)) } : current,
      )
      toast.success(updated.is_active ? 'Schedule resumed.' : 'Schedule paused.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update the schedule.'))
    } finally {
      setBusyId(null)
    }
  }

  async function runNow(schedule: ScheduledScan) {
    setBusyId(schedule.id)
    try {
      const scan = await scheduledScanApi.runNow(schedule.id)
      toast.success('Scan queued.')
      navigate(`/scans/${scan.id}`)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to run the schedule.'))
    } finally {
      setBusyId(null)
    }
  }

  async function remove() {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await scheduledScanApi.remove(pendingDelete.id)
      toast.success('Schedule deleted.')
      setPendingDelete(null)
      load()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete the schedule.'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scheduled scans"
        description="Automate recurring assessments so new weaknesses are caught quickly."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New schedule
          </Button>
        }
      />

      <Card>
        {loading ? (
          <FullPageSpinner label="Loading schedules" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={CalendarClock}
              title="No scheduled scans"
              description="Create a daily, weekly or monthly scan for a verified website."
              action={<Button onClick={() => setCreateOpen(true)}>Create a schedule</Button>}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Website</th>
                    <th>Frequency</th>
                    <th>Modules</th>
                    <th>Next run</th>
                    <th>Last run</th>
                    <th>Active</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((schedule) => (
                    <tr key={schedule.id}>
                      <td>
                        <p className="font-medium text-slate-900">{schedule.website?.name ?? '—'}</p>
                        <p className="text-xs text-slate-500">{schedule.website?.domain}</p>
                      </td>
                      <td className="capitalize">{titleCase(schedule.frequency)}</td>
                      <td className="text-xs text-slate-500">
                        {schedule.modules.map((module) => moduleLabels[module] ?? module).join(', ') || 'Plan defaults'}
                      </td>
                      <td className="text-slate-500">{formatDateTime(schedule.next_run_at)}</td>
                      <td className="text-slate-500">{formatDateTime(schedule.last_run_at)}</td>
                      <td>
                        <Switch
                          checked={schedule.is_active}
                          disabled={busyId === schedule.id}
                          onCheckedChange={() => void toggleActive(schedule)}
                        />
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="outline" onClick={() => void runNow(schedule)} loading={busyId === schedule.id}>
                            <Play className="h-4 w-4" /> Run
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setPendingDelete(schedule)}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>

      <CreateScheduleDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        websites={websites}
        summary={summary}
        onCreated={() => {
          setCreateOpen(false)
          load()
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete this schedule?"
        description="Future scans for this schedule will stop. Existing scan history is kept."
        confirmLabel="Delete schedule"
        onConfirm={() => void remove()}
        loading={deleting}
      />
    </div>
  )
}

function CreateScheduleDialog({
  open,
  onOpenChange,
  websites,
  summary,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  websites: Website[]
  summary: SubscriptionSummary | null
  onCreated: () => void
}) {
  const [websiteId, setWebsiteId] = useState('')
  const [frequency, setFrequency] = useState('weekly')
  const [modules, setModules] = useState<string[]>([])
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [active, setActive] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setModules(summary?.allowed_modules ?? [])
    setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone)
  }, [open, summary])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!websiteId) {
      setError('Choose a website.')
      return
    }
    setError('')
    setLoading(true)
    try {
      await scheduledScanApi.create({
        website_id: Number(websiteId),
        frequency,
        modules,
        timezone,
        is_active: active,
      })
      toast.success('Schedule created.')
      onCreated()
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Unable to create the schedule.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a scheduled scan</DialogTitle>
          <DialogDescription>Recurring scans use your plan&apos;s available modules and scan quota.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div>
            <Label htmlFor="schedule-website">Website</Label>
            <Select id="schedule-website" value={websiteId} onChange={(event) => setWebsiteId(event.target.value)} required>
              <option value="">Select a website</option>
              {websites.map((website) => (
                <option key={website.id} value={website.id} disabled={!website.verified}>
                  {website.name} ({website.domain}){!website.verified ? ' — unverified' : ''}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="schedule-frequency">Frequency</Label>
              <Select id="schedule-frequency" value={frequency} onChange={(event) => setFrequency(event.target.value)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="schedule-timezone">Timezone</Label>
              <Select id="schedule-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                {Array.from(new Set([timezone, 'UTC', 'America/New_York', 'Europe/London', 'Asia/Tokyo'])).map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>Modules</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {(summary?.allowed_modules ?? []).map((module) => (
                <label key={module} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    checked={modules.includes(module)}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setModules((current) => (checked ? [...current, module] : current.filter((item) => item !== module)))
                    }}
                  />
                  {moduleLabels[module] ?? module}
                </label>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
            <div>
              <p className="text-sm font-medium text-slate-800">Active</p>
              <p className="text-xs text-slate-500">Start running on the next scheduled time.</p>
            </div>
            <Switch checked={active} onCheckedChange={setActive} />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancel</Button>
            <Button type="submit" loading={loading} disabled={modules.length === 0}>Create schedule</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
