import { beforeEach, describe, expect, it, vi } from 'vitest'
import { auth } from '@/lib/auth/auth'
import { getCurrentUser } from './current-user'

vi.mock('@/lib/auth/auth', () => ({ auth: vi.fn() }))

// auth() is overloaded (session getter and proxy wrapper); tests only use the getter.
const authMock = auth as unknown as ReturnType<typeof vi.fn>

describe('getCurrentUser', () => {
  beforeEach(() => {
    authMock.mockReset()
  })

  it('returns null without a session', async () => {
    authMock.mockResolvedValue(null)

    expect(await getCurrentUser()).toBeNull()
  })

  it('returns null when the session has no user id', async () => {
    authMock.mockResolvedValue({ user: { name: 'No Id' }, expires: '2099-01-01' })

    expect(await getCurrentUser()).toBeNull()
  })

  it('returns the id and name of the signed in user', async () => {
    authMock.mockResolvedValue({ user: { id: '42', name: 'Student' }, expires: '2099-01-01' })

    expect(await getCurrentUser()).toEqual({ id: '42', name: 'Student' })
  })

  it('returns a null name when GitHub has none', async () => {
    authMock.mockResolvedValue({ user: { id: '42' }, expires: '2099-01-01' })

    expect(await getCurrentUser()).toEqual({ id: '42', name: null })
  })
})
