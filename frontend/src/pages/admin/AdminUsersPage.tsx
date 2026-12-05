import { Pencil, Search, Trash2, UserCog } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { toast } from 'sonner'
import { adminApi } from '../../api'
import { apiErrorMessage } from '../../api/client'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { Pagination } from '../../components/Pagination'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/Dialog'
import { Input, Select } from '../../components/ui/Input'
import { Label } from '../../components/ui/Label'
import { FullPageSpinner } from '../../components/ui/Spinner'
import { formatDate, titleCase } from '../../lib/utils'
import type { Paginated, User } from '../../types'

const roles = ['super_admin', 'security_analyst', 'customer']

export function AdminUsersPage() {
  const [data, setData] = useState<Paginated<User> | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState<User | null>(null)
  const [pendingDelete, setPendingDelete] = useState<User | null>(null)
  const [deleting, setDeleting] = useState(false)

  function load(targetPage = page) {
    setLoading(true)
    adminApi
      .users({
        page: targetPage,
        per_page: 20,
        search: search || undefined,
        role: role || undefined,
        status: status || undefined,
      })
      .then(setData)
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to load users.')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, role, status])

  function submitSearch(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  async function remove() {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await adminApi.deleteUser(pendingDelete.id)
      toast.success('User deleted.')
      setPendingDelete(null)
      load()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete this user.'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Search, edit roles and suspend accounts across the platform." />

      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 lg:grid-cols-[1fr_auto_auto]">
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by name or email…"
                className="pl-9"
              />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <Select value={role} onChange={(event) => { setPage(1); setRole(event.target.value) }}>
            <option value="">All roles</option>
            {roles.map((item) => (
              <option key={item} value={item}>{titleCase(item)}</option>
            ))}
          </Select>
          <Select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value) }}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </Select>
        </div>

        {loading ? (
          <FullPageSpinner label="Loading users" />
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={UserCog} title="No users found" description="Try a different search or filter." />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>2FA</th>
                    <th>Joined</th>
                    <th>Last login</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                            {user.initials}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900">{user.name}</p>
                            <p className="text-xs text-slate-500">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-slate-600">{titleCase(user.roles?.[0] ?? user.role ?? '—')}</td>
                      <td>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${user.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                          {titleCase(user.status)}
                        </span>
                      </td>
                      <td>
                        <span className={`text-xs font-medium ${user.two_factor_enabled ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {user.two_factor_enabled ? 'On' : 'Off'}
                        </span>
                      </td>
                      <td className="text-slate-500">{formatDate(user.created_at)}</td>
                      <td className="text-slate-500">{user.last_login_at ? formatDate(user.last_login_at) : '—'}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setEditing(user)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setPendingDelete(user)}>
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

      <EditUserDialog
        user={editing}
        onClose={() => setEditing(null)}
        onSaved={(updated) => {
          setEditing(null)
          setData((current) =>
            current
              ? { ...current, items: current.items.map((item) => (item.id === updated.id ? updated : item)) }
              : current,
          )
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={`Delete ${pendingDelete?.name ?? 'this user'}?`}
        description="Their tokens are revoked and the account is removed. This cannot be undone."
        confirmLabel="Delete user"
        onConfirm={() => void remove()}
        loading={deleting}
      />
    </div>
  )
}

function EditUserDialog({
  user,
  onClose,
  onSaved,
}: {
  user: User | null
  onClose: () => void
  onSaved: (user: User) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('customer')
  const [status, setStatus] = useState('active')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    setName(user.name)
    setEmail(user.email)
    setRole(user.roles?.[0] ?? 'customer')
    setStatus(user.status === 'suspended' ? 'suspended' : 'active')
    setPassword('')
    setError('')
  }, [user])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user) return
    setError('')
    setSaving(true)
    try {
      const updated = await adminApi.updateUser(user.id, {
        name,
        email,
        role,
        status,
        ...(password ? { password } : {}),
      })
      toast.success('User updated.')
      onSaved(updated)
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Unable to update this user.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>Update account details, role and access status.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div>
            <Label htmlFor="admin-user-name">Name</Label>
            <Input id="admin-user-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="admin-user-email">Email</Label>
            <Input id="admin-user-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="admin-user-role">Role</Label>
              <Select id="admin-user-role" value={role} onChange={(event) => setRole(event.target.value)}>
                {roles.map((item) => (
                  <option key={item} value={item}>{titleCase(item)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="admin-user-status">Status</Label>
              <Select id="admin-user-status" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="admin-user-password">Reset password (optional)</Label>
            <Input
              id="admin-user-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Leave blank to keep the current password"
            />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" loading={saving}>Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
