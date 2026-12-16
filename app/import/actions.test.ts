// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { lazyRepoStore, type DbRepoStore } from '@/lib/db/repos'
import { RATE_LIMITS } from '@/lib/rules/rate-limit'
import type { RateLimitStore } from '@/lib/services/rate-limit'
import { fetchRepoTree } from '@/lib/github/fetch-repo-tree'
import { importRepoAction } from './actions'
import { initialImportState } from './import-state'

vi.mock('@/lib/github/fetch-repo-tree', () => ({ fetchRepoTree: vi.fn() }))
vi.mock('@/lib/auth/current-user', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ getDb: vi.fn() }))
vi.mock('@/lib/db/repos', () => ({ lazyRepoStore: vi.fn() }))
vi.mock('@/lib/db/rate-limits', () => ({ createRateLimitStore: vi.fn() }))

const SHA = '0123456789abcdef0123456789abcdef01234567'

const fetchRepoTreeMock = vi.mocked(fetchRepoTree)
const getCurrentUserMock = vi.mocked(getCurrentUser)
const lazyRepoStoreMock = vi.mocked(lazyRepoStore)

const rateLimits = {
  acquire: vi.fn<RateLimitStore['acquire']>(),
  finish: vi.fn<RateLimitStore['finish']>(),
}

const store = {
  findForUser: vi.fn<DbRepoStore['findForUser']>(),
  create: vi.fn<DbRepoStore['create']>(),
  getByIdForUser: vi.fn<DbRepoStore['getByIdForUser']>(),
  refresh: vi.fn<DbRepoStore['refresh']>(),
  listForUser: vi.fn<DbRepoStore['listForUser']>(),
}

function formWith(url?: string | Blob): FormData {
  const formData = new FormData()
  if (url !== undefined) formData.set('url', url)
  return formData
}

describe('importRepoAction', () => {
  beforeEach(() => {
    fetchRepoTreeMock.mockReset()
    getCurrentUserMock.mockResolvedValue({ id: 'user-1', name: 'Student' })
    vi.stubEnv('GITHUB_TOKEN', '')
    store.findForUser.mockReset().mockResolvedValue(null)
    store.create.mockReset().mockImplementation(async (_userId, owner, name, commitSha, files) => ({
      id: 'repo-1',
      owner,
      name,
      commitSha,
      files,
    }))
    store.refresh.mockReset()
    lazyRepoStoreMock.mockReset().mockReturnValue(store)
    rateLimits.acquire.mockReset().mockResolvedValue({ allowed: true, eventId: 'event-1' })
    rateLimits.finish.mockReset().mockResolvedValue()
    vi.mocked(createRateLimitStore).mockReset().mockReturnValue(rateLimits)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('rejects and logs signed out users without calling GitHub', async () => {
    getCurrentUserMock.mockResolvedValue(null)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const state = await importRepoAction(
      initialImportState,
      formWith('https://github.com/owner/repo'),
    )

    expect(state).toEqual({ status: 'error', error: expect.stringMatching(/sign in/i) })
    expect(fetchRepoTreeMock).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })

  describe('rejects bad input without calling GitHub', () => {
    it.each([
      ['a missing url field', formWith()],
      ['an empty url', formWith('')],
      ['a whitespace only url', formWith('   ')],
      ['a file instead of text', formWith(new Blob(['x']))],
    ])('%s', async (_label, formData) => {
      const state = await importRepoAction(initialImportState, formData)

      expect(state.status).toBe('error')
      expect(fetchRepoTreeMock).not.toHaveBeenCalled()
    })

    it('a url longer than 500 characters', async () => {
      const url = `https://github.com/owner/${'r'.repeat(500)}`
      const state = await importRepoAction(initialImportState, formWith(url))

      expect(state).toEqual({ status: 'error', error: expect.stringMatching(/too long/i) })
      expect(fetchRepoTreeMock).not.toHaveBeenCalled()
    })
  })

  it('returns the URL rule error for an invalid GitHub URL', async () => {
    const state = await importRepoAction(initialImportState, formWith('http://github.com/a/b'))

    expect(state).toEqual({
      status: 'error',
      error: expect.stringMatching(/https:\/\/github\.com/),
    })
    expect(fetchRepoTreeMock).not.toHaveBeenCalled()
  })

  it('returns the kept files on success', async () => {
    fetchRepoTreeMock.mockResolvedValue({
      ok: true,
      commitSha: SHA,
      files: [
        { path: 'src/index.ts', size: 120 },
        { path: 'package-lock.json', size: 5000 },
      ],
    })

    const state = await importRepoAction(
      initialImportState,
      formWith('  https://github.com/owner/repo  '),
    )

    expect(state).toEqual({
      status: 'success',
      repoId: 'repo-1',
      reused: false,
      owner: 'owner',
      repo: 'repo',
      files: [{ path: 'src/index.ts', size: 120 }],
    })
    expect(store.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', SHA, [
      { path: 'src/index.ts', size: 120 },
    ])
  })

  it('rejects a repo name of ".." before the rate limit or GitHub (#27)', async () => {
    const state = await importRepoAction(
      initialImportState,
      formWith('https://github.com/o/...git'),
    )

    expect(state).toEqual({
      status: 'error',
      error: 'Expected a URL like https://github.com/{owner}/{repo}',
    })
    expect(rateLimits.acquire).not.toHaveBeenCalled()
    expect(fetchRepoTreeMock).not.toHaveBeenCalled()
  })

  it('passes a GitHub error through', async () => {
    fetchRepoTreeMock.mockResolvedValue({ ok: false, error: 'GitHub rate limit reached.' })

    const state = await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

    expect(state).toEqual({ status: 'error', error: 'GitHub rate limit reached.' })
  })

  describe('rate limit (#26)', () => {
    it("checks the user's import limit, lazily, before calling GitHub", async () => {
      fetchRepoTreeMock.mockResolvedValue({
        ok: true,
        commitSha: SHA,
        files: [{ path: 'a.ts', size: 1 }],
      })

      await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(createRateLimitStore).toHaveBeenCalledWith(getDb)
      expect(rateLimits.acquire).toHaveBeenCalledWith(
        'user-1',
        'import',
        RATE_LIMITS.import,
        expect.any(Date),
      )
      expect(rateLimits.acquire.mock.invocationCallOrder[0]).toBeLessThan(
        fetchRepoTreeMock.mock.invocationCallOrder[0],
      )
      expect(rateLimits.finish).toHaveBeenCalledWith('event-1', expect.any(Date))
    })

    it('returns a friendly error over the limit without calling GitHub', async () => {
      rateLimits.acquire.mockResolvedValue({
        allowed: false,
        reason: 'rate',
        retryAfterSeconds: 60,
      })

      const state = await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(state).toEqual({
        status: 'error',
        error: 'Too many imports. Please try again in 1 minute.',
      })
      expect(fetchRepoTreeMock).not.toHaveBeenCalled()
    })

    it.each(['http://github.com/a/b', 'https://gitlab.com/a/b'])(
      'rejects %s without touching the database or the limit (E2E has no database)',
      async (badUrl) => {
        const state = await importRepoAction(initialImportState, formWith(badUrl))

        expect(state).toEqual({
          status: 'error',
          error: 'Expected a URL like https://github.com/{owner}/{repo}',
        })
        expect(createRateLimitStore).not.toHaveBeenCalled()
        expect(rateLimits.acquire).not.toHaveBeenCalled()
      },
    )

    it('does not count a request with no URL', async () => {
      await importRepoAction(initialImportState, formWith(''))

      expect(rateLimits.acquire).not.toHaveBeenCalled()
    })
  })

  describe('saving (#10)', () => {
    beforeEach(() => {
      fetchRepoTreeMock.mockResolvedValue({
        ok: true,
        commitSha: SHA,
        files: [{ path: 'a.ts', size: 1 }],
      })
    })

    it('saves under the signed in user id, using the database client lazily', async () => {
      await importRepoAction(initialImportState, formWith('https://github.com/Owner/Repo'))

      expect(lazyRepoStoreMock).toHaveBeenCalledWith(getDb)
      expect(getDb).not.toHaveBeenCalled()
      expect(store.findForUser).toHaveBeenCalledWith('user-1', 'owner', 'repo')
      expect(store.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', SHA, [
        { path: 'a.ts', size: 1 },
      ])
    })

    it('never touches the store for a signed out user', async () => {
      getCurrentUserMock.mockResolvedValue(null)
      vi.spyOn(console, 'warn').mockImplementation(() => {})

      await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(store.findForUser).not.toHaveBeenCalled()
      expect(store.create).not.toHaveBeenCalled()
      vi.mocked(console.warn).mockRestore()
    })

    it('never touches the store for an invalid URL', async () => {
      await importRepoAction(initialImportState, formWith('https://gitlab.com/o/r'))

      expect(store.findForUser).not.toHaveBeenCalled()
      expect(store.create).not.toHaveBeenCalled()
    })

    it('returns the saved repo as reused without calling GitHub', async () => {
      store.findForUser.mockResolvedValue({
        id: 'repo-9',
        owner: 'o',
        name: 'r',
        commitSha: SHA,
        files: [{ path: 'saved.ts', size: 7 }],
      })

      const state = await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(state).toEqual({
        status: 'success',
        repoId: 'repo-9',
        reused: true,
        owner: 'o',
        repo: 'r',
        files: [{ path: 'saved.ts', size: 7 }],
      })
      expect(fetchRepoTreeMock).not.toHaveBeenCalled()
      expect(store.create).not.toHaveBeenCalled()
    })

    it('turns a database error into a generic message and logs no details', async () => {
      store.create.mockRejectedValue(new Error('connect failed for db-internal-host query details'))
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})

      const state = await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(state).toEqual({
        status: 'error',
        error: 'Could not save this repo. Please try again.',
      })
      expect(error).toHaveBeenCalledOnce()
      expect(String(error.mock.calls[0])).not.toMatch(/db-internal-host|query details/)
      error.mockRestore()
    })
  })

  describe('GitHub token', () => {
    beforeEach(() => {
      fetchRepoTreeMock.mockResolvedValue({
        ok: true,
        commitSha: SHA,
        files: [{ path: 'a.ts', size: 1 }],
      })
    })

    it('passes GITHUB_TOKEN to the client when set', async () => {
      vi.stubEnv('GITHUB_TOKEN', 'secret-token')
      await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(fetchRepoTreeMock).toHaveBeenCalledWith('o', 'r', { token: 'secret-token' })
    })

    it('passes no token when GITHUB_TOKEN is empty', async () => {
      await importRepoAction(initialImportState, formWith('https://github.com/o/r'))

      expect(fetchRepoTreeMock).toHaveBeenCalledWith('o', 'r', { token: undefined })
    })
  })
})
