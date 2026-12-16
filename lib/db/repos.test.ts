// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { createTestDb } from './test-db'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { RepoFile } from '@/lib/rules/repo-import'
import { createRepoStore, lazyRepoStore, type DbRepoStore } from './repos'

let pg: PGlite
let db: PrismaClient
let store: DbRepoStore

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createRepoStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "KnowledgeTopic", "RepoFile", "Repo" CASCADE')
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

const SHA = '0123456789abcdef0123456789abcdef01234567'
const NEW_SHA = 'fedcba9876543210fedcba9876543210fedcba98'

const keptFiles: RepoFile[] = [
  { path: 'src/z.ts', size: 30 },
  { path: 'README.md', size: 10 },
  { path: 'src/a.ts', size: 20 },
]

function files(count: number): RepoFile[] {
  return Array.from({ length: count }, (_, i) => ({ path: `src/file-${i}.ts`, size: i }))
}

describe('createRepoStore', () => {
  describe('create and findForUser', () => {
    it('returns null when the user has not saved the repo', async () => {
      expect(await store.findForUser('user-1', 'owner', 'repo')).toBeNull()
    })

    it('saves a repo and finds it again with the files in their original order', async () => {
      const created = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      expect(created).toEqual({
        id: expect.any(String),
        owner: 'owner',
        name: 'repo',
        commitSha: SHA,
        files: keptFiles,
      })
      expect(await store.findForUser('user-1', 'owner', 'repo')).toEqual(created)
    })

    it('keeps the order of 200 files, past where text sorting would differ', async () => {
      await store.create('user-1', 'owner', 'repo', SHA, files(200))

      const found = await store.findForUser('user-1', 'owner', 'repo')

      expect(found?.files).toEqual(files(200))
    })

    it('stores each file with its position and no content yet', async () => {
      const created = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      const rows = await db.repoFile.findMany({
        where: { repoId: created.id },
        orderBy: { position: 'asc' },
        select: { path: true, position: true, content: true },
      })

      expect(rows).toEqual([
        { path: 'src/z.ts', position: 0, content: null },
        { path: 'README.md', position: 1, content: null },
        { path: 'src/a.ts', position: 2, content: null },
      ])
    })

    it("does not find another user's repo", async () => {
      await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      expect(await store.findForUser('user-2', 'owner', 'repo')).toBeNull()
    })

    it('saves the same repo separately for two users', async () => {
      const mine = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)
      const theirs = await store.create('user-2', 'owner', 'repo', SHA, files(1))

      expect(theirs.id).not.toBe(mine.id)
      expect(await db.repo.count()).toBe(2)
    })
  })

  describe('a second create for the same user, owner, and name', () => {
    it('returns the existing repo and stores no duplicate', async () => {
      const first = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      const second = await store.create('user-1', 'owner', 'repo', SHA, files(5))

      expect(second).toEqual(first)
      expect(await db.repo.count()).toBe(1)
      expect(await db.repoFile.count()).toBe(keptFiles.length)
    })

    it('resolves two concurrent creates to one record', async () => {
      const [a, b] = await Promise.all([
        store.create('user-1', 'owner', 'repo', SHA, keptFiles),
        store.create('user-1', 'owner', 'repo', SHA, keptFiles),
      ])

      expect(a.id).toBe(b.id)
      expect(await db.repo.count()).toBe(1)
    })
  })

  describe('getByIdForUser (A01)', () => {
    it('returns the repo to the user who saved it', async () => {
      const created = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      expect(await store.getByIdForUser('user-1', created.id)).toEqual(created)
    })

    it("returns null for another user's repo, the same as a missing one", async () => {
      const created = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      expect(await store.getByIdForUser('user-2', created.id)).toBeNull()
      expect(await store.getByIdForUser('user-1', 'missing-id')).toBeNull()
    })
  })

  describe('listForUser (home page)', () => {
    it('returns an empty list when the user has no repos', async () => {
      expect(await store.listForUser('user-1')).toEqual([])
    })

    it("lists only this user's repos, newest import first, with the kept file count", async () => {
      const older = await store.create('user-1', 'owner', 'old', SHA, keptFiles)
      const newer = await store.create('user-1', 'owner', 'new', SHA, files(2))
      await store.create('user-2', 'owner', 'theirs', SHA, keptFiles)
      await db.repo.update({ where: { id: older.id }, data: { createdAt: new Date('2026-01-01') } })
      await db.repo.update({ where: { id: newer.id }, data: { createdAt: new Date('2026-02-01') } })

      expect(await store.listForUser('user-1')).toEqual([
        { id: newer.id, owner: 'owner', name: 'new', fileCount: 2 },
        { id: older.id, owner: 'owner', name: 'old', fileCount: 3 },
      ])
    })
  })

  describe('refresh, for a repo saved before #27 with no commit SHA', () => {
    /** A row as the #27 migration leaves it: an empty SHA, some file text, and a map. */
    async function legacyRepo(userId = 'user-1') {
      const created = await store.create(userId, 'owner', 'repo', SHA, keptFiles)
      await db.repo.update({ where: { id: created.id }, data: { commitSha: '' } })
      await db.repoFile.updateMany({ where: { repoId: created.id }, data: { content: 'old' } })
      await db.knowledgeTopic.create({
        data: {
          repoId: created.id,
          position: 0,
          title: 'T',
          summary: 'S',
          citations: ['src/a.ts'],
        },
      })
      return created
    }

    it('saves the SHA and replaces the files, in their new order', async () => {
      const legacy = await legacyRepo()

      const refreshed = await store.refresh('user-1', legacy.id, NEW_SHA, files(3))

      const expected = { ...legacy, commitSha: NEW_SHA, files: files(3) }
      expect(refreshed).toEqual(expected)
      expect(await store.getByIdForUser('user-1', legacy.id)).toEqual(expected)
    })

    it('drops the old file text and map, which came from an unpinned snapshot', async () => {
      const legacy = await legacyRepo()

      await store.refresh('user-1', legacy.id, NEW_SHA, files(2))

      expect(await db.repoFile.count({ where: { content: { not: null } } })).toBe(0)
      expect(await db.knowledgeTopic.count()).toBe(0)
    })

    it('leaves a repo that already has a SHA unchanged (a concurrent refresh won)', async () => {
      const created = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

      expect(await store.refresh('user-1', created.id, NEW_SHA, files(2))).toEqual(created)
      expect(await db.repoFile.count()).toBe(keptFiles.length)
    })

    it("refuses another user's repo and changes nothing (A01)", async () => {
      const legacy = await legacyRepo('user-1')

      await expect(store.refresh('user-2', legacy.id, NEW_SHA, files(2))).rejects.toThrow()

      const row = await db.repo.findUniqueOrThrow({ where: { id: legacy.id } })
      expect(row.commitSha).toBe('')
      expect(await db.repoFile.count({ where: { repoId: legacy.id } })).toBe(keptFiles.length)
      expect(await db.knowledgeTopic.count()).toBe(1)
    })
  })

  it('deletes the files when their repo is deleted', async () => {
    const created = await store.create('user-1', 'owner', 'repo', SHA, keptFiles)

    await db.repo.delete({ where: { id: created.id } })

    expect(await db.repoFile.count()).toBe(0)
  })
})

describe('lazyRepoStore', () => {
  it('does not ask for a client until a method is used', () => {
    const getClient = vi.fn(() => db)

    lazyRepoStore(getClient)

    expect(getClient).not.toHaveBeenCalled()
  })

  it('asks once, then saves and reads through that client', async () => {
    const getClient = vi.fn(() => db)
    const lazy = lazyRepoStore(getClient)

    const created = await lazy.create('user-1', 'owner', 'repo', SHA, keptFiles)

    expect(await lazy.findForUser('user-1', 'owner', 'repo')).toEqual(created)
    expect(await lazy.getByIdForUser('user-1', created.id)).toEqual(created)
    expect(await lazy.refresh('user-1', created.id, NEW_SHA, files(1))).toEqual(created)
    expect(await lazy.listForUser('user-1')).toEqual([
      { id: created.id, owner: 'owner', name: 'repo', fileCount: 3 },
    ])
    expect(getClient).toHaveBeenCalledOnce()
  })
})
