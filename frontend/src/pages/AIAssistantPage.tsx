import { Bot, FileText, Sparkles, Wand2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { scanApi, websiteApi } from '../api'
import { apiErrorMessage, apiErrorCode } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SeverityBadge } from '../components/SeverityBadge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Select } from '../components/ui/Input'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDateTime, relativeTime, statusStyles } from '../lib/utils'
import type { AiAnalysis, Scan, Severity, Website } from '../types'

type AnalysisType = 'scan_summary' | 'remediation_plan'

export function AIAssistantPage() {
  const [searchParams] = useSearchParams()
  const [websites, setWebsites] = useState<Website[]>([])
  const [scans, setScans] = useState<Scan[]>([])
  const [websiteId, setWebsiteId] = useState(searchParams.get('website_id') ?? '')
  const [scanId, setScanId] = useState(searchParams.get('scan_id') ?? '')
  const [analyses, setAnalyses] = useState<AiAnalysis[]>([])
  const [selected, setSelected] = useState<AiAnalysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingAnalyses, setLoadingAnalyses] = useState(false)
  const [generating, setGenerating] = useState<AnalysisType | null>(null)
  const [planRequired, setPlanRequired] = useState(false)

  useEffect(() => {
    websiteApi
      .list({ per_page: 50 })
      .then((result) => setWebsites(result.items))
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    scanApi
      .list({ per_page: 50, website_id: websiteId || undefined })
      .then((result) => {
        setScans(result.items)
        const stillVisible = result.items.some((scan) => String(scan.id) === scanId)
        if (!stillVisible) {
          setScanId(result.items[0] ? String(result.items[0].id) : '')
        }
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load scans.')))
  }, [websiteId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!scanId) {
      setAnalyses([])
      setSelected(null)
      return
    }

    let active = true
    setLoadingAnalyses(true)
    scanApi
      .analyses(Number(scanId))
      .then((result) => {
        if (!active) return
        setAnalyses(result)
        setSelected(result[0] ?? null)
      })
      .catch(() => {
        if (active) {
          setAnalyses([])
          setSelected(null)
        }
      })
      .finally(() => {
        if (active) setLoadingAnalyses(false)
      })

    return () => {
      active = false
    }
  }, [scanId])

  async function generate(type: AnalysisType) {
    if (!scanId) return
    setGenerating(type)
    try {
      const record = await scanApi.analyze(Number(scanId), type)
      setAnalyses((current) => [record, ...current])
      setSelected(record)
      setPlanRequired(false)
      toast.success('AI analysis generated.')
    } catch (error) {
      if (apiErrorCode(error) === 'plan_required') {
        setPlanRequired(true)
      }
      toast.error(apiErrorMessage(error, 'Unable to generate AI analysis.'))
    } finally {
      setGenerating(null)
    }
  }

  if (loading) {
    return <FullPageSpinner label="Loading assistant" />
  }

  const selectedScan = scans.find((scan) => String(scan.id) === scanId) ?? null
  const output = selected?.output ?? null
  const completedScans = scans.filter((scan) => scan.status === 'completed')

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI security assistant"
        description="Turn verified scan evidence into plain-language summaries and prioritized remediation plans."
        actions={
          <Link to="/subscription">
            <Button variant="outline">Manage plan</Button>
          </Link>
        }
      />

      {planRequired ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">AI analysis is available on the Professional plan and above.</p>
          <p className="mt-1 text-xs">
            Scans and deterministic scoring continue to work normally without AI.{' '}
            <Link to="/subscription" className="font-semibold underline">Upgrade your plan →</Link>
          </p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Choose a scan</CardTitle>
              <CardDescription>Only completed scans produce meaningful analysis.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="label" htmlFor="ai-website">Website</label>
                <Select
                  id="ai-website"
                  value={websiteId}
                  onChange={(event) => setWebsiteId(event.target.value)}
                >
                  <option value="">All websites</option>
                  {websites.map((website) => (
                    <option key={website.id} value={website.id}>
                      {website.name} ({website.domain})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="label" htmlFor="ai-scan">Scan</label>
                <Select id="ai-scan" value={scanId} onChange={(event) => setScanId(event.target.value)}>
                  <option value="">Select a scan</option>
                  {completedScans.map((scan) => (
                    <option key={scan.id} value={scan.id}>
                      #{scan.id} · {scan.website?.domain ?? 'Website'} · {formatDateTime(scan.finished_at ?? scan.created_at)}
                    </option>
                  ))}
                </Select>
                {completedScans.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No completed scans yet. <Link to="/scans/new" className="font-semibold text-brand-600">Start a scan →</Link>
                  </p>
                ) : null}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  onClick={() => void generate('scan_summary')}
                  disabled={!scanId || generating !== null}
                >
                  {generating === 'scan_summary' ? 'Analyzing…' : 'Posture summary'} <Sparkles className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void generate('remediation_plan')}
                  disabled={!scanId || generating !== null}
                >
                  {generating === 'remediation_plan' ? 'Planning…' : 'Remediation plan'} <Wand2 className="h-4 w-4" />
                </Button>
              </div>

              {selectedScan ? (
                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <p className="flex justify-between"><span className="text-slate-500">Scan status</span><span className={`rounded-full px-2 py-0.5 font-semibold ${statusStyles[selectedScan.status] ?? ''}`}>{selectedScan.status}</span></p>
                  <p className="mt-1.5 flex justify-between"><span className="text-slate-500">Score</span><span className="font-semibold text-slate-800">{selectedScan.overall_score ?? '—'} {selectedScan.grade ? `(${selectedScan.grade})` : ''}</span></p>
                  <p className="mt-1.5 flex justify-between"><span className="text-slate-500">Finished</span><span className="font-semibold text-slate-800">{relativeTime(selectedScan.finished_at)}</span></p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Analysis history</CardTitle>
              <CardDescription>Previous AI runs for the selected scan.</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingAnalyses ? (
                <p className="text-xs text-slate-500">Loading analyses…</p>
              ) : analyses.length === 0 ? (
                <EmptyState
                  icon={Bot}
                  title="No analyses yet"
                  description="Generate a posture summary or remediation plan to get started."
                />
              ) : (
                <ul className="space-y-2">
                  {analyses.map((analysis) => (
                    <li key={analysis.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(analysis)}
                        className={`w-full rounded-lg border p-3 text-left transition ${
                          selected?.id === analysis.id
                            ? 'border-brand-400 bg-brand-50/60'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="flex items-center justify-between text-xs font-semibold text-slate-900">
                          <span className="capitalize">{(analysis.type ?? '').replace(/_/g, ' ')}</span>
                          <span className="text-[10px] font-medium text-slate-500">{relativeTime(analysis.created_at)}</span>
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {analysis.provider}
                          {analysis.model ? ` · ${analysis.model}` : ''} · {analysis.status}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-brand-600" /> Assistant output
            </CardTitle>
            <CardDescription>
              AI is grounded in verified scan evidence and never invents findings or CVE identifiers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {!selected ? (
              <EmptyState
                icon={Sparkles}
                title="Nothing selected"
                description="Pick a completed scan and generate an analysis to see guidance here."
              />
            ) : selected.status === 'failed' ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                <p className="font-semibold">This analysis could not be generated.</p>
                <p className="mt-1 text-xs">{selected.error ?? 'The AI provider was unavailable. The deterministic scanner results are still valid.'}</p>
              </div>
            ) : (
              <>
                {output?.summary ? (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Security posture summary</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{output.summary}</p>
                  </section>
                ) : null}

                {output?.risk_assessment ? (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risk assessment</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{output.risk_assessment}</p>
                  </section>
                ) : null}

                {output?.finding_insights && output.finding_insights.length > 0 ? (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Finding insights</h3>
                    <ul className="mt-2 space-y-3">
                      {output.finding_insights.map((insight, index) => (
                        <li key={`${insight.title}-${index}`} className="rounded-lg border border-slate-200 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">{insight.title}</p>
                            {insight.severity ? <SeverityBadge severity={insight.severity as Severity} /> : null}
                          </div>
                          {insight.insight ? <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{insight.insight}</p> : null}
                          {insight.next_step ? <p className="mt-1.5 text-xs font-medium text-brand-700">Next: {insight.next_step}</p> : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {output?.recommendations && output.recommendations.length > 0 ? (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recommendations</h3>
                    <ol className="mt-2 space-y-3">
                      {output.recommendations.map((recommendation, index) => (
                        <li key={`${recommendation.title}-${index}`} className="rounded-lg border border-slate-200 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">{recommendation.title}</p>
                            {recommendation.priority ? (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                {recommendation.priority}
                              </span>
                            ) : null}
                          </div>
                          {recommendation.description ? <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{recommendation.description}</p> : null}
                          {recommendation.remediation ? (
                            <p className="mt-2 rounded-md bg-slate-50 p-2 text-xs leading-relaxed text-slate-700">{recommendation.remediation}</p>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}

                {output?.verification_steps && output.verification_steps.length > 0 ? (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Verification steps</h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                      {output.verification_steps.map((step, index) => (
                        <li key={index} className="flex items-start gap-2">
                          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /> {step}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                  Generated {formatDateTime(selected.created_at)} · Provider: {selected.provider}
                  {selected.model ? ` · Model: ${selected.model}` : ''}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
