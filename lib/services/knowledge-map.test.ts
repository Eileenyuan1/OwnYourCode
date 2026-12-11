import { describe, expect, it, vi } from 'vitest'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import type { SavedRepo } from './import-repo'
import {
  createKnowledgeMap,
  getKnowledgeMap,
  type KnowledgeMapDeps,
  type KnowledgeMapStore,
} from './knowledge-map'

const SHA = '0123456789abcdef0123456789abcdef01234567'

const repo: SavedRepo = {
  id: 'repo-1',
  owner: 'own',
  name: 'app',
  commitSha: SHA,
  files: [
    { path: 'src/auth.ts', size: 10 },
    { path: 'README.md', size: 5 },
  ],
}

const topics: KnowledgeTopic[] = Array.from({ length: 4 }, (_, i) => ({
  title: `Topic ${i + 1}`,
  summary: 'How it works.',
  citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 2 }],
}))

const contents: RepoSnapshot = new Map([
  ['src/auth.ts', 'a\nb'],
  ['README.md', '# app'],
])

function memoryStore(saved: { topics?: KnowledgeTopic[]; contents?: RepoSnapshot } = {}) {
  let savedTopics = saved.topics ?? null
  let savedContents: RepoSnapshot = saved.contents ?? new Map()
  const store: KnowledgeMapStore = {
    findTopics: vi.fn(async () => savedTopics),
    saveTopics: vi.fn(async (_repoId, t) => (savedTopics = t)),
    getFileContents: vi.fn(async () => savedContents),
    saveFileContents: vi.fn(async (_repoId, c) => {
      savedContents = c
    }),
  }
  return store
}

function deps(overrides: Partial<KnowledgeMapDeps> = {}): KnowledgeMapDeps {
  return {
    repos: {
      getByIdForUser: vi.fn(async (userId, repoId) =>
        userId === 'user-1' && repoId === 'repo-1' ? repo : null,
      ),
    },
    maps: memoryStore(),
    fetchFileContents: vi.fn(async () => ({ ok: true as const, repo: contents })),
    generate: vi.fn(async () => ({ ok: true as const, topics })),
    ...overrides,
  }
}

describe('getKnowledgeMap', () => {
  it('returns the repo and null when no map is saved yet', async () => {
    expect(await getKnowledgeMap('user-1', 'repo-1', deps())).toEqual({
      ok: true,
      repo,
      topics: null,
    })
  })

  it('returns the saved map', async () => {
    const d = deps({ maps: memoryStore({ topics }) })

    expect(await getKnowledgeMap('user-1', 'repo-1', d)).toEqual({ ok: true, repo, topics })
  })

  it("treats another user's repo as missing (A01)", async () => {
    const d = deps({ maps: memoryStore({ topics }) })

    expect(await getKnowledgeMap('user-2', 'repo-1', d)).toEqual({
      ok: false,
      error: 'Repo not found.',
      notFound: true,
    })
    expect(d.maps.findTopics).not.toHaveBeenCalled()
  })
})

describe('createKnowledgeMap', () => {
  it('downloads the files, saves their text, generates the map, and saves it', async () => {
    const d = deps()

    expect(await createKnowledgeMap('user-1', 'repo-1', d)).toEqual({ ok: true, topics })
    expect(d.fetchFileContents).toHaveBeenCalledWith('own', 'app', SHA, [
      'src/auth.ts',
      'README.md',
    ])
    expect(d.maps.saveFileContents).toHaveBeenCalledWith('repo-1', contents)
    expect(d.generate).toHaveBeenCalledWith(contents)
    expect(d.maps.saveTopics).toHaveBeenCalledWith('repo-1', topics)
  })

  it('reuses a saved map without downloading or calling Claude (generated once per repo)', async () => {
    const d = deps({ maps: memoryStore({ topics }) })

    expect(await createKnowledgeMap('user-1', 'repo-1', d)).toEqual({ ok: true, topics })
    expect(d.fetchFileContents).not.toHaveBeenCalled()
    expect(d.generate).not.toHaveBeenCalled()
  })

  it('uses saved file text instead of downloading again', async () => {
    const d = deps({ maps: memoryStore({ contents }) })

    await createKnowledgeMap('user-1', 'repo-1', d)

    expect(d.fetchFileContents).not.toHaveBeenCalled()
    expect(d.generate).toHaveBeenCalledWith(contents)
  })

  it("refuses another user's repo before any download or Claude call (A01)", async () => {
    const d = deps()

    expect(await createKnowledgeMap('user-2', 'repo-1', d)).toEqual({
      ok: false,
      error: 'Repo not found.',
      notFound: true,
    })
    expect(d.fetchFileContents).not.toHaveBeenCalled()
    expect(d.generate).not.toHaveBeenCalled()
  })

  it('returns the download error and saves nothing', async () => {
    const d = deps({
      fetchFileContents: vi.fn(async () => ({ ok: false as const, error: 'GitHub is down.' })),
    })

    expect(await createKnowledgeMap('user-1', 'repo-1', d)).toEqual({
      ok: false,
      error: 'GitHub is down.',
    })
    expect(d.maps.saveFileContents).not.toHaveBeenCalled()
    expect(d.generate).not.toHaveBeenCalled()
  })

  it('keeps the downloaded text but saves no map when generation fails', async () => {
    const d = deps({
      generate: vi.fn(async () => ({ ok: false as const, error: 'Please try again.' })),
    })

    expect(await createKnowledgeMap('user-1', 'repo-1', d)).toEqual({
      ok: false,
      error: 'Please try again.',
    })
    expect(d.maps.saveFileContents).toHaveBeenCalled()
    expect(d.maps.saveTopics).not.toHaveBeenCalled()
  })

  describe('a repo saved before #27, with no commit SHA', () => {
    const legacy: SavedRepo = { ...repo, commitSha: '' }
    const legacyRepos = { getByIdForUser: vi.fn(async () => legacy) }

    it('asks the user to import again and never downloads from HEAD', async () => {
      const d = deps({ repos: legacyRepos })

      expect(await createKnowledgeMap('user-1', 'repo-1', d)).toEqual({
        ok: false,
        error: expect.stringMatching(/import .* again/i),
      })
      expect(d.fetchFileContents).not.toHaveBeenCalled()
      expect(d.generate).not.toHaveBeenCalled()
      expect(d.maps.saveFileContents).not.toHaveBeenCalled()
    })

    it('still builds the map from file text it already saved', async () => {
      const d = deps({ repos: legacyRepos, maps: memoryStore({ contents }) })

      expect(await createKnowledgeMap('user-1', 'repo-1', d)).toEqual({ ok: true, topics })
      expect(d.fetchFileContents).not.toHaveBeenCalled()
    })
  })

  it('returns the map another request saved first', async () => {
    const maps = memoryStore()
    const winner = [...topics].reverse()
    maps.saveTopics = vi.fn(async () => winner)

    expect(await createKnowledgeMap('user-1', 'repo-1', deps({ maps }))).toEqual({
      ok: true,
      topics: winner,
    })
  })
})
