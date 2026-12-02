// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { FetchRepoTreeResult } from '@/lib/github/fetch-repo-tree'
import type { RepoFile } from '@/lib/rules/repo-import'
import {
  importRepo,
  importRepoForUser,
  type ImportRepoDeps,
  type RepoStore,
  type SavedRepo,
} from './import-repo'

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
  const create = vi.fn<RepoStore['create']>(async (userId, owner, name, keptFiles) => {
    const repo = { id: `repo-${rows.size + 1}`, owner, name, files: keptFiles }
    rows.set(key(userId, owner, name), repo)
    return repo
  })
  return { findForUser, create }
}

function fakeDepsWithStore(result: FetchRepoTreeResult, repos = fakeStore()) {
  return { ...fakeDeps(result), repos }
}

function files(count: number): RepoFile[] {
  return Array.from({ length: count }, (_, i) => ({ path: `src/file-${i}.ts`, size: 10 }))
}

describe('importRepo', () => {
  describe('invalid URL', () => {
    it('returns the URL error without calling GitHub', async () => {
      const deps = fakeDeps({ ok: true, files: files(1) })
      const result = await importRepo('http://github.com/owner/repo', deps)

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/https:\/\/github\.com/)
      expect(deps.fetchRepoTree).not.toHaveBeenCalled()
    })
  })

  describe('fetching', () => {
    it('fetches the tree for the parsed owner and repo', async () => {
      const deps = fakeDeps({ ok: true, files: files(1) })
      await importRepo('https://github.com/vercel/next.js.git', deps)

      expect(deps.fetchRepoTree).toHaveBeenCalledOnce()
      expect(deps.fetchRepoTree).toHaveBeenCalledWith('vercel', 'next.js')
    })

    it('passes a GitHub error through', async () => {
      const deps = fakeDeps({ ok: false, error: 'Repository not found or is private.' })

      expect(await importRepo('https://github.com/owner/repo', deps)).toEqual({
        ok: false,
        error: 'Repository not found or is private.',
      })
    })
  })

  describe('filtering', () => {
    it('drops ignored and oversized files and keeps the original order', async () => {
      const deps = fakeDeps({
        ok: true,
        files: [
          { path: 'src/b.ts', size: 10 },
          { path: 'node_modules/x/index.js', size: 10 },
          { path: 'package-lock.json', size: 10 },
          { path: 'public/logo.png', size: 10 },
          { path: 'src/big.ts', size: 102_401 },
          { path: 'src/a.ts', size: 102_400 },
        ],
      })

      expect(await importRepo('https://github.com/owner/repo', deps)).toEqual({
        ok: true,
        owner: 'owner',
        repo: 'repo',
        files: [
          { path: 'src/b.ts', size: 10 },
          { path: 'src/a.ts', size: 102_400 },
        ],
      })
    })

    it('rejects a repo with no files left after filtering', async () => {
      const deps = fakeDeps({ ok: true, files: [{ path: 'yarn.lock', size: 10 }] })
      const result = await importRepo('https://github.com/owner/repo', deps)

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/no supported source files/i)
    })

    it('rejects a repo with more than 200 files after filtering', async () => {
      const deps = fakeDeps({ ok: true, files: files(201) })
      const result = await importRepo('https://github.com/owner/repo', deps)

      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.error).toContain('201')
        expect(result.error).toContain('200')
      }
    })

    it('accepts exactly 200 files', async () => {
      const deps = fakeDeps({ ok: true, files: files(200) })
      const result = await importRepo('https://github.com/owner/repo', deps)

      expect(result.ok).toBe(true)
      if (result.ok) expect(result.files).toHaveLength(200)
    })
  })
})

describe('importRepoForUser', () => {
  const url = 'https://github.com/owner/repo'

  describe('first import', () => {
    it('saves the kept files for the signed in user in their original order', async () => {
      const deps = fakeDepsWithStore({
        ok: true,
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
      expect(deps.repos.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', kept)
      expect(result).toEqual({
        ok: true,
        reused: false,
        repo: { id: 'repo-1', owner: 'owner', name: 'repo', files: kept },
      })
    })

    it('looks up an existing repo for this user before calling GitHub', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(1) })

      await importRepoForUser('user-1', url, deps)

      expect(deps.repos.findForUser).toHaveBeenCalledWith('user-1', 'owner', 'repo')
      expect(deps.repos.findForUser.mock.invocationCallOrder[0]).toBeLessThan(
        deps.fetchRepoTree.mock.invocationCallOrder[0],
      )
    })

    it('accepts and saves exactly 200 kept files', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(200) })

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
        files: [{ path: 'src/index.ts', size: 5 }],
      }
      const deps = fakeDepsWithStore(
        { ok: true, files: files(3) },
        fakeStore([{ userId: 'user-1', repo: saved }]),
      )

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({ ok: true, reused: true, repo: saved })
      expect(deps.fetchRepoTree).not.toHaveBeenCalled()
      expect(deps.repos.create).not.toHaveBeenCalled()
    })

    it('reuses the record when the same repo is imported twice', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(2) })

      const first = await importRepoForUser('user-1', url, deps)
      const second = await importRepoForUser('user-1', `${url}.git`, deps)

      expect(second).toEqual({ ok: true, reused: true, repo: first.ok && first.repo })
      expect(deps.fetchRepoTree).toHaveBeenCalledOnce()
      expect(deps.repos.create).toHaveBeenCalledOnce()
    })

    it('treats owner and name case insensitively and stores them lowercased', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(1) })

      const first = await importRepoForUser('user-1', 'https://github.com/Owner/Repo', deps)
      const second = await importRepoForUser('user-1', 'https://github.com/owner/repo', deps)

      expect(deps.repos.create).toHaveBeenCalledWith('user-1', 'owner', 'repo', files(1))
      expect(first).toMatchObject({
        ok: true,
        reused: false,
        repo: { owner: 'owner', name: 'repo' },
      })
      expect(second).toMatchObject({ ok: true, reused: true })
      expect(deps.repos.create).toHaveBeenCalledOnce()
    })

    it('keeps a separate record per user for the same repo', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(1) })

      const mine = await importRepoForUser('user-1', url, deps)
      const theirs = await importRepoForUser('user-2', url, deps)

      expect(theirs).toMatchObject({ ok: true, reused: false })
      expect(theirs.ok && theirs.repo.id).not.toBe(mine.ok && mine.repo.id)
      expect(deps.repos.findForUser).toHaveBeenLastCalledWith('user-2', 'owner', 'repo')
      expect(deps.repos.create).toHaveBeenLastCalledWith('user-2', 'owner', 'repo', files(1))
    })
  })

  describe('rejections create no record', () => {
    it('an invalid URL returns the rule error without touching the store or GitHub', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(1) })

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
      const deps = fakeDepsWithStore({ ok: true, files: [{ path: 'yarn.lock', size: 10 }] })

      const result = await importRepoForUser('user-1', url, deps)

      expect(result).toEqual({ ok: false, error: 'No supported source files found.' })
      expect(deps.repos.create).not.toHaveBeenCalled()
    })

    it('a repo with more than 200 kept files returns the count and the limit', async () => {
      const deps = fakeDepsWithStore({ ok: true, files: files(201) })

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
