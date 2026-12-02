// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createKnowledgeMap } from '@/lib/services/knowledge-map'
import { generateKnowledgeMapAction } from './actions'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/lib/auth/current-user', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ getDb: vi.fn(() => ({})) }))
vi.mock('@/lib/db/repos', () => ({ createRepoStore: vi.fn() }))
vi.mock('@/lib/db/knowledge-maps', () => ({ createKnowledgeMapStore: vi.fn() }))
vi.mock('@/lib/services/knowledge-map', () => ({ createKnowledgeMap: vi.fn() }))
// Never call GitHub or Claude from tests.
vi.mock('@/lib/github/fetch-file-contents', () => ({ fetchFileContents: vi.fn() }))
vi.mock('@/lib/services/generate-knowledge-map', () => ({ generateKnowledgeMap: vi.fn() }))

const getCurrentUserMock = vi.mocked(getCurrentUser)
const createMock = vi.mocked(createKnowledgeMap)

describe('generateKnowledgeMapAction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCurrentUserMock.mockResolvedValue({ id: '12345', name: 'Student' })
  })

  it('rejects and logs signed out users without touching the repo', async () => {
    getCurrentUserMock.mockResolvedValue(null)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await generateKnowledgeMapAction('repo1')).toEqual({
      status: 'error',
      error: expect.stringMatching(/sign in/i),
    })
    expect(createMock).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })

  it("builds the map under the signed in user's id and refreshes the page", async () => {
    createMock.mockResolvedValue({ ok: true, topics: [] })

    expect(await generateKnowledgeMapAction('repo1')).toEqual({ status: 'idle' })
    expect(createMock).toHaveBeenCalledWith('12345', 'repo1', expect.anything())
    expect(refresh).toHaveBeenCalled()
  })

  it.each([[{ not: 'x' }], ['../x'], ['x'.repeat(65)]])(
    'rejects a repo id that is not a plain id string: %j',
    async (repoId) => {
      expect(await generateKnowledgeMapAction(repoId as string)).toEqual({
        status: 'error',
        error: 'Repo not found.',
      })
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it("logs a denial for another user's repo (A09)", async () => {
    createMock.mockResolvedValue({ ok: false, error: 'Repo not found.', notFound: true })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await generateKnowledgeMapAction('repo1')

    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })

  it('shows the service error and does not refresh', async () => {
    createMock.mockResolvedValue({ ok: false, error: 'Repo not found.' })

    expect(await generateKnowledgeMapAction('repo1')).toEqual({
      status: 'error',
      error: 'Repo not found.',
    })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('returns a generic error and logs only the error type when something throws (A05)', async () => {
    createMock.mockRejectedValue(new Error('connect failed: postgresql://user:pw@db/app'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await generateKnowledgeMapAction('repo1')).toEqual({
      status: 'error',
      error: expect.stringMatching(/try again/),
    })
    expect(JSON.stringify(error.mock.calls)).not.toContain('postgresql')
    error.mockRestore()
  })
})
