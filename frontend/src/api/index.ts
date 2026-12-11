import { api, unwrap } from './client'
import type {
  AdminPlan,
  AdminScan,
  AdminStats,
  AiAnalysis,
  ApiEnvelope,
  AuditLog,
  AuthResult,
  DashboardData,
  Finding,
  LoginResult,
  NotificationItem,
  Paginated,
  Report,
  Scan,
  ScanDetail,
  Severity,
  ScannerModule,
  ScheduledScan,
  SubscriptionPlan,
  SubscriptionSummary,
  TeamMember,
  TeamResponse,
  User,
  VerificationInstructions,
  Vulnerability,
  VulnerabilityStatus,
  Website,
  WebsiteDetailResponse,
} from '../types'

type Query = Record<string, string | number | boolean | undefined>

export const authApi = {
  async register(payload: {
    name: string
    email: string
    password: string
    password_confirmation: string
    job_title?: string
    accept_terms: boolean
    device_name?: string
  }): Promise<AuthResult> {
    return unwrap(await api.post<ApiEnvelope<AuthResult>>('/auth/register', payload))
  },
  async login(payload: { email: string; password: string; device_name?: string }): Promise<LoginResult> {
    return unwrap(await api.post<ApiEnvelope<LoginResult>>('/auth/login', payload))
  },
  async twoFactorChallenge(payload: { challenge_token: string; code: string }): Promise<AuthResult> {
    return unwrap(await api.post<ApiEnvelope<AuthResult>>('/auth/two-factor/challenge', payload))
  },
  async me(): Promise<User> {
    return unwrap(await api.get<ApiEnvelope<User>>('/auth/me'))
  },
  async logout(): Promise<void> {
    await api.post('/auth/logout')
  },
  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email })
  },
  async resetPassword(payload: {
    email: string
    token: string
    password: string
    password_confirmation: string
  }): Promise<void> {
    await api.post('/auth/reset-password', payload)
  },
  async resendVerification(): Promise<void> {
    await api.post('/auth/email/verification-notification')
  },
}

export const profileApi = {
  async update(payload: {
    name?: string
    job_title?: string | null
    phone?: string | null
    timezone?: string | null
    avatar_url?: string | null
    notification_preferences?: Record<string, boolean>
  }): Promise<User> {
    return unwrap(await api.put<ApiEnvelope<User>>('/profile', payload))
  },
  async updatePassword(payload: {
    current_password: string
    password: string
    password_confirmation: string
  }): Promise<void> {
    await api.put('/profile/password', payload)
  },
  async destroy(password: string): Promise<void> {
    await api.delete('/profile', { data: { password } })
  },
}

export const dashboardApi = {
  async get(): Promise<DashboardData> {
    return unwrap(await api.get<ApiEnvelope<DashboardData>>('/dashboard'))
  },
}

export const websiteApi = {
  async list(params?: Query): Promise<Paginated<Website>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<Website>>>('/websites', { params }))
  },
  async get(id: number): Promise<WebsiteDetailResponse> {
    return unwrap(await api.get<ApiEnvelope<WebsiteDetailResponse>>(`/websites/${id}`))
  },
  async create(payload: {
    name: string
    url: string
    description?: string
    authorization_confirmed: boolean
  }): Promise<{ website: Website; verification: VerificationInstructions }> {
    return unwrap(await api.post<ApiEnvelope<{ website: Website; verification: VerificationInstructions }>>('/websites', payload))
  },
  async update(id: number, payload: { name?: string; description?: string }): Promise<Website> {
    return unwrap(await api.patch<ApiEnvelope<Website>>(`/websites/${id}`, payload))
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/websites/${id}`)
  },
  async verification(id: number): Promise<{
    website: Website
    verified: boolean
    verification: VerificationInstructions
    attempts: Array<Record<string, unknown>>
  }> {
    return unwrap(await api.get(`/websites/${id}/verification`))
  },
  async verify(id: number, method: 'dns' | 'http_file' | 'meta_tag'): Promise<{
    result: { verified: boolean; message: string }
    website: Website
  }> {
    return unwrap(await api.post(`/websites/${id}/verify`, { method }))
  },
  async analytics(id: number): Promise<{
    website: Website
    score_history: Array<{ scan_id: number; score: number | null; grade: string | null; date: string | null; severity_counts: Record<string, number> }>
    category_counts: Record<string, number>
    open_vulnerabilities: Vulnerability[]
  }> {
    return unwrap(await api.get(`/websites/${id}/analytics`))
  },
}

export const scanApi = {
  async list(params?: Query): Promise<Paginated<Scan>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<Scan>>>('/scans', { params }))
  },
  async get(id: number): Promise<ScanDetail> {
    return unwrap(await api.get<ApiEnvelope<ScanDetail>>(`/scans/${id}`))
  },
  async create(payload: { website_id: number; modules?: string[] }): Promise<Scan> {
    return unwrap(await api.post<ApiEnvelope<Scan>>('/scans', payload))
  },
  async status(id: number): Promise<Scan> {
    return unwrap(await api.get<ApiEnvelope<Scan>>(`/scans/${id}/status`))
  },
  async cancel(id: number): Promise<Scan> {
    return unwrap(await api.post<ApiEnvelope<Scan>>(`/scans/${id}/cancel`))
  },
  async pause(id: number): Promise<Scan> {
    return unwrap(await api.post<ApiEnvelope<Scan>>(`/scans/${id}/pause`))
  },
  async resume(id: number): Promise<Scan> {
    return unwrap(await api.post<ApiEnvelope<Scan>>(`/scans/${id}/resume`))
  },
  async retry(id: number): Promise<Scan> {
    return unwrap(await api.post<ApiEnvelope<Scan>>(`/scans/${id}/retry`))
  },
  async findings(id: number, params?: Query): Promise<Paginated<Finding>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<Finding>>>(`/scans/${id}/findings`, { params }))
  },
  async analyze(id: number, type?: string): Promise<AiAnalysis> {
    return unwrap(await api.post<ApiEnvelope<AiAnalysis>>(`/scans/${id}/ai-analysis`, { type }))
  },
  async analyses(id: number): Promise<AiAnalysis[]> {
    return unwrap(await api.get<ApiEnvelope<AiAnalysis[]>>(`/scans/${id}/ai-analyses`))
  },
}

export const vulnerabilityApi = {
  async list(params?: Query): Promise<Paginated<Vulnerability>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<Vulnerability>>>('/vulnerabilities', { params }))
  },
  async get(id: number): Promise<Vulnerability> {
    return unwrap(await api.get<ApiEnvelope<Vulnerability>>(`/vulnerabilities/${id}`))
  },
  async create(
    websiteId: number,
    payload: {
      title: string
      category: string
      severity: Severity
      description: string
      impact?: string
      affected_url?: string
      remediation?: string
      references?: string[]
      cve_id?: string
      cvss_score?: number
      notes?: string
    },
  ): Promise<Vulnerability> {
    return unwrap(
      await api.post<ApiEnvelope<Vulnerability>>(`/websites/${websiteId}/vulnerabilities`, payload),
    )
  },
  async update(
    id: number,
    payload: { status: VulnerabilityStatus; notes?: string; assigned_to?: number | null },
  ): Promise<Vulnerability> {
    return unwrap(await api.patch<ApiEnvelope<Vulnerability>>(`/vulnerabilities/${id}`, payload))
  },
  async analyze(id: number): Promise<AiAnalysis> {
    return unwrap(await api.post<ApiEnvelope<AiAnalysis>>(`/vulnerabilities/${id}/ai-analysis`))
  },
  async analyses(id: number): Promise<AiAnalysis[]> {
    return unwrap(await api.get<ApiEnvelope<AiAnalysis[]>>(`/vulnerabilities/${id}/ai-analyses`))
  },
}

export const reportApi = {
  async list(params?: Query): Promise<Paginated<Report>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<Report>>>('/reports', { params }))
  },
  async create(scanId: number, format: 'pdf' | 'csv'): Promise<Report> {
    return unwrap(await api.post<ApiEnvelope<Report>>(`/scans/${scanId}/reports`, { format }))
  },
  async download(id: number): Promise<Blob> {
    const response = await api.get(`/reports/${id}/download`, { responseType: 'blob' })
    return response.data as Blob
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/reports/${id}`)
  },
}

export const scheduledScanApi = {
  async list(params?: Query): Promise<Paginated<ScheduledScan>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<ScheduledScan>>>('/scheduled-scans', { params }))
  },
  async create(payload: {
    website_id: number
    frequency: string
    modules?: string[]
    timezone?: string
    is_active?: boolean
  }): Promise<ScheduledScan> {
    return unwrap(await api.post<ApiEnvelope<ScheduledScan>>('/scheduled-scans', payload))
  },
  async update(
    id: number,
    payload: { frequency?: string; modules?: string[]; timezone?: string; is_active?: boolean },
  ): Promise<ScheduledScan> {
    return unwrap(await api.patch<ApiEnvelope<ScheduledScan>>(`/scheduled-scans/${id}`, payload))
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/scheduled-scans/${id}`)
  },
  async runNow(id: number): Promise<Scan> {
    return unwrap(await api.post<ApiEnvelope<Scan>>(`/scheduled-scans/${id}/run`))
  },
}

export const subscriptionApi = {
  async plans(): Promise<SubscriptionPlan[]> {
    return unwrap(await api.get<ApiEnvelope<SubscriptionPlan[]>>('/plans'))
  },
  async summary(): Promise<SubscriptionSummary> {
    return unwrap(await api.get<ApiEnvelope<SubscriptionSummary>>('/subscription'))
  },
  async change(planSlug: string): Promise<SubscriptionSummary> {
    return unwrap(await api.post<ApiEnvelope<SubscriptionSummary>>('/subscription/change', { plan_slug: planSlug }))
  },
  async cancel(): Promise<SubscriptionSummary> {
    return unwrap(await api.post<ApiEnvelope<SubscriptionSummary>>('/subscription/cancel'))
  },
}

export const teamApi = {
  async list(): Promise<TeamResponse> {
    return unwrap(await api.get<ApiEnvelope<TeamResponse>>('/team'))
  },
  async add(payload: { email: string; role: string }): Promise<TeamMember> {
    return unwrap(await api.post<ApiEnvelope<TeamMember>>('/team', payload))
  },
  async update(id: number, role: string): Promise<TeamMember> {
    return unwrap(await api.patch<ApiEnvelope<TeamMember>>(`/team/${id}`, { role }))
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/team/${id}`)
  },
}

export const notificationApi = {
  async list(params?: Query): Promise<Paginated<NotificationItem>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<NotificationItem>>>('/notifications', { params }))
  },
  async unreadCount(): Promise<number> {
    const data = unwrap(await api.get<ApiEnvelope<{ count: number }>>('/notifications/unread-count'))
    return data.count
  },
  async markRead(id: string): Promise<void> {
    await api.post(`/notifications/${id}/read`)
  },
  async markAllRead(): Promise<void> {
    await api.post('/notifications/read-all')
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/notifications/${id}`)
  },
  async clearRead(): Promise<void> {
    await api.delete('/notifications/clear-read')
  },
}

export const adminApi = {
  async stats(): Promise<AdminStats> {
    return unwrap(await api.get<ApiEnvelope<AdminStats>>('/admin/stats'))
  },
  async users(params?: Query): Promise<Paginated<User>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<User>>>('/admin/users', { params }))
  },
  async user(id: number): Promise<User> {
    return unwrap(await api.get<ApiEnvelope<User>>(`/admin/users/${id}`))
  },
  async updateUser(
    id: number,
    payload: { name?: string; email?: string; status?: string; role?: string; password?: string },
  ): Promise<User> {
    return unwrap(await api.patch<ApiEnvelope<User>>(`/admin/users/${id}`, payload))
  },
  async deleteUser(id: number): Promise<void> {
    await api.delete(`/admin/users/${id}`)
  },
  async settings(): Promise<
    Array<{
      key: string
      value: unknown
      type: string
      group: string
      description?: string | null
      is_public: boolean
    }>
  > {
    return unwrap(await api.get('/admin/settings'))
  },
  async updateSettings(settings: Record<string, unknown>): Promise<void> {
    await api.put('/admin/settings', { settings })
  },
  async auditLogs(params?: Query): Promise<Paginated<AuditLog>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<AuditLog>>>('/admin/audit-logs', { params }))
  },
  async websites(params?: Query): Promise<Paginated<Website>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<Website>>>('/admin/websites', { params }))
  },
  async scans(params?: Query): Promise<Paginated<AdminScan>> {
    return unwrap(await api.get<ApiEnvelope<Paginated<AdminScan>>>('/admin/scans', { params }))
  },
  async plans(): Promise<AdminPlan[]> {
    return unwrap(await api.get<ApiEnvelope<AdminPlan[]>>('/admin/plans'))
  },
  async updatePlan(
    id: number,
    payload: {
      name?: string
      description?: string | null
      price_monthly?: number
      price_yearly?: number | null
      limits?: Record<string, number | string[]>
      features?: Record<string, boolean>
      is_active?: boolean
      is_public?: boolean
      sort_order?: number
    },
  ): Promise<AdminPlan> {
    return unwrap(await api.put<ApiEnvelope<AdminPlan>>(`/admin/plans/${id}`, payload))
  },
  async modules(): Promise<ScannerModule[]> {
    return unwrap(await api.get<ApiEnvelope<ScannerModule[]>>('/admin/modules'))
  },
  async updateModules(modules: Record<string, boolean>): Promise<ScannerModule[]> {
    return unwrap(await api.put<ApiEnvelope<ScannerModule[]>>('/admin/modules', { modules }))
  },
}

export const twoFactorApi = {
  async enable(): Promise<{ secret: string; provisioning_uri: string; recovery_codes: string[] }> {
    return unwrap(await api.post('/auth/2fa/enable'))
  },
  async confirm(code: string): Promise<void> {
    await api.post('/auth/2fa/confirm', { code })
  },
  async disable(password: string): Promise<void> {
    await api.post('/auth/2fa/disable', { password })
  },
  async recoveryCodes(password: string): Promise<string[]> {
    const data = unwrap(
      await api.post<ApiEnvelope<{ recovery_codes: string[] }>>('/auth/2fa/recovery-codes', { password }),
    )
    return data.recovery_codes
  },
}
