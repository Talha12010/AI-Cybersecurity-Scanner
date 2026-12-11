import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { LandingPage } from './LandingPage'

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
}))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: mocks.useAuth,
}))

describe('LandingPage', () => {
  it('shows sign-in and registration calls to action for guests', () => {
    mocks.useAuth.mockReturnValue({ isAuthenticated: false })

    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )

    expect(screen.getAllByText(/find weaknesses before attackers do/i).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /start free/i }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'Sign in' }).length).toBeGreaterThan(0)
    expect(screen.getByText(/only scan systems you own/i)).toBeInTheDocument()
  })

  it('shows a dashboard link for authenticated users', () => {
    mocks.useAuth.mockReturnValue({ isAuthenticated: true })

    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )

    expect(screen.getAllByRole('link', { name: /go to dashboard/i }).length).toBeGreaterThan(0)
  })
})
