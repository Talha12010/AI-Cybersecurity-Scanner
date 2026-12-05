import { ScrollText, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { Pagination } from '../../components/Pagination'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/Dialog'
import { Input } from '../../components/ui/Input'
import { Label } from '../../components/ui/Label'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { formatDateTime } from '../../lib/utils'
import type { AuditLog, Paginated } from '../../types'

export function AdminAuditLogsPage() {
  const [data, setData] = useState<Paginated<AuditLog> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [actionInput, setActionInput] = useState('')
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [selected, setSelected] = useState<AuditLog | null>(null)

  useEffect(() => {
    setLoading(true)
    adminApi
      .auditLogs({
        page,
        per_page: 25,
        action: action || undefined,
        from: from || undefined,
        to: to || undefined,
      })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load audit logs.')))
      .finally(() => setLoading(false))
  }, [page, action, from, to])

  function submit(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setAction(actionInput.trim())
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Audit logs" description="An immutable record of security-relevant actions across the platform." />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 lg:grid-cols-[1fr_auto_auto]">
          <form onSubmit={submit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={actionInput}
                onChange={(event) => setActionInput(event.target.value)}
                placeholder="Filter by action, e.g. scan.created…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline">Filter</Button>
          </form>
          <div>
            <Label htmlFor="audit-from" className="sr-only">From date</Label>
            <Input id="audit-from" type="date" value={from} onChange={(event) => { setPage(1); setFrom(event.target.value) }} />
          </div>
          <div>
            <Label htmlFor="audit-to" className="sr-only">To date</Label>
            <Input id="audit-to" type="date" value={to} onChange={(event) => { setPage(1); setTo(event.target.value) }} />
          </div>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading audit logs" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={ScrollText} title="No audit events" description="Activity will appear here as users interact with the platform." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>User</th>
                    <th>Description</th>
                    <th>Entity</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((log) => (
                    <tr key={log.id} className="cursor-pointer" onClick={() => setSelected(log)}>
                      <td className="whitespace-nowrap text-slate-500">{formatDateTime(log.created_at)}</td>
                      <td><span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">{log.action}</span></td>
                      <td>
                        <p className="text-sm text-slate-800">{log.user?.name ?? 'System'}</p>
                        <p className="text-xs text-slate-400">{log.user?.email ?? '—'}</p>
                      </td>
                      <td className="max-w-sm truncate text-slate-600">{log.description ?? '—'}</td>
                      <td className="text-xs text-slate-500">
                        {log.entity_type ? `${log.entity_type}${log.entity_id ? `#${log.entity_id}` : ''}` : '—'}
                      </td>
                      <td className="font-mono text-xs text-slate-500">{log.ip_address ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={data.meta} onPageChange={setPage} />
          </>
        )}
      </Card>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selected?.action ?? 'Audit event'}</DialogTitle>
            <DialogDescription>
              {selected ? formatDateTime(selected.created_at) : ''} · {selected?.user?.name ?? 'System'}
            </DialogDescription>
          </DialogHeader>
          {selected ? (
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Description</p>
                <p className="text-slate-700">{selected.description ?? '—'}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Entity</p>
                  <p className="text-slate-700">{selected.entity_type ?? '—'} {selected.entity_id ? `#${selected.entity_id}` : ''}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">IP address</p>
                  <p className="font-mono text-slate-700">{selected.ip_address ?? '—'}</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Metadata</p>
                <pre className="mt-1 max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">
                  {JSON.stringify(selected.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
