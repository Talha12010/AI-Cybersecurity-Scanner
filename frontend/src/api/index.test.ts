import { beforeEach, describe, expect, it, vi } from 'vitest'
import { authApi, notificationApi, websiteApi } from './index'

const http = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('./client', () => ({
  api: http,
  unwrap: (response: { data: { data: unknown } }) => response.data.data,
}))

describe('api client wrappers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('posts login credentials to the versioned auth endpoint', async () => {
    http.post.mockResolvedValueOnce({
      data: { data: { user: { id: 1 }, token: 'abc', token_type: 'Bearer' } },
    })

    const result = await authApi.login({ email: 'user@example.com', password: 'secret', device_name: 'web' })

    expect(http.post).toHaveBeenCalledWith('/auth/login', {
      email: 'user@example.com',
      password: 'secret',
      device_name: 'web',
    })
    expect(result).toMatchObject({ token: 'abc' })
  })

  it('creates a website with authorization confirmation', async () => {
    const payload = {
      name: 'Acme',
      url: 'https://acme.test',
      authorization_confirmed: true,
    }
    http.post.mockResolvedValueOnce({
      data: { data: { website: { id: 9 }, verification: { dns: {} } } },
    })

    const result = await websiteApi.create(payload)

    expect(http.post).toHaveBeenCalledWith('/websites', payload)
    expect(result.website).toMatchObject({ id: 9 })
  })

  it('marks a notification as read', async () => {
    http.post.mockResolvedValueOnce({ data: { data: null } })

    await notificationApi.markRead('notification-uuid')

    expect(http.post).toHaveBeenCalledWith('/notifications/notification-uuid/read')
  })
})
