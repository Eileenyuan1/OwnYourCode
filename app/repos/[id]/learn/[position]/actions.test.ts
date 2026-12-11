// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createMasteryStore } from '@/lib/db/mastery'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { RATE_LIMITS } from '@/lib/rules/rate-limit'
import { askFollowUp, createLesson, submitQuiz } from '@/lib/services/learn'
import type { RateLimitStore } from '@/lib/services/rate-limit'
import { askFollowUpAction, generateLessonAction, submitQuizAction } from './actions'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/lib/auth/current-user', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ getDb: vi.fn(() => ({})) }))
vi.mock('@/lib/db/repos', () => ({ createRepoStore: vi.fn() }))
vi.mock('@/lib/db/knowledge-maps', () => ({ createKnowledgeMapStore: vi.fn(() => ({})) }))
vi.mock('@/lib/db/lessons', () => ({ createLessonStore: vi.fn() }))
vi.mock('@/lib/db/mastery', () => ({ createMasteryStore: vi.fn() }))
vi.mock('@/lib/db/rate-limits', () => ({ createRateLimitStore: vi.fn() }))
vi.mock('@/lib/services/learn', () => ({
  createLesson: vi.fn(),
  askFollowUp: vi.fn(),
  submitQuiz: vi.fn(),
}))
// Never call Claude from tests.
vi.mock('@/lib/services/generate-lesson', () => ({
  generateLesson: vi.fn(),
  answerFollowUp: vi.fn(),
}))

const getCurrentUserMock = vi.mocked(getCurrentUser)
const rateLimits = {
  acquire: vi.fn<RateLimitStore['acquire']>(),
  finish: vi.fn<RateLimitStore['finish']>(),
}
const cite = [{ path: 'src/auth.ts' }]

beforeEach(() => {
  vi.clearAllMocks()
  getCurrentUserMock.mockResolvedValue({ id: '12345', name: 'Student' })
  rateLimits.acquire.mockResolvedValue({ allowed: true, eventId: 'event-1' })
  vi.mocked(createRateLimitStore).mockReturnValue(rateLimits)
})

describe.each([
  ['generateLessonAction', () => generateLessonAction('repo1', 0)],
  ['askFollowUpAction', () => askFollowUpAction('repo1', 0, 'Why?')],
  ['submitQuizAction', () => submitQuizAction('repo1', 0, [0, 1])],
])('%s', (_name, call) => {
  it('rejects and logs signed out users without calling the service', async () => {
    getCurrentUserMock.mockResolvedValue(null)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await call()).toEqual({ status: 'error', error: expect.stringMatching(/sign in/i) })
    expect(createLesson).not.toHaveBeenCalled()
    expect(askFollowUp).not.toHaveBeenCalled()
    expect(submitQuiz).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })
})

describe('input checks (A01 hardening)', () => {
  it.each([
    [{ not: 'x' }, 0],
    ['../x', 0],
    ['repo1', -1],
    ['repo1', 8],
    ['repo1', 1.5],
    ['repo1', '0'],
  ])('rejects repo %j, topic %j before any service call', async (repoId, position) => {
    const id = repoId as string
    const pos = position as number
    const notFound = { status: 'error', error: 'Topic not found.' }

    expect(await generateLessonAction(id, pos)).toEqual(notFound)
    expect(await askFollowUpAction(id, pos, 'Why?')).toEqual(notFound)
    expect(await submitQuizAction(id, pos, [0])).toEqual(notFound)
    expect(rateLimits.acquire).not.toHaveBeenCalled()
  })

  it.each([
    ['blank', '   '],
    ['too long', 'x'.repeat(501)],
  ])(
    'rejects a %s question without spending the AI limit (security review, log 27)',
    async (_l, q) => {
      expect(await askFollowUpAction('repo1', 0, q)).toEqual({
        status: 'error',
        error: expect.stringMatching(/question/i),
      })
      expect(rateLimits.acquire).not.toHaveBeenCalled()
    },
  )

  it('rejects a follow-up question that is not a string', async () => {
    expect(await askFollowUpAction('repo1', 0, 42 as unknown as string)).toEqual({
      status: 'error',
      error: expect.stringMatching(/question/i),
    })
    expect(askFollowUp).not.toHaveBeenCalled()
  })
})

describe('generateLessonAction', () => {
  it("checks the AI limit, builds the lesson under the user's id, and refreshes", async () => {
    vi.mocked(createLesson).mockResolvedValue({ ok: true })

    expect(await generateLessonAction('repo1', 2)).toEqual({ status: 'idle' })
    expect(createRateLimitStore).toHaveBeenCalledWith(getDb)
    expect(rateLimits.acquire).toHaveBeenCalledWith('12345', 'ai', RATE_LIMITS.ai, expect.any(Date))
    expect(createLesson).toHaveBeenCalledWith('12345', 'repo1', 2, expect.anything())
    expect(refresh).toHaveBeenCalled()
  })

  it('returns the rate limit message without calling Claude', async () => {
    rateLimits.acquire.mockResolvedValue({ allowed: false, reason: 'concurrent' })

    expect(await generateLessonAction('repo1', 0)).toEqual({
      status: 'error',
      error: expect.stringMatching(/still running/),
    })
    expect(createLesson).not.toHaveBeenCalled()
  })

  it("logs a denial for another user's repo (A09)", async () => {
    vi.mocked(createLesson).mockResolvedValue({
      ok: false,
      error: 'Topic not found.',
      notFound: true,
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await generateLessonAction('repo1', 0)).toEqual({
      status: 'error',
      error: 'Topic not found.',
    })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    expect(refresh).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('returns a generic error and logs only the error type when something throws (A05)', async () => {
    vi.mocked(createLesson).mockRejectedValue(new Error('postgresql://user:pw@db/app'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await generateLessonAction('repo1', 0)).toEqual({
      status: 'error',
      error: expect.stringMatching(/try again/),
    })
    expect(JSON.stringify(error.mock.calls)).not.toContain('postgresql')
    error.mockRestore()
  })
})

describe('askFollowUpAction', () => {
  it('checks the AI limit and returns the cited answer', async () => {
    vi.mocked(askFollowUp).mockResolvedValue({
      ok: true,
      answer: { answer: 'Because.', citations: cite },
    })

    expect(await askFollowUpAction('repo1', 0, 'Why JWT?')).toEqual({
      status: 'answered',
      question: 'Why JWT?',
      answer: { answer: 'Because.', citations: cite },
    })
    expect(rateLimits.acquire).toHaveBeenCalledWith('12345', 'ai', RATE_LIMITS.ai, expect.any(Date))
    expect(askFollowUp).toHaveBeenCalledWith('12345', 'repo1', 0, 'Why JWT?', expect.anything())
  })

  it('returns the rate limit message without calling Claude', async () => {
    rateLimits.acquire.mockResolvedValue({ allowed: false, reason: 'rate', retryAfterSeconds: 60 })

    expect(await askFollowUpAction('repo1', 0, 'Why?')).toEqual({
      status: 'error',
      error: 'Too many AI requests. Please try again in 1 minute.',
    })
    expect(askFollowUp).not.toHaveBeenCalled()
  })

  it('passes a service error through', async () => {
    vi.mocked(askFollowUp).mockResolvedValue({ ok: false, error: 'Open the lesson first.' })

    expect(await askFollowUpAction('repo1', 0, 'Why?')).toEqual({
      status: 'error',
      error: 'Open the lesson first.',
    })
  })
})

describe('submitQuizAction', () => {
  it('grades without spending the AI limit and returns the results', async () => {
    const results = [{ correct: true, answerIndex: 0 }]
    vi.mocked(submitQuiz).mockResolvedValue({
      ok: true,
      results,
      recorded: false,
      updates: [{ topicId: 't', outcome: 'correct' }],
    })

    expect(await submitQuizAction('repo1', 1, [0])).toEqual({
      status: 'graded',
      results,
      recorded: false,
    })
    expect(submitQuiz).toHaveBeenCalledWith('12345', 'repo1', 1, [0], expect.anything())
    expect(rateLimits.acquire).not.toHaveBeenCalled()
  })

  it('passes the mastery store so quiz results update the score (#12)', async () => {
    const mastery = { record: vi.fn(), weakTopics: vi.fn() }
    vi.mocked(createMasteryStore).mockReturnValue(mastery)
    vi.mocked(submitQuiz).mockResolvedValue({ ok: true, results: [], recorded: true, updates: [] })

    await submitQuizAction('repo1', 0, [0])

    expect(createMasteryStore).toHaveBeenCalledWith(vi.mocked(getDb).mock.results[0].value)
    expect(submitQuiz).toHaveBeenCalledWith(
      '12345',
      'repo1',
      0,
      [0],
      expect.objectContaining({ mastery }),
    )
  })

  it('passes a grading error through', async () => {
    vi.mocked(submitQuiz).mockResolvedValue({ ok: false, error: 'Please answer every question.' })

    expect(await submitQuizAction('repo1', 0, [])).toEqual({
      status: 'error',
      error: 'Please answer every question.',
    })
  })
})
