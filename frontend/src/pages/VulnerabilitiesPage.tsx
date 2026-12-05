import { Bot, Search, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { vulnerabilityApi, websiteApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { SeverityBadge } from '../components/SeverityBadge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Input, Select, Textarea } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDateTime, relativeTime, severityOrder, statusStyles, titleCase } from '../lib/utils'
import type { AiAnalysis, Paginated, Severity, Vulnerability, VulnerabilityStatus, Website } from '../types'

const statuses: VulnerabilityStatus[] = [
  'open',
  'under_review',
  'in_progress',
  'fixed',
  'accepted_risk',
  'false_positive',
]

export function VulnerabilitiesPage() {
  const [searchParams] = useSearchParams()
  const [data, setData] = useState<Paginated<Vulnerability> | null>(null)
  const [websites, setWebsites] = useState<Website[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [severity, setSeverity] = useState(searchParams.get('severity') ?? '')
  const [status, setStatus] = useState(searchParams.get('status') ?? 'open')
  const [websiteId, setWebsiteId] = useState(searchParams.get('website_id') ?? '')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Vulnerability | null>(null)

  useEffect(() => {
    websiteApi
      .list({ per_page: 50 })
      .then((result) => setWebsites(result.items))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setLoading(true)
    vulnerabilityApi
      .list({
        page,
        severity: severity || undefined,
        status: status || undefined,
        website_id: websiteId || undefined,
        search: search || undefined,
        per_page: 20,
      })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load vulnerabilities.')))
      .finally(() => setLoading(false))
  }, [page, severity, status, websiteId, search])

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vulnerabilities"
        description="A deduplicated view of every open and historical finding across your websites."
      />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 lg:grid-cols-[1fr_auto_auto_auto]">
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search findings…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <Select value={severity} onChange={(event) => { setPage(1); setSeverity(event.target.value) }}>
            <option value="">All severities</option>
            {(['critical', 'high', 'medium', 'low', 'info'] as Severity[]).map((item) => (
              <option key={item} value={item}>{titleCase(item)}</option>
            ))}
          </Select>
          <Select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value) }}>
            <option value="">All statuses</option>
            {statuses.map((item) => (
              <option key={item} value={item}>{titleCase(item)}</option>
            ))}
          </Select>
          <Select value={websiteId} onChange={(event) => { setPage(1); setWebsiteId(event.target.value) }}>
            <option value="">All websites</option>
            {websites.map((website) => (
              <option key={website.id} value={website.id}>{website.domain}</option>
            ))}
          </Select>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading vulnerabilities" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={ShieldAlert}
              title="No vulnerabilities found"
              description="Adjust the filters, or run a scan to discover new findings."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Finding</th>
                    <th>Website</th>
                    <th>Status</th>
                    <th>CVE</th>
                    <th>Last detected</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...data.items].sort((a, b) => severityOrder(a.severity) - severityOrder(b.severity)).map((vulnerability) => (
                    <tr key={vulnerability.id}>
                      <td><SeverityBadge severity={vulnerability.severity} /></td>
                      <td>
                        <button type="button" className="text-left font-medium text-slate-800 hover:text-brand-600" onClick={() => setSelected(vulnerability)}>
                          {vulnerability.title}
                        </button>
                        <p className="text-xs capitalize text-slate-500">{vulnerability.category}</p>
                      </td>
                      <td>
                        {vulnerability.website ? (
                          <Link to={`/websites/${vulnerability.website.id}`} className="text-brand-600 hover:underline">
                            {vulnerability.website.domain}
                          </Link>
                        ) : '—'}
                      </td>
                      <td>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[vulnerability.status] ?? statusStyles.open}`}>
                          {titleCase(vulnerability.status)}
                        </span>
                      </td>
                      <td className="text-slate-500">{vulnerability.cve_id ?? '—'}</td>
                      <td className="text-slate-500">{relativeTime(vulnerability.last_detected_at)}</td>
                      <td className="text-right">
                        <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setSelected(vulnerability)}>
                          Manage
                        </button>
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

      <VulnerabilityDialog
        vulnerability={selected}
        onClose={() => setSelected(null)}
        onUpdated={(updated) => {
          setSelected(updated)
          setData((current) =>
            current
              ? { ...current, items: current.items.map((item) => (item.id === updated.id ? updated : item)) }
              : current,
          )
        }}
      />
    </div>
  )
}

function VulnerabilityDialog({
  vulnerability,
  onClose,
  onUpdated,
}: {
  vulnerability: Vulnerability | null
  onClose: () => void
  onUpdated: (vulnerability: Vulnerability) => void
}) {
  const [status, setStatus] = useState<VulnerabilityStatus>('open')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [analyses, setAnalyses] = useState<AiAnalysis[]>([])

  useEffect(() => {
    if (!vulnerability) return
    setStatus(vulnerability.status)
    setNotes(vulnerability.notes ?? '')
    setAnalyses([])
    vulnerabilityApi
      .analyses(vulnerability.id)
      .then(setAnalyses)
      .catch(() => undefined)
  }, [vulnerability])

  async function save() {
    if (!vulnerability) return
    setSaving(true)
    try {
      const updated = await vulnerabilityApi.update(vulnerability.id, { status, notes })
      toast.success('Vulnerability updated.')
      onUpdated(updated)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update the vulnerability.'))
    } finally {
      setSaving(false)
    }
  }

  async function explain() {
    if (!vulnerability) return
    setAiLoading(true)
    try {
      const record = await vulnerabilityApi.analyze(vulnerability.id)
      setAnalyses((current) => [record, ...current])
      toast.success('AI explanation generated.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to generate AI analysis.'))
    } finally {
      setAiLoading(false)
    }
  }

  const analysis = analyses[0]

  return (
    <Dialog open={vulnerability !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        {vulnerability ? (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <SeverityBadge severity={vulnerability.severity} />
                <DialogTitle>{vulnerability.title}</DialogTitle>
              </div>
              <DialogDescription>
                {vulnerability.website?.domain ?? 'Unknown website'} · {titleCase(vulnerability.category)}
                {vulnerability.cve_id ? ` · ${vulnerability.cve_id}` : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
              <div className="space-y-3 text-sm text-slate-700">
                {vulnerability.description ? <p className="leading-relaxed">{vulnerability.description}</p> : null}
                {vulnerability.impact ? (
                  <div>
                    <p className="font-semibold text-slate-900">Impact</p>
                    <p className="mt-1 leading-relaxed">{vulnerability.impact}</p>
                  </div>
                ) : null}
                {vulnerability.remediation ? (
                  <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3">
                    <p className="font-semibold text-emerald-900">Remediation</p>
                    <p className="mt-1 leading-relaxed text-emerald-800">{vulnerability.remediation}</p>
                  </div>
                ) : null}
                {vulnerability.evidence && Object.keys(vulnerability.evidence).length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-900">Evidence</p>
                    <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">
                      {JSON.stringify(vulnerability.evidence, null, 2)}
                    </pre>
                  </div>
                ) : null}
                {vulnerability.references.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-900">References</p>
                    <ul className="mt-1 space-y-1">
                      {vulnerability.references.map((reference) => (
                        <li key={reference}>
                          <a href={reference} target="_blank" rel="noreferrer" className="break-all text-xs text-brand-600 hover:underline">
                            {reference}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="text-xs text-slate-400">
                  First detected {formatDateTime(vulnerability.first_detected_at)} · last seen {formatDateTime(vulnerability.last_detected_at)}
                </p>
              </div>

              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 p-3">
                  <Label htmlFor="vulnerability-status">Status</Label>
                  <Select id="vulnerability-status" value={status} onChange={(event) => setStatus(event.target.value as VulnerabilityStatus)}>
                    {statuses.map((item) => (
                      <option key={item} value={item}>{titleCase(item)}</option>
                    ))}
                  </Select>
                  <Label htmlFor="vulnerability-notes" className="mt-3">Notes</Label>
                  <Textarea
                    id="vulnerability-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Investigation notes, owner, ticket reference…"
                  />
                  <Button className="mt-3 w-full" onClick={() => void save()} loading={saving}>
                    Save changes
                  </Button>
                </div>

                <div className="rounded-lg border border-brand-100 bg-brand-50/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-900">
                      <Bot className="h-4 w-4" /> AI explanation
                    </p>
                    <Button size="sm" variant="outline" onClick={() => void explain()} loading={aiLoading}>
                      {analysis ? 'Regenerate' : 'Explain'}
                    </Button>
                  </div>
                  {analysis?.output?.summary ? (
                    <div className="mt-2 space-y-2 text-xs leading-relaxed text-brand-900">
                      <p>{analysis.output.summary}</p>
                      {analysis.output.risk_assessment ? <p><strong>Risk:</strong> {analysis.output.risk_assessment}</p> : null}
                      {analysis.output.recommendations?.[0]?.remediation ? (
                        <p><strong>Fix:</strong> {analysis.output.recommendations[0].remediation}</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-brand-800">
                      Ask Sentinel AI to explain this finding and suggest verification steps.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
