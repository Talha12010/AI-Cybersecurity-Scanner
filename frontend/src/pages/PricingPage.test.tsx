import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { SubscriptionPlan } from '../types'
import { PricingPage } from './PricingPage'

const mocks = vi.hoisted(() => ({
  plans: vi.fn(),
}))

vi.mock('../api', () => ({
  subscriptionApi: { plans: mocks.plans },
}))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false }),
}))

const plans: SubscriptionPlan[] = [
  {
    id: 1,
    name: 'Free',
    slug: 'free',
    description: 'Essential checks.',
    price_monthly: 0,
    price_yearly: 0,
    currency: 'USD',
    limits: { max_websites: 1, max_scans_per_month: 5, modules: ['ssl', 'headers'] } as unknown as Record<string, number>,
    features: { ai_remediation: false },
    is_active: true,
    is_public: true,
    sort_order: 1,
  },
  {
    id: 2,
    name: 'Professional',
    slug: 'professional',
    description: 'Complete scanning modules.',
    price_monthly: 49,
    price_yearly: 490,
    currency: 'USD',
    limits: { max_websites: 5, max_scans_per_month: 50, modules: ['ssl', 'headers', 'dns'] } as unknown as Record<string, number>,
    features: { ai_remediation: true },
    is_active: true,
    is_public: true,
    sort_order: 2,
  },
]

describe('PricingPage', () => {
  it('renders plans from the API with their limits', async () => {
    mocks.plans.mockResolvedValueOnce(plans)

    render(
      <MemoryRouter>
        <PricingPage />
      </MemoryRouter>,
    )

    expect((await screen.findAllByText('Free')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Professional').length).toBeGreaterThan(0)
    expect(screen.getByText('$49')).toBeInTheDocument()
    expect(screen.getByText('Most popular')).toBeInTheDocument()
    expect(screen.getAllByText('Scanning modules').length).toBeGreaterThan(0)
    expect(screen.getByText('Module coverage by plan')).toBeInTheDocument()
    expect(screen.getAllByText('AI remediation guidance').length).toBeGreaterThan(0)
  })
})
