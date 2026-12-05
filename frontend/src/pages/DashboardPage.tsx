import { AlertTriangle, ArrowRight, Globe, ScanLine, ShieldAlert, ShieldCheck, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { authApi, dashboardApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { ScoreRing } from '../components/ScoreRing'
import { SeverityBadge } from '../components/SeverityBadge'
import { StatCard } from '../components/StatCard'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Progress } from '../components/ui/Progress'
import { FullPageSpinner } from '../components/ui/Spinner'
import { useAuth } from '../contexts/AuthContext'
import { formatDateTime, percent, relativeTime, statusStyles, titleCase } from '../lib/utils'
import type { DashboardData } from '../types'

const severityColors: Record<string, string> = {
  critical: '#dc2626',
  high: '#ea580c',
  medium: '#d97706',
  low: '#2563eb',
  info: '#64748b',
}

export function DashboardPage() {
  const { user, refreshUser } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    dashboardApi
      .get()
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load the dashboard.')))
      .finally(() => setLoading(false))
  }, [])

  async function resendVerification() {
    setResending(true)
    try {
      await authApi.resendVerification()
      toast.success('Verification email sent.')
      await refreshUser()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to send the verification email.'))
    } finally {
      setResending(false)
    }
  }

  if (loading) return <FullPageSpinner label="Loading your security posture" />
  if (!data) {
    return <EmptyState title="Dashboard unavailable" description="Refresh the page to try again." />
  }

  const severityData = Object.entries(data.severity_counts)
    .filter(([, count]) => count > 0)
    .map(([name, value]) => ({ name, value }))
  const hasSeverity = severityData.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security dashboard"
        description="Your attack surface, latest scans and highest-priority risks."
        actions={
          <Link to="/websites">
            <Button>
              <ScanLine className="h-4 w-4" /> Run a scan
            </Button>
          </Link>
        }
      />

      {user && !user.email_verified ? (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Verify your email address to unlock website management and scanning.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void resendVerification()} loading={resending}>
            Resend verification
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Websites" value={data.stats.websites} hint={`${data.stats.verified_websites} verified`} icon={Globe} />
        <StatCard
          label="Average score"
          value={data.stats.average_score !== null ? data.stats.average_score.toFixed(1) : '—'}
          hint="Across monitored websites"
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard label="Scans this month" value={data.stats.scans_this_month} hint="Manual and scheduled" icon={ScanLine} />
        <StatCard
          label="Open vulnerabilities"
          value={data.stats.open_vulnerabilities}
          hint={`${data.stats.critical_vulnerabilities} critical · ${data.stats.high_vulnerabilities} high`}
          icon={ShieldAlert}
          tone={data.stats.critical_vulnerabilities > 0 ? 'red' : 'amber'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Score trend</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">Recent completed scans across your websites.</p>
            </div>
          </CardHeader>
          <CardContent>
            {data.score_trend.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.score_trend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                      formatter={(value) => [`${value ?? '—'}/100`, 'Score']}
                    />
                    <Area type="monotone" dataKey="score" stroke="#4f46e5" strokeWidth={2} fill="url(#scoreGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={ScanLine}
                title="No scan history yet"
                description="Run your first scan to start tracking your security score."
                action={
                  <Link to="/websites">
                    <Button size="sm">Add a website</Button>
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Open findings by severity</CardTitle>
          </CardHeader>
          <CardContent>
            {hasSeverity ? (
              <div className="space-y-4">
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={severityData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={2}>
                        {severityData.map((entry) => (
                          <Cell key={entry.name} fill={severityColors[entry.name] ?? '#94a3b8'} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {Object.entries(data.severity_counts).map(([severity, count]) => (
                    <div key={severity} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: severityColors[severity] }} />
                        <span className="capitalize text-slate-600">{severity}</span>
                      </span>
                      <span className="font-semibold text-slate-900">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState icon={ShieldCheck} title="No open findings" description="Your monitored sites have no open vulnerabilities." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent scans</CardTitle>
            <Link to="/scans" className="text-xs font-semibold text-brand-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.recent_scans.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Website</th>
                      <th>Status</th>
                      <th>Score</th>
                      <th>Started</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_scans.map((scan) => (
                      <tr key={scan.id}>
                        <td>
                          <Link to={`/websites/${scan.website_id}`} className="font-medium text-slate-900 hover:text-brand-600">
                            {scan.website?.domain ?? `Scan #${scan.id}`}
                          </Link>
                        </td>
                        <td>
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[scan.status] ?? statusStyles.queued}`}>
                            {titleCase(scan.status)}
                          </span>
                        </td>
                        <td className="font-semibold">{scan.overall_score != null ? scan.overall_score.toFixed(1) : '—'}</td>
                        <td className="text-slate-500">{formatDateTime(scan.started_at ?? scan.created_at)}</td>
                        <td className="text-right">
                          <Link to={`/scans/${scan.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
                            Details
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-5">
                <EmptyState icon={ScanLine} title="No scans yet" description="Add a website and run your first scan." />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>High-risk findings</CardTitle>
            <Link to="/vulnerabilities?severity=critical" className="text-xs font-semibold text-brand-600 hover:underline">
              Review
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.high_risk_vulnerabilities.length > 0 ? (
              data.high_risk_vulnerabilities.map((vulnerability) => (
                <Link
                  key={vulnerability.id}
                  to={`/vulnerabilities?severity=${vulnerability.severity}`}
                  className="block rounded-lg border border-slate-100 p-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-sm font-medium text-slate-800">{vulnerability.title}</p>
                    <SeverityBadge severity={vulnerability.severity} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {vulnerability.website?.domain} · {relativeTime(vulnerability.last_detected_at)}
                  </p>
                </Link>
              ))
            ) : (
              <EmptyState icon={ShieldCheck} title="Nothing urgent" description="No critical or high findings are open." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Plan usage</CardTitle>
            <Link to="/subscription" className="text-xs font-semibold text-brand-600 hover:underline">
              Manage plan
            </Link>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {[
              ['Websites', data.usage.websites],
              ['Scans this month', data.usage.scans_this_month],
              ['Scheduled scans', data.usage.scheduled_scans],
              ['Team members', data.usage.team_members],
            ].map(([label, usage]) => {
              const item = usage as { used: number; limit: number }
              return (
                <div key={label as string}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">{label as string}</span>
                    <span className="text-slate-500">
                      {item.used} / {Number.isFinite(item.limit) ? item.limit : '∞'}
                    </span>
                  </div>
                  <Progress value={percent(item.used, item.limit)} tone={percent(item.used, item.limit) >= 90 ? 'red' : 'brand'} />
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Current plan</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-bold text-slate-900">{data.plan.name}</p>
                <p className="text-xs text-slate-500">
                  {Number(data.plan.price_monthly) > 0 ? `$${data.plan.price_monthly}/month` : 'Free forever'}
                </p>
              </div>
              <ScoreRing score={data.stats.average_score} grade={data.top_websites[0]?.grade ?? '—'} size={84} />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              {data.allowed_modules.length} scanning modules available. Upgrade for more websites, scans and AI remediation.
            </p>
            <Link to="/subscription" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
              Compare plans <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {data.top_websites.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Websites needing attention</CardTitle>
            <Link to="/websites" className="text-xs font-semibold text-brand-600 hover:underline">
              All websites
            </Link>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.top_websites.map((website) => (
              <Link
                key={website.id}
                to={`/websites/${website.id}`}
                className="flex items-center justify-between rounded-lg border border-slate-100 p-3 transition hover:border-brand-200"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{website.name}</p>
                  <p className="text-xs text-slate-500">{website.domain}</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-slate-900">{website.current_score?.toFixed(0) ?? '—'}</p>
                  <p className="text-xs text-red-600">{website.open_vulnerabilities_count ?? 0} open</p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
