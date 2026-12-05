import { Plus, ScanLine, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { scanApi, subscriptionApi, websiteApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Input, Select } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { Progress } from '../components/ui/Progress'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDateTime, moduleLabels, statusStyles, titleCase } from '../lib/utils'
import type { Paginated, Scan, SubscriptionSummary, Website } from '../types'

export function ScansPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [data, setData] = useState<Paginated<Scan> | null>(null)
  const [websites, setWebsites] = useState<Website[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState(searchParams.get('status') ?? '')
  const [websiteId, setWebsiteId] = useState(searchParams.get('website_id') ?? '')
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    websiteApi
      .list({ per_page: 50 })
      .then((result) => setWebsites(result.items))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setLoading(true)
    scanApi
      .list({
        page,
        status: status || undefined,
        website_id: websiteId || undefined,
        per_page: 15,
      })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load scans.')))
      .finally(() => setLoading(false))
  }, [page, status, websiteId])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scans"
        description="Every manual and scheduled scan, with live status and results."
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" /> New scan
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <Select
            value={websiteId}
            onChange={(event) => {
              setPage(1)
              setWebsiteId(event.target.value)
            }}
            className="sm:w-64"
          >
            <option value="">All websites</option>
            {websites.map((website) => (
              <option key={website.id} value={website.id}>
                {website.name} ({website.domain})
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(event) => {
              setPage(1)
              setStatus(event.target.value)
            }}
            className="sm:w-44"
          >
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading scans" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={ScanLine}
              title="No scans found"
              description="Start a scan against one of your verified websites."
              action={<Button onClick={() => setDialogOpen(true)}>Run a scan</Button>}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Scan</th>
                    <th>Website</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Findings</th>
                    <th>Trigger</th>
                    <th>Started</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((scan) => {
                    const counts = scan.severity_counts ?? {}
                    const totalFindings = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0)
                    return (
                      <tr key={scan.id}>
                        <td className="font-medium text-slate-900">#{scan.id}</td>
                        <td>
                          {scan.website ? (
                            <Link to={`/websites/${scan.website.id}`} className="text-brand-600 hover:underline">
                              {scan.website.domain}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[scan.status] ?? statusStyles.queued}`}>
                            {titleCase(scan.status)}
                          </span>
                          {scan.status === 'running' ? <Progress value={scan.progress} className="mt-1.5 w-24" /> : null}
                        </td>
                        <td className="font-semibold">{scan.overall_score != null ? scan.overall_score.toFixed(1) : '—'}</td>
                        <td>{totalFindings}</td>
                        <td className="capitalize text-slate-500">{scan.triggered_by ?? 'manual'}</td>
                        <td className="text-slate-500">{formatDateTime(scan.started_at ?? scan.created_at)}</td>
                        <td className="text-right">
                          <Link to={`/scans/${scan.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                            View
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>

      <NewScanDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        websites={websites}
        onCreated={(scan) => {
          setDialogOpen(false)
          toast.success('Scan queued.')
          navigate(`/scans/${scan.id}`)
        }}
      />
    </div>
  )
}

function NewScanDialog({
  open,
  onOpenChange,
  websites,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  websites: Website[]
  onCreated: (scan: Scan) => void
}) {
  const [websiteId, setWebsiteId] = useState('')
  const [summary, setSummary] = useState<SubscriptionSummary | null>(null)
  const [modules, setModules] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!open) return
    subscriptionApi
      .summary()
      .then((result) => {
        setSummary(result)
        setModules(result.allowed_modules)
      })
      .catch(() => undefined)
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!websiteId) {
      setError('Choose a website to scan.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const scan = await scanApi.create({ website_id: Number(websiteId), modules })
      onCreated(scan)
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Unable to start the scan.'))
    } finally {
      setLoading(false)
    }
  }

  const filtered = websites.filter((website) => {
    const value = search.toLowerCase()
    return website.name.toLowerCase().includes(value) || website.domain.toLowerCase().includes(value)
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Run a new scan</DialogTitle>
          <DialogDescription>Choose a verified website and the modules you want to run.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div>
            <Label htmlFor="scan-search">Find website</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="scan-search"
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search websites…"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="scan-website">Website</Label>
            <Select id="scan-website" value={websiteId} onChange={(event) => setWebsiteId(event.target.value)} required>
              <option value="">Select a website</option>
              {filtered.map((website) => (
                <option key={website.id} value={website.id} disabled={!website.verified}>
                  {website.name} ({website.domain}){!website.verified ? ' — unverified' : ''}
                </option>
              ))}
            </Select>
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
                    onChange={(event) =>
                      setModules((current) =>
                        event.target.checked ? [...current, module] : current.filter((item) => item !== module),
                      )
                    }
                  />
                  {moduleLabels[module] ?? module}
                </label>
              ))}
            </div>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" loading={loading} disabled={modules.length === 0}>
              Start scan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
