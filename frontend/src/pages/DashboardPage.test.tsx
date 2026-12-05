import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardData } from '../types'
import { DashboardPage } from './DashboardPage'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  refreshUser: vi.fn(),
}))

vi.mock('../api', () => ({
  dashboardApi: { get: mocks.get },
  authApi: { resendVerification: vi.fn() },
}))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Ada Lovelace', email_verified: true },
    refreshUser: mocks.refreshUser,
  }),
}))

const dashboard: DashboardData = {
  stats: {
    websites: 3,
    verified_websites: 2,
    average_score: 82.5,
    scans_this_month: 6,
    open_vulnerabilities: 4,
    critical_vulnerabilities: 1,
    high_vulnerabilities: 2,
    unread_notifications: 1,
  },
  severity_counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
  recent_scans: [
    {
      id: 11,
      website_id: 5,
      website: { id: 5, name: 'Acme', domain: 'acme.test', url: 'https://acme.test' },
      status: 'completed',
      progress: 100,
      overall_score: 82.5,
      grade: 'B',
      severity_counts: {},
      triggered_by: 'manual',
      created_at: '2026-12-01T10:00:00Z',
    },
  ],
  score_trend: [],
  top_websites: [],
  high_risk_vulnerabilities: [],
  plan: {
    id: 1,
    name: 'Free',
    slug: 'free',
    price_monthly: 0,
    currency: 'USD',
    limits: { max_websites: 1 },
    features: {},
    is_active: true,
    is_public: true,
    sort_order: 1,
  },
  usage: {
    websites: { used: 3, limit: 5 },
    scans_this_month: { used: 6, limit: 50 },
    scheduled_scans: { used: 0, limit: 0 },
    team_members: { used: 0, limit: 0 },
  },
  allowed_modules: ['ssl', 'headers', 'dns'],
}

describe('DashboardPage', () => {
  it('renders platform statistics and recent scans', async () => {
    mocks.get.mockResolvedValueOnce(dashboard)

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Security dashboard')).toBeInTheDocument()
    expect(screen.getAllByText('82.5').length).toBeGreaterThan(0)
    expect(screen.getByText('acme.test')).toBeInTheDocument()
    expect(screen.getAllByText('6').length).toBeGreaterThan(0)
    expect(screen.getByText('3 scanning modules available. Upgrade for more websites, scans and AI remediation.')).toBeInTheDocument()
  })
})
