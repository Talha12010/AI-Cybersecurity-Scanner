import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Download,
  FileText,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { reportApi, scanApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { ScoreRing } from '../components/ScoreRing'
import { SeverityBadge } from '../components/SeverityBadge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Progress } from '../components/ui/Progress'
import { FullPageSpinner } from '../components/ui/Spinner'
import {
  formatBytes,
  formatDateTime,
  moduleLabels,
  severityOrder,
  statusStyles,
  titleCase,
} from '../lib/utils'
import type { AiAnalysis, CategoryScore, Finding, Report, ScanDetail, Severity } from '../types'

const severities: Severity[] = ['critical', 'high', 'medium', 'low', 'info']

export function ScanDetailPage() {
  const { id } = useParams()
  const scanId = Number(id)
  const navigate = useNavigate()
  const [scan, setScan] = useState<ScanDetail | null>(null)
  const [analyses, setAnalyses] = useState<AiAnalysis[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [reportLoading, setReportLoading] = useState<'pdf' | 'csv' | null>(null)
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null)
  const [methodologyOpen, setMethodologyOpen] = useState(false)

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const [result, ai] = await Promise.all([
          scanApi.get(scanId),
          scanApi.analyses(scanId).catch(() => []),
        ])
        setScan(result)
        setAnalyses(ai)
      } catch (error) {
        if (!silent) toast.error(apiErrorMessage(error, 'Unable to load this scan.'))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [scanId],
  )

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!scan || (scan.status !== 'queued' && scan.status !== 'running')) return
    const interval = window.setInterval(async () => {
      try {
        const status = await scanApi.status(scanId)
        setScan((current) => (current ? { ...current, ...status } : current))
        if (status.status === 'completed' || status.status === 'failed' || status.status === 'cancelled') {
          await load(true)
        }
      } catch {
        // Keep polling silently.
      }
    }, 3500)
    return () => window.clearInterval(interval)
  }, [scan, scanId, load])

  async function cancelScan() {
    setActionLoading(true)
    try {
      await scanApi.cancel(scanId)
      toast.success('Scan cancelled.')
      await load(true)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to cancel the scan.'))
    } finally {
      setActionLoading(false)
    }
  }

  async function pauseScan() {
    setActionLoading(true)
    try {
      await scanApi.pause(scanId)
      toast.success('Scan paused.')
      await load(true)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to pause the scan.'))
    } finally {
      setActionLoading(false)
    }
  }

  async function resumeScan() {
    setActionLoading(true)
    try {
      await scanApi.resume(scanId)
      toast.success('Scan resumed.')
      await load(true)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to resume the scan.'))
    } finally {
      setActionLoading(false)
    }
  }

  async function retryScan() {
    setActionLoading(true)
    try {
      const next = await scanApi.retry(scanId)
      toast.success('New scan queued.')
      navigate(`/scans/${next.id}`)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to retry the scan.'))
    } finally {
      setActionLoading(false)
    }
  }

  async function analyze() {
    setAiLoading(true)
    try {
      const record = await scanApi.analyze(scanId, 'scan_summary')
      setAnalyses((current) => [record, ...current])
      toast.success('AI analysis generated.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to generate AI analysis.'))
    } finally {
      setAiLoading(false)
    }
  }

  async function generateReport(format: 'pdf' | 'csv') {
    setReportLoading(format)
    try {
      await reportApi.create(scanId, format)
      toast.success(`${format.toUpperCase()} report generated.`)
      await load(true)
    } catch (error) {
      toast.error(apiErrorMessage(error, `Unable to generate the ${format.toUpperCase()} report.`))
    } finally {
      setReportLoading(null)
    }
  }

  async function downloadReport(report: Report) {
    try {
      const blob = await reportApi.download(report.id)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `sentinel-report-${report.scan_id}.${report.type}`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to download the report.'))
    }
  }

  if (loading) return <FullPageSpinner label="Loading scan" />
  if (!scan) {
    return (
      <EmptyState
        title="Scan not found"
        description="The scan may have been removed or you may not have access."
        action={<Link to="/scans"><Button>Back to scans</Button></Link>}
      />
    )
  }

  const isRunning = scan.status === 'queued' || scan.status === 'running'
  const analysis = analyses[0]
  const sortedFindings = [...(scan.findings ?? [])].sort((a, b) => severityOrder(a.severity) - severityOrder(b.severity))
  const categories = Object.entries(scan.category_scores ?? {})

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/scans" className="inline-flex items-center gap-1 hover:text-brand-600">
          <ArrowLeft className="h-3.5 w-3.5" /> Scans
        </Link>
        <span>/</span>
        <span className="text-slate-700">Scan #{scan.id}</span>
      </div>

      <PageHeader
        title={`Scan #${scan.id}`}
        description={
          scan.website
            ? `Security assessment of ${scan.website.name} (${scan.website.domain})`
            : 'Security assessment'
        }
        actions={
          <>
            {scan.status === 'queued' ? (
              <Button variant="outline" onClick={() => void pauseScan()} loading={actionLoading}>
                <Pause className="h-4 w-4" /> Pause scan
              </Button>
            ) : null}
            {scan.status === 'paused' ? (
              <Button variant="outline" onClick={() => void resumeScan()} loading={actionLoading}>
                <Play className="h-4 w-4" /> Resume scan
              </Button>
            ) : null}
            {isRunning ? (
              <Button variant="outline" onClick={() => void cancelScan()} loading={actionLoading}>
                <Square className="h-4 w-4" /> Cancel scan
              </Button>
            ) : null}
            {scan.status === 'completed' || scan.status === 'failed' || scan.status === 'cancelled' ? (
              <Button variant="outline" onClick={() => void retryScan()} loading={actionLoading}>
                <RefreshCw className="h-4 w-4" /> Retry
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => void generateReport('csv')} loading={reportLoading === 'csv'}>
              <Download className="h-4 w-4" /> CSV
            </Button>
            <Button onClick={() => void generateReport('pdf')} loading={reportLoading === 'pdf'}>
              <FileText className="h-4 w-4" /> PDF report
            </Button>
          </>
        }
      />

      {scan.status === 'failed' && scan.error ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Scan failed</p>
            <p className="mt-1">{scan.error}</p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <ScoreRing score={scan.overall_score} grade={scan.grade} />
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[scan.status] ?? statusStyles.queued}`}>
                  {titleCase(scan.status)}
                </span>
                {scan.website ? (
                  <Link to={`/websites/${scan.website.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                    {scan.website.domain}
                  </Link>
                ) : null}
                <span className="text-xs capitalize text-slate-500">{scan.triggered_by ?? 'manual'} scan</span>
              </div>
              {isRunning ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
                    <span>{scan.current_module ? `Running ${moduleLabels[scan.current_module] ?? scan.current_module}` : 'Waiting for scanner'}</span>
                    <span>{scan.progress}%</span>
                  </div>
                  <Progress value={scan.progress} />
                </div>
              ) : null}
              <div className="grid gap-3 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Findings</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{scan.findings?.length ?? 0}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Requests</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{scan.requests_made ?? '—'}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Started</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{formatDateTime(scan.started_at)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Duration</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {scan.duration_ms ? `${Math.round(scan.duration_ms / 1000)}s` : '—'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMethodologyOpen(true)}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                How is this score calculated?
              </button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Severity breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {severities.map((severity) => (
              <div key={severity} className="flex items-center justify-between text-sm">
                <SeverityBadge severity={severity} />
                <span className="font-semibold text-slate-900">{scan.severity_counts?.[severity] ?? 0}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Scan modules</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">Module-level scores and summaries.</p>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {(scan.modules ?? []).length > 0 ? (
              scan.modules.map((module) => (
                <div key={module.id} className="rounded-lg border border-slate-100 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-900">{module.name}</p>
                    <span className="text-sm font-bold text-slate-900">{module.score !== null && module.score !== undefined ? module.score.toFixed(0) : '—'}</span>
                  </div>
                  <p className="mt-1 text-xs capitalize text-slate-500">{module.status.replace(/_/g, ' ')}</p>
                  {module.summary ? <p className="mt-2 line-clamp-2 text-xs text-slate-600">{module.summary}</p> : null}
                  {module.error ? <p className="mt-2 text-xs text-red-600">{module.error}</p> : null}
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">Module details will appear when the scan completes.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Category scores</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {categories.length > 0 ? (
              categories.map(([key, value]) => {
                const category = normalizeCategory(value)
                return (
                  <div key={key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">{category.label ?? titleCase(key)}</span>
                      <span className="text-slate-500">{category.score.toFixed(0)}/100</span>
                    </div>
                    <Progress value={category.score} tone={category.score >= 80 ? 'emerald' : category.score >= 60 ? 'amber' : 'red'} />
                  </div>
                )
              })
            ) : (
              <p className="text-sm text-slate-500">No category scores yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-brand-600" />
            <CardTitle>AI security analysis</CardTitle>
          </div>
          <Button size="sm" variant="outline" onClick={() => void analyze()} loading={aiLoading} disabled={isRunning}>
            {analysis ? 'Regenerate' : 'Generate analysis'}
          </Button>
        </CardHeader>
        <CardContent>
          {analysis ? (
            <div className="space-y-4">
              {analysis.error ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{analysis.error}</p>
              ) : null}
              {analysis.output?.summary ? <p className="text-sm leading-relaxed text-slate-700">{analysis.output.summary}</p> : null}
              {analysis.output?.risk_assessment ? (
                <div className="rounded-lg border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm text-brand-900">
                  <p className="font-semibold">Risk assessment</p>
                  <p className="mt-1 leading-relaxed">{analysis.output.risk_assessment}</p>
                </div>
              ) : null}
              {analysis.output?.recommendations && analysis.output.recommendations.length > 0 ? (
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-900">Priority recommendations</p>
                  <div className="space-y-2">
                    {analysis.output.recommendations.map((recommendation, index) => (
                      <div key={`${recommendation.title}-${index}`} className="rounded-lg border border-slate-100 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-slate-800">{recommendation.title}</p>
                          {recommendation.priority ? <SeverityBadge severity={recommendation.priority as Severity} /> : null}
                        </div>
                        {recommendation.description ? <p className="mt-1 text-xs text-slate-600">{recommendation.description}</p> : null}
                        {recommendation.remediation ? <p className="mt-1 text-xs text-slate-600"><strong>Fix:</strong> {recommendation.remediation}</p> : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              <p className="text-[11px] text-slate-400">
                Generated by {analysis.provider} · {formatDateTime(analysis.created_at)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Generate a plain-language summary of this scan, the key risks and the recommended next steps.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Findings ({sortedFindings.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {sortedFindings.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Finding</th>
                    <th>Category</th>
                    <th>CVE</th>
                    <th>Confidence</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sortedFindings.map((finding) => (
                    <tr key={finding.id}>
                      <td><SeverityBadge severity={finding.severity} /></td>
                      <td>
                        <button type="button" className="text-left font-medium text-slate-800 hover:text-brand-600" onClick={() => setSelectedFinding(finding)}>
                          {finding.title}
                        </button>
                      </td>
                      <td className="capitalize text-slate-500">{finding.category}</td>
                      <td className="text-slate-500">{finding.cve_id ?? '—'}</td>
                      <td className="text-slate-500">{Math.round(finding.confidence * 100)}%</td>
                      <td className="text-right">
                        <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setSelectedFinding(finding)}>
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5">
              <EmptyState icon={ShieldCheck} title="No findings" description={isRunning ? 'Findings will appear as modules finish.' : 'This scan did not detect any issues.'} />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reports</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {scan.reports && scan.reports.length > 0 ? (
            scan.reports.map((report) => (
              <div key={report.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                <div>
                  <p className="text-sm font-medium text-slate-800">{report.type.toUpperCase()} report</p>
                  <p className="text-xs text-slate-500">
                    {report.status} · {report.file_size ? formatBytes(report.file_size) : '—'} · {formatDateTime(report.generated_at ?? report.created_at)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={report.status !== 'completed'}
                  onClick={() => void downloadReport(report)}
                >
                  <Download className="h-4 w-4" /> Download
                </Button>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-500">Generate a PDF or CSV report using the buttons above.</p>
          )}
        </CardContent>
      </Card>

      <Dialog open={selectedFinding !== null} onOpenChange={(open) => !open && setSelectedFinding(null)}>
        <DialogContent className="max-w-2xl">
          {selectedFinding ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={selectedFinding.severity} />
                  <DialogTitle>{selectedFinding.title}</DialogTitle>
                </div>
                <DialogDescription>
                  {selectedFinding.category} · confidence {Math.round(selectedFinding.confidence * 100)}%
                  {selectedFinding.cve_id ? ` · ${selectedFinding.cve_id}` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm text-slate-700">
                {selectedFinding.affected_url ? (
                  <p><strong className="text-slate-900">Affected URL:</strong> {selectedFinding.affected_url}</p>
                ) : null}
                {selectedFinding.description ? <p className="leading-relaxed">{selectedFinding.description}</p> : null}
                {selectedFinding.impact ? (
                  <div>
                    <p className="font-semibold text-slate-900">Impact</p>
                    <p className="mt-1 leading-relaxed">{selectedFinding.impact}</p>
                  </div>
                ) : null}
                {selectedFinding.remediation ? (
                  <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3">
                    <p className="font-semibold text-emerald-900">Remediation</p>
                    <p className="mt-1 leading-relaxed text-emerald-800">{selectedFinding.remediation}</p>
                  </div>
                ) : null}
                {selectedFinding.evidence && Object.keys(selectedFinding.evidence).length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-900">Evidence</p>
                    <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">
                      {JSON.stringify(selectedFinding.evidence, null, 2)}
                    </pre>
                  </div>
                ) : null}
                {selectedFinding.references.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-900">References</p>
                    <ul className="mt-1 space-y-1">
                      {selectedFinding.references.map((reference) => (
                        <li key={reference}>
                          <a href={reference} target="_blank" rel="noreferrer" className="break-all text-xs text-brand-600 hover:underline">
                            {reference}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>


      <Dialog open={methodologyOpen} onOpenChange={setMethodologyOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>How scoring works</DialogTitle>
            <DialogDescription>
              Deterministic, evidence-based scoring. AI never invents findings or scores.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm text-slate-700">
            <p>
              Each category starts at <strong>100</strong>. Verified findings deduct points by severity,
              scaled by confidence (0&ndash;1): critical 40, high 20, medium 8, low 3, info 0.
            </p>
            <p>Only completed modules contribute. The overall score is the weighted average of completed categories:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>TLS / SSL &mdash; 20%</li>
              <li>HTTP security headers &mdash; 20%</li>
              <li>Server configuration &mdash; 20%</li>
              <li>Dependencies &amp; software &mdash; 20%</li>
              <li>Web vulnerabilities &mdash; 10%</li>
              <li>DNS &amp; email security &mdash; 10%</li>
            </ul>
            <p className="text-xs text-slate-500">
              Grades: A &ge; 90 &middot; B &ge; 80 &middot; C &ge; 70 &middot; D &ge; 60 &middot; E &ge; 50 &middot; F below 50.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      <div className="flex justify-center">
        <Link to="/scans">
          <Button variant="ghost">
            <Play className="h-4 w-4" /> Back to all scans
          </Button>
        </Link>
      </div>
    </div>
  )
}

function normalizeCategory(value: CategoryScore | number): CategoryScore {
  if (typeof value === 'number') return { score: value }
  return value
}
