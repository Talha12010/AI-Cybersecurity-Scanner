export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info'
export type ScanStatus = 'queued' | 'paused' | 'running' | 'completed' | 'failed' | 'cancelled'
export type VulnerabilityStatus =
  | 'open'
  | 'under_review'
  | 'in_progress'
  | 'fixed'
  | 'accepted_risk'
  | 'false_positive'
export type TeamRole = 'admin' | 'member' | 'viewer'
export type ScanModuleId = 'ssl' | 'headers' | 'configuration' | 'dependencies' | 'vulnerabilities' | 'dns'

export interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
}

export interface ApiErrorBody {
  success: false
  message: string
  error?: {
    code?: string
    details?: Record<string, string[] | string>
  }
}

export interface PaginationMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
  from: number | null
  to: number | null
}

export interface Paginated<T> {
  items: T[]
  meta: PaginationMeta
}

export interface User {
  id: number
  name: string
  email: string
  status: 'active' | 'suspended' | string
  job_title?: string | null
  phone?: string | null
  timezone?: string | null
  avatar_url?: string | null
  initials: string
  email_verified: boolean
  email_verified_at?: string | null
  two_factor_enabled: boolean
  notification_preferences: Record<string, boolean>
  roles?: string[]
  role?: string | null
  last_login_at?: string | null
  created_at: string
}

export interface WebsiteSummary {
  id: number
  name: string
  domain: string
  url: string
}

export interface Website {
  id: number
  name: string
  domain: string
  url: string
  description?: string | null
  status: string
  verified: boolean
  authorized: boolean
  verified_at?: string | null
  authorization_confirmed_at?: string | null
  authorized_at?: string | null
  last_scan_at?: string | null
  current_score?: number | null
  grade?: string | null
  owner?: User
  latest_scan?: Scan | null
  scans_count?: number
  open_vulnerabilities_count?: number
  vulnerabilities_count?: number
  created_at: string
}

export type SeverityCounts = Record<Severity, number>

export interface Scan {
  id: number
  website_id: number
  website?: WebsiteSummary
  status: ScanStatus
  progress: number
  current_module?: string | null
  overall_score?: number | null
  previous_score?: number | null
  grade?: string | null
  severity_counts: Partial<SeverityCounts>
  triggered_by?: string | null
  started_at?: string | null
  finished_at?: string | null
  duration_ms?: number | null
  error?: string | null
  created_at: string
}

export interface CategoryScore {
  key?: string
  label?: string
  score: number
  weight?: number
}

export interface ScanModule {
  id: number
  module: string
  name: string
  category: string
  status: string
  score?: number | null
  summary?: string | null
  error?: string | null
  started_at?: string | null
  finished_at?: string | null
  duration_ms?: number | null
  findings_count?: number
  findings?: Finding[]
}

export interface Finding {
  id: number
  scan_id: number
  vulnerability_id?: number | null
  title: string
  category: string
  module: string
  severity: Severity
  confidence: number
  description?: string | null
  impact?: string | null
  evidence?: Record<string, unknown> | null
  affected_url?: string | null
  remediation?: string | null
  references: string[]
  cve_id?: string | null
  cvss_score?: number | null
  package?: string | null
  detected_version?: string | null
  fixed_version?: string | null
  created_at: string
}

export interface ScanDetail extends Scan {
  category_scores: Record<string, CategoryScore | number>
  requests_made?: number | null
  meta: Record<string, unknown>
  modules: ScanModule[]
  findings: Finding[]
  reports: Report[]
}

export interface Vulnerability {
  id: number
  website_id: number
  website?: Website
  source: string
  title: string
  category: string
  module?: string | null
  severity: Severity
  status: VulnerabilityStatus
  confidence: number
  description?: string | null
  impact?: string | null
  evidence?: Record<string, unknown> | null
  affected_url?: string | null
  remediation?: string | null
  references: string[]
  cve_id?: string | null
  cvss_score?: number | null
  package?: string | null
  detected_version?: string | null
  fixed_version?: string | null
  notes?: string | null
  assigned_to?: User
  first_detected_at?: string | null
  last_detected_at?: string | null
  resolved_at?: string | null
  findings_count?: number
  created_at: string
}

export interface Report {
  id: number
  scan_id: number
  website_id: number
  website?: Website
  type: 'pdf' | 'csv'
  status: 'processing' | 'completed' | 'failed'
  file_size?: number | null
  generated_at?: string | null
  error?: string | null
  meta?: Record<string, unknown>
  download_url?: string | null
  created_at: string
}

export interface ScheduledScan {
  id: number
  website_id: number
  website?: Website
  frequency: 'daily' | 'weekly' | 'monthly'
  next_run_at?: string | null
  last_run_at?: string | null
  is_active: boolean
  modules: string[]
  timezone?: string | null
  last_scan?: Scan | null
  created_at: string
}

export interface SubscriptionPlan {
  id: number
  name: string
  slug: string
  description?: string | null
  price_monthly: number | string
  price_yearly?: number | string | null
  currency: string
  limits: Record<string, number>
  features: Record<string, boolean | string | number>
  is_active: boolean
  is_public: boolean
  sort_order: number
}

export interface Subscription {
  id: number
  plan_id: number
  plan?: SubscriptionPlan
  status: string
  starts_at?: string | null
  ends_at?: string | null
  canceled_at?: string | null
  payment_provider?: string | null
  created_at: string
}

export interface UsageItem {
  used: number
  limit: number
}

export interface SubscriptionSummary {
  plan: SubscriptionPlan
  subscription: Subscription | null
  usage: {
    websites: UsageItem
    scans_this_month: UsageItem
    scheduled_scans: UsageItem
    team_members: UsageItem
  }
  allowed_modules: string[]
  features: Record<string, boolean | string | number>
}

export interface DashboardData {
  stats: {
    websites: number
    verified_websites: number
    average_score: number | null
    scans_this_month: number
    open_vulnerabilities: number
    critical_vulnerabilities: number
    high_vulnerabilities: number
    unread_notifications: number
  }
  severity_counts: SeverityCounts
  recent_scans: Scan[]
  score_trend: Array<{
    date: string | null
    score: number | null
    grade: string | null
    website: string | null
  }>
  top_websites: Website[]
  high_risk_vulnerabilities: Vulnerability[]
  plan: SubscriptionPlan
  usage: SubscriptionSummary['usage']
  allowed_modules: string[]
}

export interface NotificationItem {
  id: string
  type: string
  title: string
  message: string
  severity?: Severity | null
  url?: string | null
  icon?: string | null
  data: Record<string, unknown>
  read: boolean
  read_at?: string | null
  created_at: string
}

export interface TeamMember {
  id: number
  owner_id: number
  user_id: number
  role: TeamRole
  status: string
  invited_email?: string | null
  invited_at?: string | null
  accepted_at?: string | null
  user?: User
  owner?: User
  created_at: string
}

export interface TeamResponse {
  members: TeamMember[]
  memberships: TeamMember[]
  limit: { allowed: boolean; message: string; limit: number; used: number }
}

export interface AiAnalysisOutput {
  summary?: string
  risk_assessment?: string
  recommendations?: Array<{
    title?: string
    priority?: string
    description?: string
    remediation?: string
  }>
  finding_insights?: Array<{
    title?: string
    severity?: string
    insight?: string
    next_step?: string
  }>
  verification_steps?: string[]
}

export interface AiAnalysis {
  id: number
  scan_id?: number | null
  vulnerability_id?: number | null
  type: string
  provider: string
  model?: string | null
  status: string
  input?: Record<string, unknown> | null
  output: AiAnalysisOutput | null
  error?: string | null
  created_at: string
}

export interface AuditLog {
  id: number
  user_id?: number | null
  user?: User
  action: string
  entity_type?: string | null
  entity_id?: string | null
  description?: string | null
  ip_address?: string | null
  user_agent?: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface AdminStats {
  users: { total: number; active: number; new_last_30_days: number }
  websites: { total: number; verified: number }
  scans: { total: number; today: number; running: number }
  average_security_score: number
  vulnerabilities: {
    open: number
    critical: number
    high: number
    medium: number
    low: number
    info: number
  }
  revenue: { monthly_recurring: number; currency: string }
  system: { scanner: string; queue_jobs: number; failed_jobs: number }
  recent_users: User[]
  recent_scans: Scan[]
}

export interface AdminScan extends Scan {
  user?: User
  website?: WebsiteSummary & { owner?: User }
  findings_count?: number
}

export interface ScannerModule {
  key: ScanModuleId
  name: string
  category: string
  description: string
  enabled: boolean
}

export interface AdminPlan extends SubscriptionPlan {
  subscribers_count?: number
}

export interface VerificationInstructions {
  dns: { label: string; record_type: string; record_name: string; record_value: string; instructions: string }
  http_file: { label: string; url: string; file_content: string; instructions: string }
  meta_tag: { label: string; tag: string; instructions: string }
}

export interface WebsiteDetailResponse {
  website: Website
  verification: VerificationInstructions | null
  recent_scans: Scan[]
}

export interface AuthResult {
  user: User
  token: string
  token_type: string
}

export interface TwoFactorRequired {
  two_factor_required: true
  challenge_token: string
}

export type LoginResult = AuthResult | TwoFactorRequired
