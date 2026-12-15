// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { PeerMockSession } from '@/lib/rules/peer-mock'
import { createKnowledgeMapStore } from './knowledge-maps'
import { createPeerMockStore } from './peer-mocks'
import { createRepoStore } from './repos'
import { createTestDb } from './test-db'

const CANDIDATE = 'candidate-1'
const INTERVIEWER = 'interviewer-1'
const EXPIRES_AT = new Date('2026-12-17T12:00:00Z')

let pg: PGlite
let db: PrismaClient
let store: ReturnType<typeof createPeerMockStore>
let topicId: string
let sessionId: string
/** The session as created: no interviewer yet, invite `hash-1` open. */
let initial: PeerMockSession

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createPeerMockStore(db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "Repo" CASCADE')
  const repo = await createRepoStore(db).create(CANDIDATE, 'own', 'app', 'a'.repeat(40), [
    { path: 'src/auth.ts', size: 10 },
  ])
  await createKnowledgeMapStore(db).saveTopics(repo.id, [
    { title: 'Auth', summary: 'Auth.', citations: [{ path: 'src/auth.ts' }] },
  ])
  topicId = (await db.knowledgeTopic.findFirstOrThrow({ where: { repoId: repo.id } })).id

  const questions = ['q1', 'q2'].map((id) => ({
    id,
    topicId,
    prompt: `${id}?`,
    referenceAnswer: `${id} answer.`,
    citations: [{ path: 'src/auth.ts' }],
  }))
  initial = {
    candidateId: CANDIDATE,
    interviewerId: null,
    status: 'not_started',
    invite: { token: 'hash-1', expiresAt: EXPIRES_AT },
    questions: questions.map(({ id }) => ({ id, topicId })),
    ratings: {},
  }
  sessionId = await store.create(repo.id, initial, questions)
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

const joinedAndRated = (): PeerMockSession => ({
  ...initial,
  interviewerId: INTERVIEWER,
  status: 'in_progress',
  ratings: { q1: { rating: 'correct', note: 'Clear.' } },
})

describe('createPeerMockStore save (§5.4, #15)', () => {
  it('accepts only the first of two saves on the same version', async () => {
    expect(await store.save(sessionId, 0, joinedAndRated())).toBe(true)

    const late: PeerMockSession = {
      ...initial,
      interviewerId: 'interviewer-2',
      status: 'in_progress',
      invite: { token: 'hash-2', expiresAt: EXPIRES_AT },
      ratings: { q2: { rating: 'incorrect' } },
    }
    expect(await store.save(sessionId, 0, late)).toBe(false)

    const stored = await store.findById(sessionId)
    expect(stored?.version).toBe(1)
    expect(stored?.session).toMatchObject({
      interviewerId: INTERVIEWER,
      invite: { token: 'hash-1', expiresAt: EXPIRES_AT },
      ratings: { q1: { rating: 'correct', note: 'Clear.' } },
    })
    expect(stored?.session.ratings).not.toHaveProperty('q2')
  })

  it('drops the old invite hash once a save revokes the interviewer and clears the invite', async () => {
    await store.save(sessionId, 0, joinedAndRated())

    expect(await store.save(sessionId, 1, { ...initial, interviewerId: null, invite: null })).toBe(
      true,
    )

    expect(await store.findByInviteHash('hash-1')).toBeNull()
  })
})

describe('createPeerMockStore complete (§5.2, §5.4, #15)', () => {
  const mastery = () =>
    db.mastery.findUnique({ where: { userId_topicId: { userId: CANDIDATE, topicId } } })

  it('completes the session and writes the mastery row with the current version', async () => {
    await store.save(sessionId, 0, joinedAndRated())

    expect(await store.complete(sessionId, 1, CANDIDATE, [{ topicId, outcome: 'correct' }])).toBe(
      true,
    )

    expect((await store.findById(sessionId))?.session.status).toBe('completed')
    expect(await mastery()).toMatchObject({ score: 10, attempts: 1 })
  })

  it('scores both questions when two questions on one topic are completed', async () => {
    await store.save(sessionId, 0, {
      ...joinedAndRated(),
      ratings: { q1: { rating: 'correct' }, q2: { rating: 'partial' } },
    })

    expect(
      await store.complete(sessionId, 1, CANDIDATE, [
        { topicId, outcome: 'correct' },
        { topicId, outcome: 'partial' },
      ]),
    ).toBe(true)

    expect(await mastery()).toMatchObject({ score: 13, attempts: 2 })
  })

  it('returns false for a stale version and writes neither the status nor mastery', async () => {
    await store.save(sessionId, 0, joinedAndRated())

    expect(await store.complete(sessionId, 0, CANDIDATE, [{ topicId, outcome: 'correct' }])).toBe(
      false,
    )

    expect((await store.findById(sessionId))?.session.status).toBe('in_progress')
    expect(await mastery()).toBeNull()
  })
})
