import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'

describe('Button', () => {
  it('renders and handles clicks', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()

    render(<Button onClick={onClick}>Save changes</Button>)
    const button = screen.getByRole('button', { name: 'Save changes' })

    expect(button).toHaveClass('bg-brand-600')
    await user.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('applies variant styles and disables while loading', () => {
    render(<Button variant="danger" loading>Delete</Button>)
    const button = screen.getByRole('button', { name: 'Delete' })

    expect(button).toBeDisabled()
    expect(button).toHaveClass('bg-red-600')
  })

  it('defaults to a non-submit button', () => {
    render(<Button>Cancel</Button>)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button')
  })
})
