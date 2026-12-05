import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'

const auth = vi.hoisted(() => ({
  login: vi.fn(),
  completeTwoFactor: vi.fn(),
}))

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => auth,
}))

function renderPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  it('submits credentials and shows an error when authentication fails', async () => {
    const user = userEvent.setup()
    auth.login.mockRejectedValueOnce(new Error('Invalid credentials'))

    renderPage()
    await user.type(screen.getByLabelText('Work email'), 'user@example.com')
    await user.type(screen.getByLabelText('Password'), 'Password123!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument()
    expect(auth.login).toHaveBeenCalledWith('user@example.com', 'Password123!')
  })

  it('moves to the two-factor challenge when required', async () => {
    const user = userEvent.setup()
    auth.login.mockResolvedValueOnce({ twoFactorRequired: true, challengeToken: 'challenge-1' })
    auth.completeTwoFactor.mockResolvedValueOnce(undefined)

    renderPage()
    await user.type(screen.getByLabelText('Work email'), 'admin@sentinel.ai')
    await user.type(screen.getByLabelText('Password'), 'Password123!')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Two-factor verification')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Authentication code'), '123456')
    await user.click(screen.getByRole('button', { name: /verify and continue/i }))

    await waitFor(() => {
      expect(auth.completeTwoFactor).toHaveBeenCalledWith('challenge-1', '123456')
    })
  })
})
