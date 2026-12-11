import { BadgeCheck, Globe, Search } from 'lucide-react'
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
import { FullPageSpinner } from '../../components/ui/Spinner'
import { formatDate, scoreTone } from '../../lib/utils'
import type { Paginated, Website } from '../../types'

export function AdminWebsitesPage() {
  const [data, setData] = useState<Paginated<Website> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [verification, setVerification] = useState('')

  useEffect(() => {
    setLoading(true)
    adminApi
      .websites({
        page,
        per_page: 20,
        search: search || undefined,
        verification: verification || undefined,
      })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load websites.')))
      .finally(() => setLoading(false))
  }, [page, search, verification])

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Websites"
        description="Every registered website across all workspaces, with verification and scan status."
      />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 lg:grid-cols-[1fr_auto]">
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by name, domain or URL…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <Select value={verification} onChange={(event) => { setPage(1); setVerification(event.target.value) }}>
            <option value="">All verification states</option>
            <option value="verified">Verified</option>
            <option value="pending">Pending verification</option>
          </Select>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading websites" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={Globe} title="No websites found" description="Try a different search or filter." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Website</th>
                    <th>Owner</th>
                    <th>Verification</th>
                    <th>Score</th>
                    <th>Scans</th>
                    <th>Open findings</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((website) => (
                    <tr key={website.id}>
                      <td>
                        <Link to={`/websites/${website.id}`} className="block hover:text-brand-700">
                          <p className="font-medium text-slate-900">{website.name}</p>
                          <p className="text-xs text-slate-500">{website.domain}</p>
                        </Link>
                      </td>
                      <td>
                        {website.owner ? (
                          <div>
                            <p className="text-sm text-slate-800">{website.owner.name}</p>
                            <p className="text-xs text-slate-500">{website.owner.email}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td>
                        {website.verified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                            <BadgeCheck className="h-3.5 w-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                            Pending
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`text-sm font-semibold ${scoreTone(website.current_score)}`}>
                          {website.current_score ?? '—'}
                          {website.grade ? ` (${website.grade})` : ''}
                        </span>
                      </td>
                      <td className="text-sm text-slate-600">{website.scans_count ?? 0}</td>
                      <td className="text-sm text-slate-600">{website.open_vulnerabilities_count ?? 0}</td>
                      <td className="whitespace-nowrap text-xs text-slate-500">{formatDate(website.created_at)}</td>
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
