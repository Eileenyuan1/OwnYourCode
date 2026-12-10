// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { Lesson } from '@/lib/rules/learn'
import { createKnowledgeMapStore } from './knowledge-maps'
import { createLessonStore } from './lessons'
import { createRepoStore } from './repos'
import { createTestDb } from './test-db'

let pg: PGlite
let db: PrismaClient
let store: ReturnType<typeof createLessonStore>
let repoId: string

const lesson: Lesson = {
  explanation: 'Sessions are JWTs.',
  citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 2 }, { path: 'README.md' }],
  quiz: [
    {
      question: 'Q1',
      options: ['a', 'b', 'c'],
      answerIndex: 1,
      citations: [{ path: 'src/auth.ts', startLine: 2, endLine: 2 }],
    },
    {
      question: 'Q2',
      options: ['a', 'b', 'c', 'd'],
      answerIndex: 3,
      citations: [{ path: 'README.md' }],
    },
  ],
}

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createLessonStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "Repo" CASCADE')
  const repo = await createRepoStore(db).create('user-1', 'own', 'app', [
    { path: 'src/auth.ts', size: 10 },
    { path: 'README.md', size: 5 },
  ])
  repoId = repo.id
  await createKnowledgeMapStore(db).saveTopics(repoId, [
    { title: 'Auth', summary: 'JWT.', citations: [{ path: 'src/auth.ts' }] },
    { title: 'Docs', summary: 'Readme.', citations: [{ path: 'README.md' }] },
  ])
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

describe('createLessonStore', () => {
  it('finds a topic by its position in the map, with its id', async () => {
    expect(await store.findTopic(repoId, 1)).toEqual({
      id: expect.any(String),
      title: 'Docs',
      summary: 'Readme.',
      citations: [{ path: 'README.md' }],
    })
  })

  it('returns null for a position past the end of the map or another repo', async () => {
    expect(await store.findTopic(repoId, 2)).toBeNull()
    expect(await store.findTopic('other-repo', 0)).toBeNull()
  })

  it('returns null before a lesson is saved, then the saved lesson', async () => {
    const topic = (await store.findTopic(repoId, 0))!

    expect(await store.findLesson(topic.id)).toBeNull()
    expect(await store.saveLesson(topic.id, lesson)).toEqual(lesson)
    expect(await store.findLesson(topic.id)).toEqual(lesson)
  })

  it('keeps the first lesson when a second is saved for the same topic (double click)', async () => {
    const topic = (await store.findTopic(repoId, 0))!
    await store.saveLesson(topic.id, lesson)

    const second = await store.saveLesson(topic.id, { ...lesson, explanation: 'Other.' })

    expect(second).toEqual(lesson)
  })

  it('claims the first quiz attempt once per user and topic', async () => {
    const topic = (await store.findTopic(repoId, 0))!

    expect(await store.claimFirstAttempt('user-1', topic.id)).toBe(true)
    expect(await store.claimFirstAttempt('user-1', topic.id)).toBe(false)
    expect(await store.claimFirstAttempt('user-2', topic.id)).toBe(true)
  })

  it('releases a claimed attempt so the next submit counts again', async () => {
    const topic = (await store.findTopic(repoId, 0))!
    await store.claimFirstAttempt('user-1', topic.id)

    await store.releaseAttempt('user-1', topic.id)

    expect(await store.claimFirstAttempt('user-1', topic.id)).toBe(true)
  })

  it('lets only one of two simultaneous first attempts through', async () => {
    const topic = (await store.findTopic(repoId, 0))!

    const claims = await Promise.all([
      store.claimFirstAttempt('user-1', topic.id),
      store.claimFirstAttempt('user-1', topic.id),
    ])

    expect(claims.sort()).toEqual([false, true])
  })

  it('deletes lessons with their repo', async () => {
    const topic = (await store.findTopic(repoId, 0))!
    await store.saveLesson(topic.id, lesson)
    await store.claimFirstAttempt('user-1', topic.id)

    await db.repo.delete({ where: { id: repoId } })

    expect(await db.lesson.count()).toBe(0)
    expect(await db.quizAttempt.count()).toBe(0)
  })
})
