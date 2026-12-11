import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { NewScanPage } from './NewScanPage'

const mocks = vi.hoisted(() => ({
  listWebsites: vi.fn(),
  summary: vi.fn(),
  createScan: vi.fn(),
}))

vi.mock('../api', () => ({
  websiteApi: { list: mocks.listWebsites },
  subscriptionApi: { summary: mocks.summary },
  scanApi: { create: mocks.createScan },
}))

const website = {
  id: 7,
  name: 'Acme Portal',
  domain: 'acme.test',
  url: 'https://acme.test',
  status: 'active',
  verified: true,
  authorized: true,
  created_at: '2026-12-01T00:00:00Z',
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/scans/new']}>
      <Routes>
        <Route path="/scans/new" element={<NewScanPage />} />
        <Route path="/scans/:id" element={<p>scan page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('NewScanPage', () => {
  it('requires authorization confirmation and respects plan modules', async () => {
    mocks.listWebsites.mockResolvedValue({ items: [website], meta: { total: 1 } })
    mocks.summary.mockResolvedValue({
      plan: { name: 'Free' },
      subscription: null,
      usage: {
        websites: { used: 1, limit: 1 },
        scans_this_month: { used: 1, limit: 5 },
        scheduled_scans: { used: 0, limit: 0 },
        team_members: { used: 0, limit: 0 },
      },
      allowed_modules: ['ssl', 'headers'],
      features: {},
    })
    mocks.createScan.mockResolvedValue({ id: 99 })

    renderPage()

    expect(await screen.findByText('Acme Portal')).toBeInTheDocument()
    expect(screen.getByText('Dependencies')).toBeInTheDocument()
    expect(screen.getAllByText('Upgrade to unlock').length).toBeGreaterThan(0)

    const button = screen.getByRole('button', { name: /start security scan/i })
    expect(button).toBeDisabled()

    await userEvent.click(screen.getByRole('checkbox'))
    expect(button).toBeEnabled()

    await userEvent.click(button)
    expect(await screen.findByText('scan page')).toBeInTheDocument()
    expect(mocks.createScan).toHaveBeenCalledWith({ website_id: 7, modules: ['ssl', 'headers'] })
  })
})
