import { Link } from 'react-router-dom'
import { Activity, Globe, ScanLine, Server, ShieldAlert, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { SeverityBadge } from '../../components/SeverityBadge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { formatDate, relativeTime, scoreTone, statusStyles, titleCase } from '../../lib/utils'
import type { AdminStats, Severity } from '../../types'

const severities: Severity[] = ['critical', 'high', 'medium', 'low', 'info']

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminApi
      .stats()
      .then(setStats)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load platform statistics.')))
      .finally(() => setLoading(false))
  }, [])

  if (loading || !stats) {
    return <FullPageSpinner label="Loading platform overview" />
  }

  const maxSeverity = Math.max(1, ...severities.map((severity) => stats.vulnerabilities[severity]))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform overview"
        description="Operational health and usage across every Sentinel AI workspace."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={stats.users.total} icon={Users} hint={`${stats.users.new_last_30_days} new in 30 days`} />
        <StatCard label="Websites" value={stats.websites.total} icon={Globe} hint={`${stats.websites.verified} verified`} />
        <StatCard label="Scans" value={stats.scans.total} icon={ScanLine} hint={`${stats.scans.today} today`} />
        <StatCard label="Open findings" value={stats.vulnerabilities.open} icon={ShieldAlert} hint={`${stats.vulnerabilities.critical} critical`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Platform health</CardTitle>
            <CardDescription>Scanner, queue and scoring status.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <span className="flex items-center gap-2 text-sm text-slate-700"><Server className="h-4 w-4" /> Scanner service</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${stats.system.scanner === 'ok' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                {stats.system.scanner === 'ok' ? 'Online' : 'Unavailable'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <span className="flex items-center gap-2 text-sm text-slate-700"><Activity className="h-4 w-4" /> Queued jobs</span>
              <span className="text-sm font-semibold text-slate-900">{stats.system.queue_jobs}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <span className="text-sm text-slate-700">Failed jobs</span>
              <span className={`text-sm font-semibold ${stats.system.failed_jobs > 0 ? 'text-red-600' : 'text-slate-900'}`}>{stats.system.failed_jobs}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <span className="text-sm text-slate-700">Average security score</span>
              <span className={`text-sm font-bold ${scoreTone(stats.average_security_score)}`}>{stats.average_security_score}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <span className="text-sm text-slate-700">Monthly recurring revenue</span>
              <span className="text-sm font-semibold text-slate-900">
                {new Intl.NumberFormat('en-US', { style: 'currency', currency: stats.revenue.currency }).format(stats.revenue.monthly_recurring)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Open findings by severity</CardTitle>
            <CardDescription>Across all customer websites.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {severities.map((severity) => (
              <div key={severity}>
                <div className="flex items-center justify-between text-xs">
                  <SeverityBadge severity={severity} />
                  <span className="font-semibold text-slate-700">{stats.vulnerabilities[severity]}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand-500"
                    style={{ width: `${(stats.vulnerabilities[severity] / maxSeverity) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Newest users</CardTitle>
            <CardDescription>Recently registered accounts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {stats.recent_users.length === 0 ? (
              <p className="text-sm text-slate-500">No users yet.</p>
            ) : (
              stats.recent_users.map((user) => (
                <div key={user.id} className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                    {user.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{user.name}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                  </div>
                  <span className="text-xs text-slate-400">{formatDate(user.created_at)}</span>
                </div>
              ))
            )}
            <Link to="/admin/users" className="inline-block text-xs font-semibold text-brand-600 hover:underline">
              Manage users →
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent scans</CardTitle>
          <CardDescription>The latest activity across the platform.</CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Scan</th>
                <th>Website</th>
                <th>Status</th>
                <th>Score</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {stats.recent_scans.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-sm text-slate-500">No scans yet.</td></tr>
              ) : (
                stats.recent_scans.map((scan) => (
                  <tr key={scan.id}>
                    <td>
                      <Link to={`/scans/${scan.id}`} className="font-medium text-brand-600 hover:underline">#{scan.id}</Link>
                    </td>
                    <td>{scan.website?.domain ?? '—'}</td>
                    <td>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[scan.status] ?? statusStyles.queued}`}>
                        {titleCase(scan.status)}
                      </span>
                    </td>
                    <td className={`font-semibold ${scoreTone(scan.overall_score)}`}>{scan.overall_score ?? '—'}</td>
                    <td className="text-slate-500">{relativeTime(scan.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
