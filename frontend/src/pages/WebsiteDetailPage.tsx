import { Check, Copy, ExternalLink, Globe, Play, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { scanApi, vulnerabilityApi, websiteApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { ScoreRing } from '../components/ScoreRing'
import { SeverityBadge } from '../components/SeverityBadge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Input, Textarea } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/Tabs'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDate, formatDateTime, statusStyles, titleCase } from '../lib/utils'
import type { Paginated, Scan, VerificationInstructions, Vulnerability, Website, WebsiteDetailResponse } from '../types'

export function WebsiteDetailPage() {
  const { id } = useParams()
  const websiteId = Number(id)
  const navigate = useNavigate()
  const [detail, setDetail] = useState<WebsiteDetailResponse | null>(null)
  const [scans, setScans] = useState<Paginated<Scan> | null>(null)
  const [vulnerabilities, setVulnerabilities] = useState<Paginated<Vulnerability> | null>(null)
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [verifyMethod, setVerifyMethod] = useState<'dns' | 'http_file' | 'meta_tag'>('dns')
  const [verifying, setVerifying] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [website, scanPage, vulnPage] = await Promise.all([
        websiteApi.get(websiteId),
        scanApi.list({ website_id: websiteId, per_page: 10 }),
        vulnerabilityApi.list({ website_id: websiteId, status: 'open', per_page: 10 }),
      ])
      setDetail(website)
      setScans(scanPage)
      setVulnerabilities(vulnPage)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load this website.'))
    } finally {
      setLoading(false)
    }
  }, [websiteId])

  useEffect(() => {
    void load()
  }, [load])

  async function startScan() {
    setScanning(true)
    try {
      const scan = await scanApi.create({ website_id: websiteId })
      toast.success('Scan queued.')
      navigate(`/scans/${scan.id}`)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to start the scan.'))
    } finally {
      setScanning(false)
    }
  }

  async function verify() {
    setVerifying(true)
    try {
      const result = await websiteApi.verify(websiteId, verifyMethod)
      toast[result.result.verified ? 'success' : 'error'](result.result.message)
      if (result.result.verified) await load()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Verification failed.'))
    } finally {
      setVerifying(false)
    }
  }

  async function remove() {
    setDeleting(true)
    try {
      await websiteApi.remove(websiteId)
      toast.success('Website removed.')
      navigate('/websites')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to remove the website.'))
    } finally {
      setDeleting(false)
      setDeleteOpen(false)
    }
  }

  if (loading) return <FullPageSpinner label="Loading website" />
  if (!detail) {
    return <EmptyState title="Website not found" description="It may have been removed." action={<Link to="/websites"><Button>Back to websites</Button></Link>} />
  }

  const website = detail.website
  const instructions: VerificationInstructions | null = detail.verification

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link to="/websites" className="hover:text-brand-600">Websites</Link>
        <span>/</span>
        <span className="text-slate-700">{website.name}</span>
      </div>

      <PageHeader
        title={website.name}
        description={website.domain}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              Edit
            </Button>
            <Button variant="outline" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
            {!website.verified ? (
              <Button variant="secondary" onClick={() => void load()}>
                <RefreshCw className="h-4 w-4" /> Refresh
              </Button>
            ) : null}
            <Button onClick={() => void startScan()} loading={scanning} disabled={!website.verified}>
              <Play className="h-4 w-4" /> Scan now
            </Button>
          </>
        }
      />

      {!website.verified ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Verify ownership to unlock scanning</p>
          <p className="mt-1">Publish one of the records below on your domain, then run verification.</p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <ScoreRing score={website.current_score} grade={website.grade} />
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[website.status] ?? statusStyles.queued}`}>
                  {titleCase(website.status)}
                </span>
                {website.verified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                    <ShieldCheck className="h-3 w-3" /> Ownership verified
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
                    Verification required
                  </span>
                )}
              </div>
              <a
                href={website.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline"
              >
                <Globe className="h-4 w-4" /> {website.url} <ExternalLink className="h-3 w-3" />
              </a>
              <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Open findings</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{website.open_vulnerabilities_count ?? 0}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Scans</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{website.scans_count ?? scans?.meta.total ?? 0}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Last scan</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{website.last_scan_at ? formatDate(website.last_scan_at) : 'Never'}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {scans?.items.slice(0, 4).map((scan) => (
              <Link key={scan.id} to={`/scans/${scan.id}`} className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-sm hover:border-brand-200">
                <div>
                  <p className="font-medium text-slate-800">Scan #{scan.id}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(scan.started_at ?? scan.created_at)}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{scan.overall_score != null ? scan.overall_score.toFixed(0) : '—'}</p>
                  <p className="text-xs capitalize text-slate-500">{scan.status}</p>
                </div>
              </Link>
            ))}
            {!scans || scans.items.length === 0 ? <p className="text-sm text-slate-500">No scans yet.</p> : null}
          </CardContent>
        </Card>
      </div>

      {instructions ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Verify ownership</CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">Choose one method. DNS can take a few minutes to propagate.</p>
            </div>
          </CardHeader>
          <CardContent>
            <Tabs value={verifyMethod} onValueChange={(value) => setVerifyMethod(value as typeof verifyMethod)}>
              <TabsList>
                <TabsTrigger value="dns">DNS TXT</TabsTrigger>
                <TabsTrigger value="http_file">HTTP file</TabsTrigger>
                <TabsTrigger value="meta_tag">HTML meta tag</TabsTrigger>
              </TabsList>
              <TabsContent value="dns" className="space-y-3">
                <CopyRow label="Record type" value={instructions.dns.record_type} />
                <CopyRow label="Record name" value={instructions.dns.record_name} />
                <CopyRow label="Record value" value={instructions.dns.record_value} />
                <p className="text-xs text-slate-500">{instructions.dns.instructions}</p>
              </TabsContent>
              <TabsContent value="http_file" className="space-y-3">
                <CopyRow label="File URL" value={instructions.http_file.url} />
                <CopyRow label="File content" value={instructions.http_file.file_content} />
                <p className="text-xs text-slate-500">{instructions.http_file.instructions}</p>
              </TabsContent>
              <TabsContent value="meta_tag" className="space-y-3">
                <CopyRow label="Meta tag" value={instructions.meta_tag.tag} />
                <p className="text-xs text-slate-500">{instructions.meta_tag.instructions}</p>
              </TabsContent>
            </Tabs>
            <div className="mt-4 flex items-center gap-2">
              <Button onClick={() => void verify()} loading={verifying}>
                <ShieldCheck className="h-4 w-4" /> Verify {verifyMethod === 'dns' ? 'DNS' : verifyMethod === 'http_file' ? 'file' : 'meta tag'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Scans</CardTitle>
            <Link to={`/scans?website_id=${website.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {scans && scans.items.length > 0 ? (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Scan</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.items.map((scan) => (
                    <tr key={scan.id}>
                      <td><Link to={`/scans/${scan.id}`} className="font-medium text-brand-600 hover:underline">#{scan.id}</Link></td>
                      <td className="capitalize">{scan.status}</td>
                      <td className="font-semibold">{scan.overall_score != null ? scan.overall_score.toFixed(1) : '—'}</td>
                      <td className="text-slate-500">{formatDate(scan.started_at ?? scan.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-5"><EmptyState title="No scans" description="Run a scan to populate this website." /></div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Open vulnerabilities</CardTitle>
            <Link to={`/vulnerabilities?website_id=${website.id}`} className="text-xs font-semibold text-brand-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {vulnerabilities && vulnerabilities.items.length > 0 ? (
              vulnerabilities.items.map((vulnerability) => (
                <div key={vulnerability.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 p-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{vulnerability.title}</p>
                    <p className="text-xs capitalize text-slate-500">{vulnerability.category}</p>
                  </div>
                  <SeverityBadge severity={vulnerability.severity} />
                </div>
              ))
            ) : (
              <EmptyState title="No open findings" description="This website is currently clear." />
            )}
          </CardContent>
        </Card>
      </div>

      <EditWebsiteDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        website={website}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this website?"
        description="All scan history and findings for this website will be removed. This cannot be undone."
        confirmLabel="Delete website"
        onConfirm={() => void remove()}
        loading={deleting}
      />
    </div>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success('Copied to clipboard.')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error('Unable to copy. Select the value manually.')
    }
  }

  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <code className="flex-1 break-all rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">{value}</code>
        <Button size="sm" variant="outline" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  )
}

function EditWebsiteDialog({
  open,
  onOpenChange,
  website,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  website: Website
  onSaved: () => void
}) {
  const [name, setName] = useState(website.name)
  const [description, setDescription] = useState(website.description ?? '')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setName(website.name)
    setDescription(website.description ?? '')
  }, [website])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    try {
      await websiteApi.update(website.id, { name, description })
      toast.success('Website updated.')
      onOpenChange(false)
      onSaved()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update the website.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit website</DialogTitle>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div>
            <Label htmlFor="edit-name">Name</Label>
            <Input id="edit-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="edit-description">Description</Label>
            <Textarea id="edit-description" value={description} onChange={(event) => setDescription(event.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={loading}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
