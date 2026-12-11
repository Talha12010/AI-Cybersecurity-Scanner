import { Activity, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { Pagination } from '../../components/Pagination'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input, Select } from '../../components/ui/Input'
import { Progress } from '../../components/ui/Progress'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { formatDateTime, relativeTime, scoreTone, statusStyles, titleCase } from '../../lib/utils'
import type { AdminScan, Paginated } from '../../types'

export function AdminScansPage() {
  const [data, setData] = useState<Paginated<AdminScan> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [triggeredBy, setTriggeredBy] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    setLoading(true)
    adminApi
      .scans({
        page,
        per_page: 20,
        status: status || undefined,
        triggered_by: triggeredBy || undefined,
        search: search || undefined,
      })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load scanning activity.')))
      .finally(() => setLoading(false))
  }, [page, status, triggeredBy, search])

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scanning activity"
        description="Monitor every manual and scheduled scan executed on the platform."
      />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 lg:grid-cols-[1fr_auto_auto]">
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by website name or domain…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <Select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value) }}>
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <Select value={triggeredBy} onChange={(event) => { setPage(1); setTriggeredBy(event.target.value) }}>
            <option value="">All triggers</option>
            <option value="manual">Manual</option>
            <option value="scheduled">Scheduled</option>
            <option value="retry">Retry</option>
          </Select>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading scanning activity" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={Activity} title="No scans found" description="Try a different search or filter." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Scan</th>
                    <th>Website</th>
                    <th>Requested by</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Score</th>
                    <th>Findings</th>
                    <th>Trigger</th>
                    <th>Started</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((scan) => (
                    <tr key={scan.id}>
                      <td>
                        <Link to={`/scans/${scan.id}`} className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                          #{scan.id}
                        </Link>
                      </td>
                      <td>
                        <p className="text-sm text-slate-800">{scan.website?.name ?? '—'}</p>
                        <p className="text-xs text-slate-500">{scan.website?.domain ?? ''}</p>
                      </td>
                      <td>
                        <p className="text-sm text-slate-800">{scan.user?.name ?? scan.website?.owner?.name ?? '—'}</p>
                        <p className="text-xs text-slate-500">{scan.user?.email ?? scan.website?.owner?.email ?? ''}</p>
                      </td>
                      <td>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${statusStyles[scan.status] ?? ''}`}>
                          {titleCase(scan.status)}
                        </span>
                      </td>
                      <td className="min-w-28">
                        <Progress value={scan.progress} />
                        <p className="mt-1 text-[11px] text-slate-500">{scan.progress}%</p>
                      </td>
                      <td>
                        <span className={`text-sm font-semibold ${scoreTone(scan.overall_score)}`}>
                          {scan.overall_score ?? '—'}
                        </span>
                      </td>
                      <td className="text-sm text-slate-600">{scan.findings_count ?? 0}</td>
                      <td className="text-xs text-slate-500">{titleCase(scan.triggered_by ?? 'manual')}</td>
                      <td className="whitespace-nowrap text-xs text-slate-500" title={formatDateTime(scan.created_at)}>
                        {relativeTime(scan.started_at ?? scan.created_at)}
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
    </div>
  )
}
