// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import {
  applyOutcome,
  INITIAL_MASTERY,
  type Mastery,
  type MasteryOutcome,
} from '@/lib/rules/mastery'
import type { MasteryUpdate } from '@/lib/services/learn'
import { createKnowledgeMapStore } from './knowledge-maps'
import { applyOutcomesAtomically, createMasteryStore } from './mastery'
import { createRepoStore } from './repos'
import { createTestDb } from './test-db'

let pg: PGlite
let db: PrismaClient
let store: ReturnType<typeof createMasteryStore>
let repoId: string
let otherRepoId: string
/** Topic ids of the main repo, by position. */
let topics: string[]
let otherTopic: string

async function seedRepo(name: string, titles: string[]) {
  const repo = await createRepoStore(db).create('user-1', 'own', name, 'a'.repeat(40), [
    { path: 'src/a.ts', size: 10 },
  ])
  await createKnowledgeMapStore(db).saveTopics(
    repo.id,
    titles.map((title) => ({ title, summary: `${title}.`, citations: [{ path: 'src/a.ts' }] })),
  )
  const rows = await db.knowledgeTopic.findMany({
    where: { repoId: repo.id },
    orderBy: { position: 'asc' },
  })
  return { repoId: repo.id, topicIds: rows.map((row) => row.id) }
}

const updatesFor = (topicId: string, ...outcomes: MasteryUpdate['outcome'][]) =>
  outcomes.map((outcome) => ({ topicId, outcome }))

const row = (userId: string, topicId: string) =>
  db.mastery.findUnique({ where: { userId_topicId: { userId, topicId } } })

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createMasteryStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "Repo" CASCADE')
  const main = await seedRepo('app', ['Auth', 'Database', 'API', 'Tests'])
  repoId = main.repoId
  topics = main.topicIds
  const other = await seedRepo('other', ['Other'])
  otherRepoId = other.repoId
  otherTopic = other.topicIds[0]
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

describe('createMasteryStore record (§5.2, #12)', () => {
  it('starts a new topic at 0, applies each outcome in order, and saves one attempt', async () => {
    expect(await store.record('user-1', updatesFor(topics[0], 'correct', 'incorrect'))).toBe(true)

    expect(await row('user-1', topics[0])).toMatchObject({ score: 0, attempts: 2 })
    expect(await db.quizAttempt.count({ where: { userId: 'user-1', topicId: topics[0] } })).toBe(1)
  })

  it('returns false for a second record on the same topic and leaves the score alone', async () => {
    await store.record('user-1', updatesFor(topics[0], 'correct', 'correct'))

    expect(await store.record('user-1', updatesFor(topics[0], 'correct', 'correct'))).toBe(false)
    expect(await row('user-1', topics[0])).toMatchObject({ score: 20, attempts: 2 })
    expect(await db.quizAttempt.count({ where: { userId: 'user-1' } })).toBe(1)
  })

  it('clamps the score at 100 after eleven correct answers', async () => {
    const elevenCorrect = Array<'correct'>(11).fill('correct')

    await store.record('user-1', updatesFor(topics[0], ...elevenCorrect))

    expect(await row('user-1', topics[0])).toMatchObject({ score: 100, attempts: 11 })
  })

  it('keeps each user separate', async () => {
    await store.record('user-1', updatesFor(topics[0], 'correct'))

    expect(await store.record('user-2', updatesFor(topics[0], 'partial'))).toBe(true)
    expect(await row('user-1', topics[0])).toMatchObject({ score: 10, attempts: 1 })
    expect(await row('user-2', topics[0])).toMatchObject({ score: 3, attempts: 1 })
  })

  it('records several topics at once, and is true while one of them is new', async () => {
    await store.record('user-1', updatesFor(topics[0], 'correct'))

    expect(
      await store.record('user-1', [
        ...updatesFor(topics[1], 'unclear'),
        ...updatesFor(topics[0], 'correct'),
        ...updatesFor(topics[1], 'consistent'),
      ]),
    ).toBe(true)
    expect(await row('user-1', topics[0])).toMatchObject({ score: 10, attempts: 1 })
    expect(await row('user-1', topics[1])).toMatchObject({ score: 13, attempts: 2 })
  })

  it('rolls back on a foreign key failure and leaves no attempt or score behind', async () => {
    await expect(
      store.record('user-1', [
        ...updatesFor(topics[0], 'correct'),
        ...updatesFor('missing-topic', 'correct'),
      ]),
    ).rejects.toThrow()

    expect(await db.quizAttempt.count()).toBe(0)
    expect(await db.mastery.count()).toBe(0)
    // The first attempt is still free after the rollback.
    expect(await store.record('user-1', updatesFor(topics[0], 'correct'))).toBe(true)
  })
})

describe('createMasteryStore weakTopics (PRD F6, #12)', () => {
  it('lists attempted topics below 40, lowest score first, with title and position', async () => {
    await store.record('user-1', updatesFor(topics[2], 'correct', 'correct', 'partial'))
    await store.record('user-1', updatesFor(topics[1], 'incorrect'))

    expect(await store.weakTopics('user-1', repoId)).toEqual([
      { id: topics[1], title: 'Database', position: 1, score: 0, attempts: 1 },
      { id: topics[2], title: 'API', position: 2, score: 23, attempts: 3 },
    ])
  })

  it('does not count a score of exactly 40 as weak', async () => {
    await store.record('user-1', updatesFor(topics[0], 'correct', 'correct', 'correct', 'correct'))

    expect(await store.weakTopics('user-1', repoId)).toEqual([])
  })

  it('does not count a topic with no attempts as weak', async () => {
    expect(await store.weakTopics('user-1', repoId)).toEqual([])
  })

  it("excludes another repo's topics and another user's scores", async () => {
    await store.record('user-1', updatesFor(otherTopic, 'incorrect'))
    await store.record('user-2', updatesFor(topics[0], 'incorrect'))

    expect(await store.weakTopics('user-1', repoId)).toEqual([])
    expect(await store.weakTopics('user-1', otherRepoId)).toEqual([
      { id: otherTopic, title: 'Other', position: 0, score: 0, attempts: 1 },
    ])
  })
})

describe('applyOutcomesAtomically (§5.2)', () => {
  const run = (userId: string, topicId: string, outcomes: MasteryOutcome[]) =>
    db.$transaction((tx) => applyOutcomesAtomically(tx, userId, topicId, outcomes))

  it.each<[string, Mastery | null, MasteryOutcome[]]>([
    ['a new topic', null, ['correct', 'partial']],
    ['clamping at 100 between outcomes', { score: 95, attempts: 4 }, ['correct', 'incorrect']],
    ['clamping at 0 between outcomes', { score: 5, attempts: 1 }, ['contradicts', 'unclear']],
    ['eleven correct answers', null, Array<MasteryOutcome>(11).fill('consistent')],
  ])('matches applyOutcome in order for %s', async (_, seed, outcomes) => {
    if (seed) await db.mastery.create({ data: { userId: 'user-1', topicId: topics[0], ...seed } })

    await run('user-1', topics[0], outcomes)

    const expected = outcomes.reduce<Mastery>(applyOutcome, seed ?? INITIAL_MASTERY)
    expect(await row('user-1', topics[0])).toMatchObject(expected)
  })

  it('writes nothing for no outcomes', async () => {
    await run('user-1', topics[0], [])
    expect(await row('user-1', topics[0])).toBeNull()
  })

  // PGlite has a single connection, so these two transactions run one after the other either
  // way. This checks that sequential writers add up; it cannot catch a lost update under real
  // concurrency (the old read then upsert passed it too). The row lock in Postgres covers that.
  it('applies two sequential writers to one topic, losing neither', async () => {
    await Promise.all([
      run('user-1', topics[0], ['correct']),
      run('user-1', topics[0], ['partial']),
    ])
    expect(await row('user-1', topics[0])).toMatchObject({ score: 13, attempts: 2 })
  })
})
