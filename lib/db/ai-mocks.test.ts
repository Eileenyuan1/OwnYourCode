// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { AnswerWrite } from '@/lib/services/ai-mock'
import { createAiMockStore } from './ai-mocks'
import { createKnowledgeMapStore } from './knowledge-maps'
import { createRepoStore } from './repos'
import { createTestDb } from './test-db'

const CANDIDATE = 'candidate-1'
const OTHER_USER = 'other-1'

let pg: PGlite
let db: PrismaClient
let store: ReturnType<typeof createAiMockStore>
let repoId: string
let authId: string
let dbTopicId: string
let sessionId: string
let otherSessionId: string

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createAiMockStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "Repo" CASCADE')
  const repo = await createRepoStore(db).create(CANDIDATE, 'own', 'app', 'a'.repeat(40), [
    { path: 'src/auth.ts', size: 10 },
    { path: 'src/db.ts', size: 10 },
  ])
  repoId = repo.id
  await createKnowledgeMapStore(db).saveTopics(repoId, [
    { title: 'Auth', summary: 'Auth.', citations: [{ path: 'src/auth.ts' }] },
    { title: 'Database', summary: 'Database.', citations: [{ path: 'src/db.ts' }] },
  ])
  const topics = await db.knowledgeTopic.findMany({
    where: { repoId },
    orderBy: { position: 'asc' },
  })
  authId = topics[0].id
  dbTopicId = topics[1].id

  const question = (id: string) => ({
    id,
    topicId: authId,
    prompt: `${id}?`,
    citations: [{ path: 'src/auth.ts' }],
  })
  sessionId = await store.create(repoId, CANDIDATE, [question('q1')])
  otherSessionId = await store.create(repoId, CANDIDATE, [question('other-q1')])
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

const write = (questionId: string): AnswerWrite => ({
  questionId,
  stage: 'answer',
  answer: {
    text: 'A session cookie.',
    verdict: 'consistent',
    feedback: 'Matches the code.',
    citation: { path: 'src/auth.ts' },
  },
})

const mastery = () =>
  db.mastery.findUnique({ where: { userId_topicId: { userId: CANDIDATE, topicId: authId } } })

const savedAnswer = async (questionId: string) =>
  (await db.aiMockQuestion.findUniqueOrThrow({ where: { id: questionId } })).answer

describe('createAiMockStore recordAnswer (§5.2, §5.3, #14)', () => {
  it('saves on the current version and rejects the same stale version without writing', async () => {
    const update = { topicId: authId, outcome: 'consistent' } as const

    expect(
      await store.recordAnswer(sessionId, 0, 'in_progress', write('q1'), CANDIDATE, update),
    ).toBe(true)

    const stored = await store.findByIdForCandidate(CANDIDATE, sessionId)
    expect(stored?.version).toBe(1)
    expect(stored?.questions[0].answer?.text).toBe('A session cookie.')
    expect(await mastery()).toMatchObject({ score: 10, attempts: 1 })

    await db.aiMockQuestion.update({ where: { id: 'q1' }, data: { answer: null } })
    await db.mastery.deleteMany()

    expect(
      await store.recordAnswer(sessionId, 0, 'in_progress', write('q1'), CANDIDATE, update),
    ).toBe(false)

    expect((await store.findByIdForCandidate(CANDIDATE, sessionId))?.version).toBe(1)
    expect(await savedAnswer('q1')).toBeNull()
    expect(await mastery()).toBeNull()
  })

  it('saves an answer without a mastery change when the update is null (§5.2)', async () => {
    expect(
      await store.recordAnswer(
        sessionId,
        0,
        'in_progress',
        { ...write('q1'), followUpPrompt: 'Which file?' },
        CANDIDATE,
        null,
      ),
    ).toBe(true)

    expect(await savedAnswer('q1')).toBe('A session cookie.')
    expect(await mastery()).toBeNull()
  })

  it('rolls back when the question belongs to another session', async () => {
    await expect(
      store.recordAnswer(sessionId, 0, 'in_progress', write('other-q1'), CANDIDATE, {
        topicId: authId,
        outcome: 'consistent',
      }),
    ).rejects.toThrow()

    expect((await store.findByIdForCandidate(CANDIDATE, sessionId))?.version).toBe(0)
    expect((await store.findByIdForCandidate(CANDIDATE, otherSessionId))?.version).toBe(0)
    expect(await savedAnswer('other-q1')).toBeNull()
    expect(await mastery()).toBeNull()
  })

  it("writes nothing when the candidate is not the session's (A01)", async () => {
    expect(
      await store.recordAnswer(sessionId, 0, 'in_progress', write('q1'), OTHER_USER, {
        topicId: authId,
        outcome: 'consistent',
      }),
    ).toBe(false)

    expect((await store.findByIdForCandidate(CANDIDATE, sessionId))?.version).toBe(0)
    expect(await savedAnswer('q1')).toBeNull()
    expect(await db.mastery.count()).toBe(0)
  })
})

describe('createAiMockStore findByIdForCandidate (A01, #14)', () => {
  it("loads the candidate's own session and returns null for anyone else", async () => {
    expect((await store.findByIdForCandidate(CANDIDATE, sessionId))?.id).toBe(sessionId)
    expect(await store.findByIdForCandidate(OTHER_USER, sessionId)).toBeNull()
    expect(await store.findByIdForCandidate(CANDIDATE, 'missing')).toBeNull()
  })
})

describe('createAiMockStore findTopicMastery (§5.2, A01, #14)', () => {
  it("returns only this user's scores, with 0 and 0 attempts where there is no row", async () => {
    await db.mastery.createMany({
      data: [
        { userId: CANDIDATE, topicId: authId, score: 30, attempts: 3 },
        { userId: OTHER_USER, topicId: authId, score: 90, attempts: 9 },
        { userId: OTHER_USER, topicId: dbTopicId, score: 50, attempts: 5 },
      ],
    })

    expect(await store.findTopicMastery(CANDIDATE, repoId)).toEqual([
      { topicId: authId, title: 'Auth', mastery: { score: 30, attempts: 3 } },
      { topicId: dbTopicId, title: 'Database', mastery: { score: 0, attempts: 0 } },
    ])
  })
})
