import { Plus, Trash2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { toast } from 'sonner'
import { teamApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Input, Select } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { FullPageSpinner } from '../components/ui/Spinner'
import { formatDate, titleCase } from '../lib/utils'
import type { TeamMember, TeamResponse, TeamRole } from '../types'

const roles: TeamRole[] = ['admin', 'member', 'viewer']

export function TeamPage() {
  const [data, setData] = useState<TeamResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<TeamMember | null>(null)
  const [removing, setRemoving] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)

  function load() {
    setLoading(true)
    teamApi
      .list()
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load your team.')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  async function changeRole(member: TeamMember, role: string) {
    setBusyId(member.id)
    try {
      const updated = await teamApi.update(member.id, role)
      setData((current) =>
        current
          ? { ...current, members: current.members.map((item) => (item.id === updated.id ? updated : item)) }
          : current,
      )
      toast.success('Role updated.')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update the member.'))
    } finally {
      setBusyId(null)
    }
  }

  async function remove() {
    if (!pendingRemove) return
    setRemoving(true)
    try {
      await teamApi.remove(pendingRemove.id)
      toast.success('Team member removed.')
      setPendingRemove(null)
      load()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to remove the member.'))
    } finally {
      setRemoving(false)
    }
  }

  const limit = data?.limit

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description="Invite colleagues to view findings and collaborate on remediation."
        actions={
          <Button onClick={() => setInviteOpen(true)} disabled={limit ? !limit.allowed : false}>
            <Plus className="h-4 w-4" /> Invite member
          </Button>
        }
      />

      {limit && !limit.allowed ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {limit.message}
        </div>
      ) : null}

      <Card>
        {loading ? (
          <FullPageSpinner label="Loading team" />
        ) : !data || data.members.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Users}
              title="No team members yet"
              description="Invite an existing Sentinel user by email to collaborate on security work."
              action={<Button onClick={() => setInviteOpen(true)}>Invite a teammate</Button>}
            />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <p className="text-sm font-semibold text-slate-900">Members</p>
              <p className="text-xs text-slate-500">
                {limit?.used ?? data.members.length} of {limit?.limit ?? '—'} seats used
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Added</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                            {member.user?.initials ?? '?'}
                          </span>
                          <span className="font-medium text-slate-900">{member.user?.name ?? member.invited_email ?? '—'}</span>
                        </div>
                      </td>
                      <td className="text-slate-500">{member.user?.email ?? member.invited_email ?? '—'}</td>
                      <td>
                        <Select
                          className="w-32"
                          value={member.role}
                          disabled={busyId === member.id}
                          onChange={(event) => void changeRole(member, event.target.value)}
                        >
                          {roles.map((role) => (
                            <option key={role} value={role}>{titleCase(role)}</option>
                          ))}
                        </Select>
                      </td>
                      <td className="text-slate-500">{formatDate(member.accepted_at ?? member.created_at)}</td>
                      <td className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => setPendingRemove(member)}>
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {data && data.memberships.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Teams you belong to</CardTitle>
            <CardDescription>Workspaces where you have been granted access.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.memberships.map((membership) => (
              <div key={membership.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-slate-900">{membership.owner?.name ?? 'Team workspace'}</p>
                  <p className="text-xs text-slate-500">{membership.owner?.email}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {titleCase(membership.role)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvited={() => {
          setInviteOpen(false)
          load()
        }}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        onOpenChange={(open) => !open && setPendingRemove(null)}
        title="Remove team member?"
        description="They will immediately lose access to your websites, scans and findings."
        confirmLabel="Remove member"
        onConfirm={() => void remove()}
        loading={removing}
      />
    </div>
  )
}

function InviteDialog({
  open,
  onOpenChange,
  onInvited,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onInvited: () => void
}) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<TeamRole>('member')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      setEmail('')
      setRole('member')
      setError('')
    }
  }, [open])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await teamApi.add({ email: email.trim(), role })
      toast.success('Team member added.')
      onInvited()
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Unable to add this team member.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a team member</DialogTitle>
          <DialogDescription>
            The person must already have a Sentinel account. They will receive a notification with access details.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div>
            <Label htmlFor="team-email">Email address</Label>
            <Input
              id="team-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="colleague@company.com"
            />
          </div>
          <div>
            <Label htmlFor="team-role">Role</Label>
            <Select id="team-role" value={role} onChange={(event) => setRole(event.target.value as TeamRole)}>
              {roles.map((item) => (
                <option key={item} value={item}>{titleCase(item)}</option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-slate-500">
              Admins can manage websites and scans. Members can run scans. Viewers have read-only access.
            </p>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancel</Button>
            <Button type="submit" loading={loading}>Add member</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
