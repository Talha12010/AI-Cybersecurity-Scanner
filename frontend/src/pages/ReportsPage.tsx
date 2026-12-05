import { Download, FileText, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { reportApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatBytes, formatDateTime, statusStyles, titleCase } from '../lib/utils'
import type { Paginated, Report } from '../types'

export function ReportsPage() {
  const [data, setData] = useState<Paginated<Report> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pendingDelete, setPendingDelete] = useState<Report | null>(null)
  const [deleting, setDeleting] = useState(false)

  function load(targetPage = page) {
    setLoading(true)
    reportApi
      .list({ page: targetPage, per_page: 15 })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load reports.')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  async function download(report: Report) {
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

  async function remove() {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await reportApi.remove(pendingDelete.id)
      toast.success('Report deleted.')
      setPendingDelete(null)
      load()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete the report.'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Download PDF and CSV exports of your completed scans."
        actions={
          <Link to="/scans">
            <Button variant="outline">
              <FileText className="h-4 w-4" /> Generate from a scan
            </Button>
          </Link>
        }
      />

      <Card>
        {loading ? (
          <FullPageSpinner label="Loading reports" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={FileText}
              title="No reports yet"
              description="Open a completed scan and generate a PDF or CSV report."
              action={<Link to="/scans"><Button>Browse scans</Button></Link>}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Report</th>
                    <th>Website</th>
                    <th>Scan</th>
                    <th>Status</th>
                    <th>Size</th>
                    <th>Generated</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((report) => (
                    <tr key={report.id}>
                      <td className="font-medium uppercase text-slate-900">{report.type}</td>
                      <td>{report.website?.domain ?? '—'}</td>
                      <td>
                        <Link to={`/scans/${report.scan_id}`} className="text-brand-600 hover:underline">
                          #{report.scan_id}
                        </Link>
                      </td>
                      <td>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[report.status] ?? statusStyles.queued}`}>
                          {titleCase(report.status)}
                        </span>
                      </td>
                      <td className="text-slate-500">{formatBytes(report.file_size)}</td>
                      <td className="text-slate-500">{formatDateTime(report.generated_at ?? report.created_at)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="outline" disabled={report.status !== 'completed'} onClick={() => void download(report)}>
                            <Download className="h-4 w-4" /> Download
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setPendingDelete(report)}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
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

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete this report?"
        description="The generated file will be permanently removed."
        confirmLabel="Delete report"
        onConfirm={() => void remove()}
        loading={deleting}
      />
    </div>
  )
}
