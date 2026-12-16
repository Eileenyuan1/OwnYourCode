// @vitest-environment node
import { createHash, randomBytes } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createKnowledgeMapStore } from '@/lib/db/knowledge-maps'
import { createPeerMockStore } from '@/lib/db/peer-mocks'
import { createRepoStore } from '@/lib/db/repos'
import { createTestDb } from '@/lib/db/test-db'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import { INVITE_TTL_MS, type PeerRating } from '@/lib/rules/peer-mock'
import type { PeerQuestion } from '@/lib/rules/peer-mock-content'
import type { GeneratePeerQuestionsResult } from './generate-peer-questions'
import {
  completePeerMock,
  createPeerInvite,
  createPeerMock,
  getInviteView,
  getPeerMockView,
  hashInviteToken,
  joinPeerMock,
  listPeerMocks,
  ratePeerAnswer,
  revokePeerInterviewer,
  type PeerMockDeps,
} from './peer-mock'

// Never call Claude from tests: the generator is a fake, everything else is real.
vi.mock('@/lib/ai/claude', () => ({ runRepoAgent: vi.fn() }))

const CANDIDATE = 'candidate-1'
const INTERVIEWER = 'interviewer-1'
const STRANGER = 'stranger-1'
const NOW = new Date('2026-12-10T12:00:00Z')

let pg: PGlite
let db: PrismaClient
let repoId: string
let topicIds: string[]
let now: Date
let deps: PeerMockDeps
let generate: ReturnType<typeof vi.fn<PeerMockDeps['generate']>>
let limited: boolean

// Topics A, B, C; questions on A, B, C, A, B.
const QUESTIONS: PeerQuestion[] = [0, 1, 2, 0, 1].map((topicIndex, i) => ({
  topicIndex,
  prompt: `Question ${i + 1}?`,
  referenceAnswer: `Reference answer ${i + 1}.`,
  citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 2 }],
}))

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
})

beforeEach(async () => {
  await pg.exec(
    'TRUNCATE "Mastery", "PeerMockRating", "PeerMockQuestion", "PeerMockSession", "KnowledgeTopic", "RepoFile", "Repo" CASCADE',
  )
  const repos = createRepoStore(db)
  const repo = await repos.create(CANDIDATE, 'own', 'app', 'a'.repeat(40), [
    { path: 'src/auth.ts', size: 10 },
    { path: 'src/db.ts', size: 10 },
  ])
  repoId = repo.id
  const maps = createKnowledgeMapStore(db)
  await maps.saveFileContents(
    repoId,
    new Map([
      ['src/auth.ts', 'a\nb\nc'],
      ['src/db.ts', 'd'],
    ]),
  )
  await maps.saveTopics(
    repoId,
    ['A', 'B', 'C'].map((title) => ({
      title,
      summary: `${title} summary.`,
      citations: [{ path: 'src/auth.ts' }],
    })),
  )
  topicIds = (await db.knowledgeTopic.findMany({ orderBy: { position: 'asc' } })).map((t) => t.id)

  now = NOW
  limited = false
  generate = vi.fn<PeerMockDeps['generate']>(async (): Promise<GeneratePeerQuestionsResult> => ({
    ok: true,
    questions: QUESTIONS,
  }))
  deps = {
    repos,
    store: createPeerMockStore(db),
    generate,
    limit: async (run) =>
      limited ? { ok: false, error: 'Too many AI requests.' } : { ok: true, value: await run() },
    clock: () => now,
  }
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

/** Every object key in a value, at any depth. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf)
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)])
  }
  return []
}

function tokenOf(invitePath: string): string {
  return invitePath.replace('/peer/', '')
}

async function created() {
  const result = await createPeerMock(CANDIDATE, repoId, deps)
  if (!result.ok) throw new Error(`create failed: ${result.error}`)
  return { sessionId: result.sessionId, token: tokenOf(result.invitePath) }
}

async function joined() {
  const session = await created()
  const join = await joinPeerMock(INTERVIEWER, session.token, deps)
  if (!join.ok) throw new Error(`join failed: ${join.error}`)
  return session
}

async function rateAll(sessionId: string, ratings: PeerRating[]) {
  const questions = await db.peerMockQuestion.findMany({
    where: { sessionId },
    orderBy: { position: 'asc' },
  })
  for (const [i, rating] of ratings.entries()) {
    const result = await ratePeerAnswer(
      INTERVIEWER,
      sessionId,
      questions[i].id,
      rating,
      undefined,
      deps,
    )
    if (!result.ok) throw new Error(`rate failed: ${result.error}`)
  }
  return questions
}

describe('hashInviteToken', () => {
  it('is the SHA-256 hex of the token', () => {
    expect(hashInviteToken('abc')).toBe(createHash('sha256').update('abc').digest('hex'))
  })
})

describe('createPeerMock', () => {
  it('creates a not started session with 5 questions and an invite shown once', async () => {
    const result = await createPeerMock(CANDIDATE, repoId, deps)

    expect(result).toEqual({
      ok: true,
      sessionId: expect.any(String),
      invitePath: expect.stringMatching(/^\/peer\/[0-9a-f]{64}$/),
    })
    if (!result.ok) return
    const row = await db.peerMockSession.findUniqueOrThrow({
      where: { id: result.sessionId },
      include: { questions: { orderBy: { position: 'asc' } } },
    })
    expect(row).toMatchObject({
      repoId,
      candidateId: CANDIDATE,
      interviewerId: null,
      status: 'not_started',
    })
    expect(row.questions.map((q) => q.topicId)).toEqual([
      topicIds[0],
      topicIds[1],
      topicIds[2],
      topicIds[0],
      topicIds[1],
    ])
    expect(row.questions[0]).toMatchObject({
      prompt: 'Question 1?',
      referenceAnswer: 'Reference answer 1.',
      citations: ['src/auth.ts:1-2'],
    })
    expect(generate).toHaveBeenCalledWith(
      [expect.objectContaining({ title: 'A' }), expect.anything(), expect.anything()],
      new Map([
        ['src/auth.ts', 'a\nb\nc'],
        ['src/db.ts', 'd'],
      ]),
    )
  })

  it('stores only the SHA-256 of the token, never the raw token (A02)', async () => {
    const { sessionId, token } = await created()

    const row = await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })
    expect(row.inviteTokenHash).toBe(hashInviteToken(token))
    expect(JSON.stringify(await db.peerMockSession.findMany())).not.toContain(token)
  })

  it('makes the token from 32 random bytes and expires it after 7 days', async () => {
    deps.randomBytes = (size) => new Uint8Array(size).fill(0xab)

    const result = await createPeerMock(CANDIDATE, repoId, deps)

    expect(result.ok && result.invitePath).toBe(`/peer/${'ab'.repeat(32)}`)
    const row = await db.peerMockSession.findFirstOrThrow()
    expect(row.inviteExpiresAt).toEqual(new Date(NOW.getTime() + INVITE_TTL_MS))
  })

  it('gives every session a different token', async () => {
    deps.randomBytes = randomBytes

    const first = await created()
    const second = await created()

    expect(first.token).not.toBe(second.token)
  })

  it('does not let a non-owner create a session, and never calls Claude', async () => {
    const result = await createPeerMock(STRANGER, repoId, deps)

    expect(result).toMatchObject({ ok: false, notFound: true })
    expect(generate).not.toHaveBeenCalled()
    expect(await db.peerMockSession.count()).toBe(0)
  })

  it('asks the user to build the knowledge map first', async () => {
    await db.knowledgeTopic.deleteMany()

    const result = await createPeerMock(CANDIDATE, repoId, deps)

    expect(result).toMatchObject({
      ok: false,
      code: 'no_map',
      error: expect.stringMatching(/knowledge map first/),
    })
    expect(generate).not.toHaveBeenCalled()
  })

  it('returns the rate limit error without creating a session', async () => {
    limited = true

    expect(await createPeerMock(CANDIDATE, repoId, deps)).toMatchObject({
      ok: false,
      error: 'Too many AI requests.',
    })
    expect(generate).not.toHaveBeenCalled()
    expect(await db.peerMockSession.count()).toBe(0)
  })

  it('returns the generator error without creating a session', async () => {
    generate.mockResolvedValue({ ok: false, error: 'Could not prepare questions.' })

    expect(await createPeerMock(CANDIDATE, repoId, deps)).toMatchObject({
      ok: false,
      error: 'Could not prepare questions.',
    })
    expect(await db.peerMockSession.count()).toBe(0)
  })

  it('does not create a session with no questions', async () => {
    generate.mockResolvedValue({ ok: true, questions: [] })

    expect((await createPeerMock(CANDIDATE, repoId, deps)).ok).toBe(false)
    expect(await db.peerMockSession.count()).toBe(0)
  })
})

describe('listPeerMocks', () => {
  it("lists the candidate's sessions for the repo", async () => {
    const { sessionId } = await created()

    expect(await listPeerMocks(CANDIDATE, repoId, deps)).toEqual({
      ok: true,
      sessions: [{ id: sessionId, status: 'not_started', createdAt: expect.any(Date) }],
    })
  })

  it("hides another user's repo", async () => {
    await created()

    expect(await listPeerMocks(STRANGER, repoId, deps)).toMatchObject({ notFound: true })
  })
})

describe('joining with the invite link', () => {
  it('lets a classmate join, which starts the session', async () => {
    const { sessionId, token } = await created()

    expect(await getInviteView(INTERVIEWER, token, deps)).toEqual({
      ok: true,
      joined: false,
      sessionId,
    })
    expect(await joinPeerMock(INTERVIEWER, token, deps)).toEqual({ ok: true, sessionId })
    expect(await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      interviewerId: INTERVIEWER,
      status: 'in_progress',
    })
    expect(await getInviteView(INTERVIEWER, token, deps)).toEqual({
      ok: true,
      joined: true,
      sessionId,
    })
  })

  it('does not let the candidate interview themselves', async () => {
    const { sessionId, token } = await created()

    expect(await getInviteView(CANDIDATE, token, deps)).toMatchObject({
      code: 'candidate_cannot_interview',
    })
    expect(await joinPeerMock(CANDIDATE, token, deps)).toMatchObject({
      ok: false,
      code: 'candidate_cannot_interview',
    })
    expect(await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      interviewerId: null,
      status: 'not_started',
    })
  })

  it('rejects a second interviewer', async () => {
    const { sessionId, token } = await joined()

    expect(await joinPeerMock(STRANGER, token, deps)).toMatchObject({
      ok: false,
      code: 'interviewer_already_joined',
    })
    expect(await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      interviewerId: INTERVIEWER,
    })
  })

  it('lets only one of two simultaneous joins win', async () => {
    const { token } = await created()

    const results = await Promise.all([
      joinPeerMock(INTERVIEWER, token, deps),
      joinPeerMock(STRANGER, token, deps),
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)
  })

  it('treats an unknown token as not found', async () => {
    await created()

    expect(await joinPeerMock(INTERVIEWER, 'f'.repeat(64), deps)).toMatchObject({
      notFound: true,
    })
    expect(await getInviteView(INTERVIEWER, 'f'.repeat(64), deps)).toMatchObject({
      notFound: true,
    })
  })

  it('accepts the link until 7 days have passed, then rejects it', async () => {
    const first = await created()
    const second = await created()

    now = new Date(NOW.getTime() + INVITE_TTL_MS - 1)
    expect((await joinPeerMock(INTERVIEWER, first.token, deps)).ok).toBe(true)

    now = new Date(NOW.getTime() + INVITE_TTL_MS)
    expect(await joinPeerMock(INTERVIEWER, second.token, deps)).toMatchObject({
      ok: false,
      code: 'invite_expired',
    })
  })
})

describe('getPeerMockView', () => {
  it('does not give the candidate reference answers or ratings before completion', async () => {
    const { sessionId } = await joined()
    await rateAll(sessionId, ['correct'])

    const result = await getPeerMockView(CANDIDATE, sessionId, deps)

    expect(result.ok && result.view).toMatchObject({
      role: 'candidate',
      status: 'in_progress',
      hasInterviewer: true,
      inviteExpiresAt: new Date(NOW.getTime() + INVITE_TTL_MS),
      repo: { owner: 'own', name: 'app' },
      repoId,
    })
    if (!result.ok) return
    expect(result.view.questions).toHaveLength(5)
    expect(result.view.questions[0]).toEqual({
      id: expect.any(String),
      topicTitle: 'A',
      prompt: 'Question 1?',
    })
    expect(JSON.stringify(result)).not.toContain('Reference answer')
    expect(JSON.stringify(result)).not.toContain('correct')
  })

  it('gives the interviewer the questions and reference answers, but no mastery or invite', async () => {
    const { sessionId } = await joined()
    await db.mastery.create({
      data: { userId: CANDIDATE, topicId: topicIds[0], score: 77, attempts: 3 },
    })
    const other = await created()

    const result = await getPeerMockView(INTERVIEWER, sessionId, deps)

    expect(result.ok && result.view).toMatchObject({
      id: sessionId,
      role: 'interviewer',
      inviteExpiresAt: null,
      // §5.4: the interviewer sees only this session, so no link to the candidate's repo.
      repoId: null,
    })
    if (!result.ok) return
    expect(result.view.questions[0].answer).toEqual({
      referenceAnswer: 'Reference answer 1.',
      citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 2 }],
    })
    expect(keysOf(result)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/score|attempts|mastery/i)]),
    )
    expect(JSON.stringify(result)).not.toContain(other.sessionId)
    expect(await getPeerMockView(INTERVIEWER, other.sessionId, deps)).toMatchObject({
      notFound: true,
    })
  })

  it('shows the candidate ratings, notes, and reference answers after completion', async () => {
    const { sessionId } = await joined()
    const questions = await rateAll(sessionId, ['correct', 'partial', 'incorrect', 'correct'])
    await ratePeerAnswer(INTERVIEWER, sessionId, questions[4].id, 'partial', 'Vague.', deps)
    await completePeerMock(INTERVIEWER, sessionId, deps)

    const result = await getPeerMockView(CANDIDATE, sessionId, deps)

    expect(result.ok && result.view.status).toBe('completed')
    expect(result.ok && result.view.questions[4]).toMatchObject({
      answer: { referenceAnswer: 'Reference answer 5.' },
      rating: { rating: 'partial', note: 'Vague.' },
    })
  })

  it('hides the session from a stranger', async () => {
    const { sessionId } = await joined()

    expect(await getPeerMockView(STRANGER, sessionId, deps)).toMatchObject({ notFound: true })
  })
})

describe('ratePeerAnswer', () => {
  it('lets the interviewer change a rating and add a note until completion', async () => {
    const { sessionId } = await joined()
    const [question] = await rateAll(sessionId, ['correct'])

    expect(
      await ratePeerAnswer(INTERVIEWER, sessionId, question.id, 'partial', ' Missed X. ', deps),
    ).toEqual({ ok: true })

    expect(await db.peerMockRating.findMany()).toEqual([
      expect.objectContaining({ questionId: question.id, rating: 'partial', note: 'Missed X.' }),
    ])
  })

  it('does not let the candidate rate their own answers', async () => {
    const { sessionId } = await joined()
    const [question] = await db.peerMockQuestion.findMany({ where: { sessionId } })

    expect(
      await ratePeerAnswer(CANDIDATE, sessionId, question.id, 'correct', undefined, deps),
    ).toMatchObject({ ok: false, notFound: true })
    expect(await db.peerMockRating.count()).toBe(0)
  })

  it('rejects a note longer than 500 characters as invalid_rating', async () => {
    const { sessionId } = await joined()
    const [question] = await db.peerMockQuestion.findMany({ where: { sessionId } })

    expect(
      await ratePeerAnswer(INTERVIEWER, sessionId, question.id, 'correct', 'a'.repeat(501), deps),
    ).toMatchObject({ ok: false, code: 'invalid_rating' })
    expect(await db.peerMockRating.count()).toBe(0)
  })

  it('rejects a rating that is not correct, partial, or incorrect', async () => {
    const { sessionId } = await joined()
    const [question] = await db.peerMockQuestion.findMany({ where: { sessionId } })

    expect(
      await ratePeerAnswer(
        INTERVIEWER,
        sessionId,
        question.id,
        'great' as PeerRating,
        undefined,
        deps,
      ),
    ).toMatchObject({ ok: false, code: 'invalid_rating' })
  })

  it('rejects a question from another session', async () => {
    const { sessionId } = await joined()
    const other = await created()
    const [foreign] = await db.peerMockQuestion.findMany({ where: { sessionId: other.sessionId } })

    expect(
      await ratePeerAnswer(INTERVIEWER, sessionId, foreign.id, 'correct', undefined, deps),
    ).toMatchObject({ ok: false, code: 'unknown_question' })
  })
})

describe('completePeerMock', () => {
  it("updates the candidate's mastery with +10, +3, and -10 in the same write", async () => {
    // Topic C starts at 50 after one earlier attempt, so -10 is visible above the clamp.
    await db.mastery.create({
      data: { userId: CANDIDATE, topicId: topicIds[2], score: 50, attempts: 1 },
    })
    const { sessionId } = await joined()
    // A: correct, correct. B: partial, incorrect. C: incorrect.
    await rateAll(sessionId, ['correct', 'partial', 'incorrect', 'correct', 'incorrect'])

    expect(await completePeerMock(INTERVIEWER, sessionId, deps)).toEqual({ ok: true })

    const mastery = await db.mastery.findMany({ where: { userId: CANDIDATE } })
    const byTopic = Object.fromEntries(mastery.map((m) => [m.topicId, [m.score, m.attempts]]))
    expect(byTopic).toEqual({
      [topicIds[0]]: [20, 2],
      [topicIds[1]]: [0, 2],
      [topicIds[2]]: [40, 2],
    })
    expect(await db.mastery.count({ where: { userId: INTERVIEWER } })).toBe(0)
    expect(await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      status: 'completed',
    })
  })

  it('does not write mastery while a question is unrated', async () => {
    const { sessionId } = await joined()
    await rateAll(sessionId, ['correct', 'correct', 'correct', 'correct'])

    expect(await completePeerMock(INTERVIEWER, sessionId, deps)).toMatchObject({
      ok: false,
      code: 'unrated_questions',
    })
    expect(await db.mastery.count()).toBe(0)
    expect(await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      status: 'in_progress',
    })
  })

  it('makes the session read only after completion', async () => {
    const { sessionId } = await joined()
    const [question] = await rateAll(sessionId, Array(5).fill('correct'))
    await completePeerMock(INTERVIEWER, sessionId, deps)

    expect(
      await ratePeerAnswer(INTERVIEWER, sessionId, question.id, 'incorrect', undefined, deps),
    ).toMatchObject({ ok: false, code: 'session_completed' })
    expect(await completePeerMock(INTERVIEWER, sessionId, deps)).toMatchObject({
      ok: false,
      code: 'session_completed',
    })
    expect((await db.mastery.findMany()).map((m) => m.attempts).sort()).toEqual([1, 2, 2])
  })

  it('does not let the candidate complete the session', async () => {
    const { sessionId } = await joined()
    await rateAll(sessionId, Array(5).fill('correct'))

    expect(await completePeerMock(CANDIDATE, sessionId, deps)).toMatchObject({ notFound: true })
    expect(await db.mastery.count()).toBe(0)
  })

  it('applies mastery only once when two completions race', async () => {
    const { sessionId } = await joined()
    await rateAll(sessionId, Array(5).fill('correct'))

    const results = await Promise.all([
      completePeerMock(INTERVIEWER, sessionId, deps),
      completePeerMock(INTERVIEWER, sessionId, deps),
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect((await db.mastery.findMany()).map((m) => m.score).sort((a, b) => a - b)).toEqual([
      10, 20, 20,
    ])
  })
})

describe('revokePeerInterviewer', () => {
  it('removes access immediately and resets an in progress session', async () => {
    const { sessionId, token } = await joined()
    const [question] = await rateAll(sessionId, ['correct'])

    expect(await revokePeerInterviewer(CANDIDATE, sessionId, deps)).toEqual({ ok: true })

    expect(await db.peerMockSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      interviewerId: null,
      status: 'not_started',
      inviteTokenHash: null,
      inviteExpiresAt: null,
    })
    expect(await db.peerMockRating.count()).toBe(0)
    expect(await getPeerMockView(INTERVIEWER, sessionId, deps)).toMatchObject({ notFound: true })
    expect(await getInviteView(INTERVIEWER, token, deps)).toMatchObject({ notFound: true })
    expect(
      await ratePeerAnswer(INTERVIEWER, sessionId, question.id, 'correct', undefined, deps),
    ).toMatchObject({ notFound: true })
    expect(await completePeerMock(INTERVIEWER, sessionId, deps)).toMatchObject({
      notFound: true,
    })
  })

  it('keeps the ratings of a completed session', async () => {
    const { sessionId } = await joined()
    await rateAll(sessionId, Array(5).fill('correct'))
    await completePeerMock(INTERVIEWER, sessionId, deps)

    expect(await revokePeerInterviewer(CANDIDATE, sessionId, deps)).toEqual({ ok: true })

    expect(await db.peerMockRating.count()).toBe(5)
    expect(await getPeerMockView(INTERVIEWER, sessionId, deps)).toMatchObject({ notFound: true })
  })

  it('does not let the interviewer revoke', async () => {
    const { sessionId } = await joined()

    expect(await revokePeerInterviewer(INTERVIEWER, sessionId, deps)).toMatchObject({
      notFound: true,
    })
  })
})

describe('createPeerInvite', () => {
  it('replaces the invite so the old link stops working and a classmate can join again', async () => {
    const { sessionId, token } = await joined()
    await revokePeerInterviewer(CANDIDATE, sessionId, deps)

    const result = await createPeerInvite(CANDIDATE, sessionId, deps)

    expect(result).toEqual({
      ok: true,
      invitePath: expect.stringMatching(/^\/peer\/[0-9a-f]{64}$/),
    })
    if (!result.ok) return
    expect(await joinPeerMock(STRANGER, token, deps)).toMatchObject({ notFound: true })
    expect(await joinPeerMock(STRANGER, tokenOf(result.invitePath), deps)).toEqual({
      ok: true,
      sessionId,
    })
  })

  it('does not let anyone but the candidate create an invite', async () => {
    const { sessionId } = await joined()

    expect(await createPeerInvite(INTERVIEWER, sessionId, deps)).toMatchObject({ notFound: true })
    expect(await createPeerInvite(STRANGER, sessionId, deps)).toMatchObject({ notFound: true })
  })
})
