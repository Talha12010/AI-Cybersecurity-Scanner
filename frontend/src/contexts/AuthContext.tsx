import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { authApi } from '../api'
import { tokenStore } from '../api/client'
import type { AuthResult, LoginResult, User } from '../types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  login: (email: string, password: string) => Promise<{ twoFactorRequired: boolean; challengeToken?: string }>
  completeTwoFactor: (challengeToken: string, code: string) => Promise<void>
  register: (payload: {
    name: string
    email: string
    password: string
    password_confirmation: string
    job_title?: string
    accept_terms: boolean
  }) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function applyAuth(result: AuthResult): User {
  tokenStore.set(result.token)
  return result.user
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function bootstrap() {
      if (!tokenStore.get()) {
        setLoading(false)
        return
      }
      try {
        const current = await authApi.me()
        if (!cancelled) setUser(current)
      } catch {
        tokenStore.clear()
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void bootstrap()
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const result: LoginResult = await authApi.login({ email, password, device_name: 'web' })
    if ('two_factor_required' in result) {
      return { twoFactorRequired: true, challengeToken: result.challenge_token }
    }
    setUser(applyAuth(result))
    return { twoFactorRequired: false }
  }, [])

  const completeTwoFactor = useCallback(async (challengeToken: string, code: string) => {
    const result = await authApi.twoFactorChallenge({ challenge_token: challengeToken, code })
    setUser(applyAuth(result))
  }, [])

  const register = useCallback(
    async (payload: {
      name: string
      email: string
      password: string
      password_confirmation: string
      job_title?: string
      accept_terms: boolean
    }) => {
      const result = await authApi.register({ ...payload, device_name: 'web' })
      setUser(applyAuth(result))
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      tokenStore.clear()
      setUser(null)
    }
  }, [])

  const refreshUser = useCallback(async () => {
    const current = await authApi.me()
    setUser(current)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: user !== null,
      isAdmin: user?.roles?.includes('super_admin') ?? false,
      login,
      completeTwoFactor,
      register,
      logout,
      refreshUser,
    }),
    [user, loading, login, completeTwoFactor, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
