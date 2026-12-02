// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PrismaPGlite } from 'pglite-prisma-adapter'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PrismaClient } from '@/lib/generated/prisma/client'
import type { RepoFile } from '@/lib/rules/repo-import'
import { createRepoStore, lazyRepoStore, type DbRepoStore } from './repos'

// Real SQL on an in process Postgres, with the committed migrations applied in order.
const migrationsDir = join(process.cwd(), 'prisma', 'migrations')

function migrationSql(): string[] {
  return readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
}

let pg: PGlite
let db: PrismaClient
let store: DbRepoStore

beforeAll(async () => {
  pg = new PGlite()
  for (const sql of migrationSql()) await pg.exec(sql)
  db = new PrismaClient({ adapter: new PrismaPGlite(pg) })
  store = createRepoStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "RepoFile", "Repo" CASCADE')
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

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
      const created = await store.create('user-1', 'owner', 'repo', keptFiles)

      expect(created).toEqual({
        id: expect.any(String),
        owner: 'owner',
        name: 'repo',
        files: keptFiles,
      })
      expect(await store.findForUser('user-1', 'owner', 'repo')).toEqual(created)
    })

    it('keeps the order of 200 files, past where text sorting would differ', async () => {
      await store.create('user-1', 'owner', 'repo', files(200))

      const found = await store.findForUser('user-1', 'owner', 'repo')

      expect(found?.files).toEqual(files(200))
    })

    it('stores each file with its position and no content yet', async () => {
      const created = await store.create('user-1', 'owner', 'repo', keptFiles)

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
      await store.create('user-1', 'owner', 'repo', keptFiles)

      expect(await store.findForUser('user-2', 'owner', 'repo')).toBeNull()
    })

    it('saves the same repo separately for two users', async () => {
      const mine = await store.create('user-1', 'owner', 'repo', keptFiles)
      const theirs = await store.create('user-2', 'owner', 'repo', files(1))

      expect(theirs.id).not.toBe(mine.id)
      expect(await db.repo.count()).toBe(2)
    })
  })

  describe('a second create for the same user, owner, and name', () => {
    it('returns the existing repo and stores no duplicate', async () => {
      const first = await store.create('user-1', 'owner', 'repo', keptFiles)

      const second = await store.create('user-1', 'owner', 'repo', files(5))

      expect(second).toEqual(first)
      expect(await db.repo.count()).toBe(1)
      expect(await db.repoFile.count()).toBe(keptFiles.length)
    })

    it('resolves two concurrent creates to one record', async () => {
      const [a, b] = await Promise.all([
        store.create('user-1', 'owner', 'repo', keptFiles),
        store.create('user-1', 'owner', 'repo', keptFiles),
      ])

      expect(a.id).toBe(b.id)
      expect(await db.repo.count()).toBe(1)
    })
  })

  describe('getByIdForUser (A01)', () => {
    it('returns the repo to the user who saved it', async () => {
      const created = await store.create('user-1', 'owner', 'repo', keptFiles)

      expect(await store.getByIdForUser('user-1', created.id)).toEqual(created)
    })

    it("returns null for another user's repo, the same as a missing one", async () => {
      const created = await store.create('user-1', 'owner', 'repo', keptFiles)

      expect(await store.getByIdForUser('user-2', created.id)).toBeNull()
      expect(await store.getByIdForUser('user-1', 'missing-id')).toBeNull()
    })
  })

  it('deletes the files when their repo is deleted', async () => {
    const created = await store.create('user-1', 'owner', 'repo', keptFiles)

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

    const created = await lazy.create('user-1', 'owner', 'repo', keptFiles)

    expect(await lazy.findForUser('user-1', 'owner', 'repo')).toEqual(created)
    expect(await lazy.getByIdForUser('user-1', created.id)).toEqual(created)
    expect(getClient).toHaveBeenCalledOnce()
  })
})
