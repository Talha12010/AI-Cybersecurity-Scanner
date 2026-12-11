import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { apiErrorMessage } from '../../api/client'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Label } from '../../components/ui/Label'
import { useAuth } from '../../contexts/AuthContext'
import { AuthShell } from './AuthShell'

export function LoginPage() {
  const { login, completeTwoFactor } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [challengeToken, setChallengeToken] = useState<string | null>(null)
  const [code, setCode] = useState('')

  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const verified = params.get('verified')
    if (verified === '1') toast.success('Email verified. You can sign in now.')
    if (verified === '0') toast.error('The verification link is invalid or expired.')
  }, [location.search])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const result = await login(email, password)
      if (result.twoFactorRequired && result.challengeToken) {
        setChallengeToken(result.challengeToken)
        toast.info('Enter the code from your authenticator app.')
      } else {
        toast.success('Signed in successfully.')
        navigate(from, { replace: true })
      }
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Unable to sign in.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleTwoFactor(event: FormEvent) {
    event.preventDefault()
    if (!challengeToken) return
    setError('')
    setLoading(true)
    try {
      await completeTwoFactor(challengeToken, code)
      toast.success('Signed in successfully.')
      navigate(from, { replace: true })
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Invalid authentication code.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title={challengeToken ? 'Two-factor verification' : 'Sign in to Sentinel AI'}
      description={
        challengeToken
          ? 'Enter the 6-digit code from your authenticator app, or a recovery code.'
          : 'Monitor your websites, scans and security posture from one place.'
      }
      footer={
        challengeToken ? (
          <button
            type="button"
            className="font-semibold text-brand-600 hover:underline"
            onClick={() => {
              setChallengeToken(null)
              setCode('')
              setError('')
            }}
          >
            Back to sign in
          </button>
        ) : (
          <>
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:underline">
              Create one
            </Link>
          </>
        )
      }
    >
      {challengeToken ? (
        <form onSubmit={handleTwoFactor} className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-800">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            Two-factor authentication is enabled for this account.
          </div>
          <div>
            <Label htmlFor="code">Authentication code</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              required
              autoFocus
              className="text-center text-lg tracking-[0.4em]"
            />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button type="submit" className="w-full" loading={loading}>
            <KeyRound className="h-4 w-4" /> Verify and continue
          </Button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">Work email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                className="pl-9"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link to="/forgot-password" className="mb-1.5 text-xs font-medium text-brand-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••••"
                className="pl-9 pr-10"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button type="submit" className="w-full" loading={loading}>
            Sign in
          </Button>
          <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500">
            <p className="font-semibold text-slate-700">Demo accounts</p>
            <p className="mt-1">admin@sentinel.ai · analyst@sentinel.ai · customer@sentinel.ai</p>
            <p>Password: Password123!</p>
          </div>
        </form>
      )}
    </AuthShell>
  )
}
