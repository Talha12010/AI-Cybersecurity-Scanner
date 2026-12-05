import { Globe, Plus, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { websiteApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Input, Select, Textarea } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDate, scoreBg, statusStyles, titleCase } from '../lib/utils'
import type { Paginated, Website } from '../types'

export function WebsitesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<Paginated<Website> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [createOpen, setCreateOpen] = useState(false)

  useEffect(() => {
    setLoading(true)
    websiteApi
      .list({ page, search: search || undefined, status: status || undefined })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load websites.')))
      .finally(() => setLoading(false))
  }, [page, search, status])

  function handleSearch(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Websites"
        description="Domains you monitor with Sentinel AI. Verify ownership before scanning."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Add website
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by name or domain…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
          <Select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value) }} className="sm:w-44">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending verification</option>
            <option value="pending_verification">Pending verification</option>
          </Select>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading websites" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Globe}
              title="No websites yet"
              description="Add a website you own, verify ownership and run your first scan."
              action={<Button onClick={() => setCreateOpen(true)}>Add your first website</Button>}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Website</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Open findings</th>
                    <th>Last scan</th>
                    <th>Added</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((website) => (
                    <tr key={website.id}>
                      <td>
                        <Link to={`/websites/${website.id}`} className="flex items-center gap-3">
                          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                            <Globe className="h-4 w-4" />
                          </span>
                          <span>
                            <span className="block font-medium text-slate-900">{website.name}</span>
                            <span className="block text-xs text-slate-500">{website.domain}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[website.status] ?? statusStyles.queued}`}>
                          {website.verified ? <ShieldCheck className="h-3 w-3" /> : null}
                          {titleCase(website.status)}
                        </span>
                      </td>
                      <td>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${scoreBg(website.current_score)}`}>
                          {website.current_score !== null && website.current_score !== undefined ? website.current_score.toFixed(1) : '—'}
                        </span>
                      </td>
                      <td className="font-medium">{website.open_vulnerabilities_count ?? 0}</td>
                      <td className="text-slate-500">{website.last_scan_at ? formatDate(website.last_scan_at) : 'Never'}</td>
                      <td className="text-slate-500">{formatDate(website.created_at)}</td>
                      <td className="text-right">
                        <Link to={`/websites/${website.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                          Open
                        </Link>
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

      <CreateWebsiteDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(website) => {
          setCreateOpen(false)
          toast.success('Website added. Verify ownership to start scanning.')
          navigate(`/websites/${website.id}`)
        }}
      />
    </div>
  )
}

function CreateWebsiteDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (website: Website) => void
}) {
  const [form, setForm] = useState({ name: '', url: '', description: '' })
  const [authorized, setAuthorized] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const result = await websiteApi.create({
        name: form.name,
        url: form.url,
        description: form.description || undefined,
        authorization_confirmed: authorized,
      })
      setForm({ name: '', url: '', description: '' })
      setAuthorized(false)
      onCreated(result.website)
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Unable to add the website.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a website</DialogTitle>
          <DialogDescription>
            Only add domains you own or are explicitly authorized to test. Sentinel AI will ask you to verify ownership.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="website-name">Display name</Label>
            <Input
              id="website-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Company website"
              required
            />
          </div>
          <div>
            <Label htmlFor="website-url">URL</Label>
            <Input
              id="website-url"
              value={form.url}
              onChange={(event) => setForm({ ...form, url: event.target.value })}
              placeholder="https://example.com"
              required
            />
          </div>
          <div>
            <Label htmlFor="website-description">Description (optional)</Label>
            <Textarea
              id="website-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Production marketing site"
            />
          </div>
          <label className="flex items-start gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              checked={authorized}
              onChange={(event) => setAuthorized(event.target.checked)}
              required
            />
            <span>I confirm I own this website or have written authorization to scan it.</span>
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" loading={loading}>
              Add website
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
