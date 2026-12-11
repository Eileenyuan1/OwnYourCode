// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { FetchRepoTreeResult } from '@/lib/github/fetch-repo-tree'
import type { RepoFile } from '@/lib/rules/repo-import'
import {
  importRepoForUser,
  type ImportRepoDeps,
  type RepoStore,
  type SavedRepo,
} from './import-repo'

const SHA = '0123456789abcdef0123456789abcdef01234567'
const NEW_SHA = 'fedcba9876543210fedcba9876543210fedcba98'

function fakeDeps(result: FetchRepoTreeResult) {
  const fetchRepoTree = vi.fn<ImportRepoDeps['fetchRepoTree']>().mockResolvedValue(result)
  return { fetchRepoTree }
}

/** In memory RepoStore keyed exactly on (userId, owner, name), like the unique index. */
function fakeStore(seed: Array<{ userId: string; repo: SavedRepo }> = []) {
  const rows = new Map<string, SavedRepo>()
  const key = (userId: string, owner: string, name: string) => `${userId}\n${owner}\n${name}`
  for (const { userId, repo } of seed) rows.set(key(userId, repo.owner, repo.name), repo)

  const findForUser = vi.fn<RepoStore['findForUser']>(
    async (userId, owner, name) => rows.get(key(userId, owner, name)) ?? null,
  )
  const create = vi.fn<RepoStore['create']>(async (userId, owner, name, commitSha, keptFiles) => {
    const repo = { id: `repo-${rows.size + 1}`, owner, name, commitSha, files: keptFiles }
    rows.set(key(userId, owner, name), repo)
    return repo
  })
  const refresh = vi.fn<RepoStore['refresh']>(async (userId, repoId, commitSha, keptFiles) => {
    for (const [k, repo] of rows) {
      if (repo.id !== repoId || !k.startsWith(`${userId}\n`)) continue
      const updated = { ...repo, commitSha, files: keptFiles }
      rows.set(k, updated)
      return updated
    }
    throw new Error('repo not found')
  })
  return { findForUser, create, refresh }
}

function fakeDepsWithStore(result: FetchRepoTreeResult, repos = fakeStore()) {
  return { ...fakeDeps(result), repos }
}

function files(count: number): RepoFile[] {
  return Array.from({ length: count }, (_, i) => ({ path: `src/file-${i}.ts`, size: 10 }))
}

describe('importRepoForUser', () => {
  const url = 'https://github.com/owner/repo'

  describe('first import', () => {
    it('fetches the tree for the parsed owner and repo', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(1) })

      await importRepoForUser('user-1', 'https://github.com/vercel/next.js.git', deps)

      expect(deps.fetchRepoTree).toHaveBeenCalledOnce()
      expect(deps.fetchRepoTree).toHaveBeenCalledWith('vercel', 'next.js')
    })

    it('drops ignored and oversized files before saving', async () => {
      const deps = fakeDepsWithStore({
        ok: true,
        commitSha: SHA,
        files: [
          { path: 'src/b.ts', size: 10 },
          { path: 'node_modules/x/index.js', size: 10 },
          { path: 'package-lock.json', size: 10 },
          { path: 'public/logo.png', size: 10 },
          { path: 'src/big.ts', size: 102_401 },
          { path: 'src/a.ts', size: 102_400 },
        ],
      })

      await importRepoForUser('user-1', url, deps)

      expect(deps.repos.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', SHA, [
        { path: 'src/b.ts', size: 10 },
        { path: 'src/a.ts', size: 102_400 },
      ])
    })

    it('saves the kept files for the signed in user in their original order', async () => {
      const deps = fakeDepsWithStore({
        ok: true,
        commitSha: SHA,
        files: [
          { path: 'src/b.ts', size: 10 },
          { path: 'yarn.lock', size: 10 },
          { path: 'src/a.ts', size: 20 },
        ],
      })

      const result = await importRepoForUser('user-1', url, deps)

      const kept = [
        { path: 'src/b.ts', size: 10 },
        { path: 'src/a.ts', size: 20 },
      ]
      expect(deps.repos.create).toHaveBeenCalledOnce()
      expect(deps.repos.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', SHA, kept)
      expect(result).toEqual({
        ok: true,
        reused: false,
        repo: { id: 'repo-1', owner: 'owner', name: 'repo', commitSha: SHA, files: kept },
      })
    })

    it('looks up an existing repo for this user before calling GitHub', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(1) })

      await importRepoForUser('user-1', url, deps)

      expect(deps.repos.findForUser).toHaveBeenCalledWith('user-1', 'owner', 'repo')
      expect(deps.repos.findForUser.mock.invocationCallOrder[0]).toBeLessThan(
        deps.fetchRepoTree.mock.invocationCallOrder[0],
      )
    })

    it('accepts and saves exactly 200 kept files', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(200) })

      const result = await importRepoForUser('user-1', url, deps)

      expect(result.ok).toBe(true)
      if (result.ok) expect(result.repo.files).toHaveLength(200)
      expect(deps.repos.create).toHaveBeenCalledOnce()
    })
  })

  describe('reuse', () => {
    it('returns the saved repo without calling GitHub or saving again', async () => {
      const saved: SavedRepo = {
        id: 'repo-42',
        owner: 'owner',
        name: 'repo',
        commitSha: SHA,
        files: [{ path: 'src/index.ts', size: 5 }],
      }
      const deps = fakeDepsWithStore(
        { ok: true, commitSha: SHA, files: files(3) },
        fakeStore([{ userId: 'user-1', repo: saved }]),
      )

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({ ok: true, reused: true, repo: saved })
      expect(deps.fetchRepoTree).not.toHaveBeenCalled()
      expect(deps.repos.create).not.toHaveBeenCalled()
      expect(deps.repos.refresh).not.toHaveBeenCalled()
    })

    it('reuses the record when the same repo is imported twice', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(2) })

      const first = await importRepoForUser('user-1', url, deps)
      const second = await importRepoForUser('user-1', `${url}.git`, deps)

      expect(second).toEqual({ ok: true, reused: true, repo: first.ok && first.repo })
      expect(deps.fetchRepoTree).toHaveBeenCalledOnce()
      expect(deps.repos.create).toHaveBeenCalledOnce()
    })

    it('treats owner and name case insensitively and stores them lowercased', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(1) })

      const first = await importRepoForUser('user-1', 'https://github.com/Owner/Repo', deps)
      const second = await importRepoForUser('user-1', 'https://github.com/owner/repo', deps)

      expect(deps.repos.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', SHA, files(1))
      expect(first).toMatchObject({
        ok: true,
        reused: false,
        repo: { owner: 'owner', name: 'repo' },
      })
      expect(second).toMatchObject({ ok: true, reused: true })
      expect(deps.repos.create).toHaveBeenCalledOnce()
    })

    it('keeps a separate record per user for the same repo', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(1) })

      const mine = await importRepoForUser('user-1', url, deps)
      const theirs = await importRepoForUser('user-2', url, deps)

      expect(theirs).toMatchObject({ ok: true, reused: false })
      expect(theirs.ok && theirs.repo.id).not.toBe(mine.ok && mine.repo.id)
      expect(deps.repos.findForUser).toHaveBeenLastCalledWith('user-2', 'owner', 'repo')
      expect(deps.repos.create).toHaveBeenLastCalledWith('user-2', 'owner', 'repo', SHA, files(1))
    })
  })

  describe('a saved repo with no commit SHA, from before #27 (team decision)', () => {
    const legacy: SavedRepo = {
      id: 'repo-7',
      owner: 'owner',
      name: 'repo',
      commitSha: '',
      files: [{ path: 'old.ts', size: 1 }],
    }

    it('fetches the tree again and refreshes that same record with the SHA and kept files', async () => {
      const deps = fakeDepsWithStore(
        {
          ok: true,
          commitSha: NEW_SHA,
          files: [
            { path: 'src/a.ts', size: 10 },
            { path: 'yarn.lock', size: 10 },
          ],
        },
        fakeStore([{ userId: 'user-1', repo: legacy }]),
      )

      const result = await importRepoForUser('user-1', url, deps)

      expect(deps.fetchRepoTree).toHaveBeenCalledWith('owner', 'repo')
      expect(deps.repos.refresh).toHaveBeenCalledWith('user-1', 'repo-7', NEW_SHA, [
        { path: 'src/a.ts', size: 10 },
      ])
      expect(deps.repos.create).not.toHaveBeenCalled()
      expect(result).toEqual({
        ok: true,
        reused: true,
        repo: { ...legacy, commitSha: NEW_SHA, files: [{ path: 'src/a.ts', size: 10 }] },
      })
    })

    it('leaves the record alone when GitHub fails', async () => {
      const deps = fakeDepsWithStore(
        { ok: false, error: 'GitHub rate limit reached.' },
        fakeStore([{ userId: 'user-1', repo: legacy }]),
      )

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({ ok: false, error: 'GitHub rate limit reached.' })
      expect(deps.repos.refresh).not.toHaveBeenCalled()
    })

    it('leaves the record alone when the new tree breaks the §5.1 limits', async () => {
      const deps = fakeDepsWithStore(
        { ok: true, commitSha: NEW_SHA, files: files(201) },
        fakeStore([{ userId: 'user-1', repo: legacy }]),
      )

      const result = await importRepoForUser('user-1', url, deps)

      expect(result.ok).toBe(false)
      expect(deps.repos.refresh).not.toHaveBeenCalled()
    })
  })

  describe('rejections create no record', () => {
    it.each(['https://github.com/owner/...git', 'https://github.com/owner/..git'])(
      'a repo name of "." or ".." (%s) never reaches GitHub (#27)',
      async (badUrl) => {
        const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(1) })

        const result = await importRepoForUser('user-1', badUrl, deps)

        expect(result.ok).toBe(false)
        expect(deps.repos.findForUser).not.toHaveBeenCalled()
        expect(deps.fetchRepoTree).not.toHaveBeenCalled()
      },
    )

    it('an invalid URL returns the rule error without touching the store or GitHub', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(1) })

      const result = await importRepoForUser('user-1', 'http://github.com/owner/repo', deps)

      expect(result).toEqual({
        ok: false,
        error: 'Expected a URL like https://github.com/{owner}/{repo}',
      })
      expect(deps.repos.findForUser).not.toHaveBeenCalled()
      expect(deps.repos.create).not.toHaveBeenCalled()
      expect(deps.fetchRepoTree).not.toHaveBeenCalled()
    })

    it('a repo with no kept files returns the §5.1 explanation', async () => {
      const deps = fakeDepsWithStore({
        ok: true,
        commitSha: SHA,
        files: [{ path: 'yarn.lock', size: 10 }],
      })

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({ ok: false, error: 'No supported source files found.' })
      expect(deps.repos.create).not.toHaveBeenCalled()
    })

    it('a repo with more than 200 kept files returns the count and the limit', async () => {
      const deps = fakeDepsWithStore({ ok: true, commitSha: SHA, files: files(201) })

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({
        ok: false,
        error: 'This repo has 201 files after filtering; the limit is 200.',
      })
      expect(deps.repos.create).not.toHaveBeenCalled()
    })

    it('a GitHub error passes through', async () => {
      const deps = fakeDepsWithStore({ ok: false, error: 'GitHub rate limit reached.' })

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({ ok: false, error: 'GitHub rate limit reached.' })
      expect(deps.repos.create).not.toHaveBeenCalled()
    })
  })
})
