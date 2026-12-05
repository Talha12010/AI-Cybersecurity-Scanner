import { KeyRound, Lock, ShieldCheck, Smartphone, Trash2 } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { profileApi, twoFactorApi } from '../api'
import { apiErrorMessage } from '../api/client'
import { PageHeader } from '../components/PageHeader'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/Dialog'
import { Input, Select } from '../components/ui/Input'
import { Label } from '../components/ui/Label'
import { Switch } from '../components/ui/Switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/Tabs'
import { useAuth } from '../contexts/AuthContext'

const timezones = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
]

const notificationOptions: Array<{ key: string; label: string; description: string }> = [
  { key: 'email_notifications', label: 'Email notifications', description: 'Receive security alerts by email.' },
  { key: 'scan_completed', label: 'Scan completed', description: 'Get notified when a scan finishes.' },
  { key: 'critical_vulnerabilities', label: 'Critical vulnerabilities', description: 'Immediate alert for critical findings.' },
  { key: 'ssl_expiry', label: 'SSL certificate expiry', description: 'Warnings before certificates expire.' },
  { key: 'vulnerability_fixed', label: 'Vulnerability fixed', description: 'Updates when a finding is resolved.' },
]

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage your profile, security and notification preferences." />

      <Tabs defaultValue="profile">
        <TabsList className="flex-wrap">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="danger">Danger zone</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileForm
            initial={{
              name: user?.name ?? '',
              job_title: user?.job_title ?? '',
              phone: user?.phone ?? '',
              timezone: user?.timezone ?? 'UTC',
            }}
            onSaved={() => void refreshUser()}
          />
        </TabsContent>

        <TabsContent value="security">
          <SecuritySettings onChanged={() => void refreshUser()} />
        </TabsContent>

        <TabsContent value="notifications">
          <NotificationPreferences
            initial={user?.notification_preferences ?? {}}
            onSaved={() => void refreshUser()}
          />
        </TabsContent>

        <TabsContent value="danger">
          <DangerZone
            onDeleted={async () => {
              try {
                await logout()
              } catch {
                // Token already invalidated by account deletion.
              }
              navigate('/login', { replace: true })
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ProfileForm({
  initial,
  onSaved,
}: {
  initial: { name: string; job_title: string; phone: string; timezone: string }
  onSaved: () => void
}) {
  const [name, setName] = useState(initial.name)
  const [jobTitle, setJobTitle] = useState(initial.job_title)
  const [phone, setPhone] = useState(initial.phone)
  const [timezone, setTimezone] = useState(initial.timezone || 'UTC')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await profileApi.update({
        name,
        job_title: jobTitle || null,
        phone: phone || null,
        timezone,
      })
      toast.success('Profile updated.')
      onSaved()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update your profile.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile information</CardTitle>
        <CardDescription>This information appears across your workspace.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(event) => void submit(event)} className="max-w-xl space-y-4">
          <div>
            <Label htmlFor="settings-name">Full name</Label>
            <Input id="settings-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="settings-job">Job title</Label>
              <Input id="settings-job" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} placeholder="Security engineer" />
            </div>
            <div>
              <Label htmlFor="settings-phone">Phone</Label>
              <Input id="settings-phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+1 555 0100" />
            </div>
          </div>
          <div>
            <Label htmlFor="settings-timezone">Timezone</Label>
            <Select id="settings-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
              {Array.from(new Set([timezone, ...timezones])).map((zone) => (
                <option key={zone} value={zone}>{zone}</option>
              ))}
            </Select>
          </div>
          <Button type="submit" loading={saving}>Save profile</Button>
        </form>
      </CardContent>
    </Card>
  )
}

function SecuritySettings({ onChanged }: { onChanged: () => void }) {
  const { user } = useAuth()
  const [enrollment, setEnrollment] = useState<{ secret: string; provisioning_uri: string; recovery_codes: string[] } | null>(null)
  const [code, setCode] = useState('')
  const [enabling, setEnabling] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [disableOpen, setDisableOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [dialogBusy, setDialogBusy] = useState(false)

  useEffect(() => {
    if (!user?.two_factor_enabled) {
      setEnrollment(null)
    }
  }, [user?.two_factor_enabled])

  async function enable() {
    setEnabling(true)
    try {
      const data = await twoFactorApi.enable()
      setEnrollment(data)
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to start two-factor setup.'))
    } finally {
      setEnabling(false)
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault()
    setConfirming(true)
    try {
      await twoFactorApi.confirm(code)
      toast.success('Two-factor authentication enabled.')
      setEnrollment(null)
      setCode('')
      onChanged()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Invalid verification code.'))
    } finally {
      setConfirming(false)
    }
  }

  async function fetchRecoveryCodes(event: FormEvent) {
    event.preventDefault()
    setDialogBusy(true)
    try {
      const codes = await twoFactorApi.recoveryCodes(password)
      setRecoveryCodes(codes)
      setPassword('')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to retrieve recovery codes.'))
    } finally {
      setDialogBusy(false)
    }
  }

  async function disable(event: FormEvent) {
    event.preventDefault()
    setDialogBusy(true)
    try {
      await twoFactorApi.disable(password)
      toast.success('Two-factor authentication disabled.')
      setDisableOpen(false)
      setPassword('')
      onChanged()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to disable two-factor authentication.'))
    } finally {
      setDialogBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-4 w-4" /> Two-factor authentication
              </CardTitle>
              <CardDescription>Protect your account with a time-based one-time password.</CardDescription>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${user?.two_factor_enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
              {user?.two_factor_enabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {user?.two_factor_enabled ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => { setRecoveryOpen(true); setRecoveryCodes([]) }}>
                <KeyRound className="h-4 w-4" /> View recovery codes
              </Button>
              <Button variant="outline" onClick={() => setDisableOpen(true)}>
                <Lock className="h-4 w-4" /> Disable 2FA
              </Button>
            </div>
          ) : enrollment ? (
            <div className="grid gap-6 md:grid-cols-[auto_1fr]">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <QRCodeSVG value={enrollment.provisioning_uri} size={160} />
              </div>
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  Scan the QR code with an authenticator app, or enter this secret manually:
                </p>
                <code className="block break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-800">
                  {enrollment.secret}
                </code>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-semibold text-amber-900">Recovery codes — store these somewhere safe</p>
                  <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs text-amber-900">
                    {enrollment.recovery_codes.map((recoveryCode) => (
                      <span key={recoveryCode}>{recoveryCode}</span>
                    ))}
                  </div>
                </div>
                <form onSubmit={(event) => void confirm(event)} className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label htmlFor="two-factor-code">Verification code</Label>
                    <Input
                      id="two-factor-code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      placeholder="123456"
                      inputMode="numeric"
                      maxLength={6}
                      required
                    />
                  </div>
                  <Button type="submit" loading={confirming}>Confirm</Button>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void enable()} loading={enabling}>
                <ShieldCheck className="h-4 w-4" /> Enable two-factor authentication
              </Button>
              <p className="text-xs text-slate-500">You will need an authenticator app such as 1Password or Authy.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <PasswordCard />

      <Dialog open={recoveryOpen} onOpenChange={setRecoveryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recovery codes</DialogTitle>
            <DialogDescription>Confirm your password to view your one-time recovery codes.</DialogDescription>
          </DialogHeader>
          {recoveryCodes.length > 0 ? (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-4 font-mono text-sm text-slate-800">
              {recoveryCodes.map((recoveryCode) => (
                <span key={recoveryCode}>{recoveryCode}</span>
              ))}
            </div>
          ) : (
            <form onSubmit={(event) => void fetchRecoveryCodes(event)} className="space-y-4">
              <div>
                <Label htmlFor="recovery-password">Password</Label>
                <Input
                  id="recovery-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setRecoveryOpen(false)}>Close</Button>
                <Button type="submit" loading={dialogBusy}>Show codes</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={disableOpen} onOpenChange={setDisableOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable two-factor authentication</DialogTitle>
            <DialogDescription>This makes your account less secure. Confirm your password to continue.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void disable(event)} className="space-y-4">
            <div>
              <Label htmlFor="disable-password">Password</Label>
              <Input
                id="disable-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDisableOpen(false)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={dialogBusy}>Disable 2FA</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PasswordCard() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await profileApi.updatePassword({
        current_password: currentPassword,
        password,
        password_confirmation: confirmation,
      })
      toast.success('Password updated. Other sessions were signed out.')
      setCurrentPassword('')
      setPassword('')
      setConfirmation('')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update your password.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lock className="h-4 w-4" /> Change password
        </CardTitle>
        <CardDescription>Use at least 12 characters with a mix of letters, numbers and symbols.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(event) => void submit(event)} className="max-w-md space-y-4">
          <div>
            <Label htmlFor="current-password">Current password</Label>
            <Input id="current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
          </div>
          <Button type="submit" loading={saving}>Update password</Button>
        </form>
      </CardContent>
    </Card>
  )
}

function NotificationPreferences({
  initial,
  onSaved,
}: {
  initial: Record<string, boolean>
  onSaved: () => void
}) {
  const [preferences, setPreferences] = useState<Record<string, boolean>>(() => ({
    email_notifications: true,
    scan_completed: true,
    critical_vulnerabilities: true,
    ssl_expiry: true,
    vulnerability_fixed: true,
    ...initial,
  }))
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      await profileApi.update({ notification_preferences: preferences })
      toast.success('Notification preferences saved.')
      onSaved()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to save preferences.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notification preferences</CardTitle>
        <CardDescription>Choose which security events should reach you.</CardDescription>
      </CardHeader>
      <CardContent className="max-w-2xl space-y-1">
        {notificationOptions.map((option) => (
          <div key={option.key} className="flex items-center justify-between gap-4 border-b border-slate-100 py-3 last:border-0">
            <div>
              <p className="text-sm font-medium text-slate-800">{option.label}</p>
              <p className="text-xs text-slate-500">{option.description}</p>
            </div>
            <Switch
              checked={preferences[option.key] ?? true}
              onCheckedChange={(checked) => setPreferences((current) => ({ ...current, [option.key]: checked }))}
            />
          </div>
        ))}
        <div className="pt-4">
          <Button onClick={() => void save()} loading={saving}>Save preferences</Button>
        </div>
      </CardContent>
    </Card>
  )
}

function DangerZone({ onDeleted }: { onDeleted: () => void }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function remove(event: FormEvent) {
    event.preventDefault()
    setDeleting(true)
    try {
      await profileApi.destroy(password)
      toast.success('Your account has been deleted.')
      onDeleted()
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete your account.'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-red-700">
            <Trash2 className="h-4 w-4" /> Delete account
          </CardTitle>
          <CardDescription>
            Permanently delete your account, websites, scans and findings. This action cannot be undone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="danger" onClick={() => setOpen(true)}>Delete my account</Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              All data associated with your account will be removed. Enter your password to confirm.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void remove(event)} className="space-y-4">
            <div>
              <Label htmlFor="delete-password">Password</Label>
              <Input
                id="delete-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={deleting}>Delete account</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
