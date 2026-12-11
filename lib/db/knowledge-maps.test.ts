// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { createTestDb } from './test-db'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import type { KnowledgeMapStore } from '@/lib/services/knowledge-map'
import { createKnowledgeMapStore } from './knowledge-maps'
import { createRepoStore } from './repos'

let pg: PGlite
let db: PrismaClient
let store: KnowledgeMapStore
let repoId: string

const topics: KnowledgeTopic[] = [
  {
    title: 'Auth',
    summary: 'JWT sessions.',
    citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 2 }],
  },
  { title: 'Docs', summary: 'Readme.', citations: [{ path: 'README.md' }] },
]

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createKnowledgeMapStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "KnowledgeTopic", "RepoFile", "Repo" CASCADE')
  const repo = await createRepoStore(db).create(
    'user-1',
    'own',
    'app',
    '0123456789abcdef0123456789abcdef01234567',
    [
      { path: 'src/auth.ts', size: 10 },
      { path: 'README.md', size: 5 },
    ],
  )
  repoId = repo.id
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

describe('createKnowledgeMapStore', () => {
  it('returns null before a map is saved', async () => {
    expect(await store.findTopics(repoId)).toBeNull()
  })

  it('saves topics and reads them back in order with their citations', async () => {
    await store.saveTopics(repoId, topics)

    expect(await store.findTopics(repoId)).toEqual(topics)
  })

  it('keeps the first map when a second save races it', async () => {
    await store.saveTopics(repoId, topics)

    expect(await store.saveTopics(repoId, [...topics].reverse())).toEqual(topics)
    expect(await store.findTopics(repoId)).toEqual(topics)
  })

  it('saves file text and reads back only files that have text, in tree order', async () => {
    expect((await store.getFileContents(repoId)).size).toBe(0)

    await store.saveFileContents(repoId, new Map([['README.md', '# app']]))

    expect(await store.getFileContents(repoId)).toEqual(new Map([['README.md', '# app']]))
  })

  it('deletes the map with its repo', async () => {
    await store.saveTopics(repoId, topics)
    await db.repo.delete({ where: { id: repoId } })

    expect(await db.knowledgeTopic.count()).toBe(0)
  })
})
