// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { runRepoAgent } from '@/lib/ai/claude'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { RATE_LIMITS } from '@/lib/rules/rate-limit'
import { createAiMock, submitAiMockAnswer, type AiMockDeps } from '@/lib/services/ai-mock'
import type { RateLimitStore } from '@/lib/services/rate-limit'
import { createAiMockAction, submitAnswerAction } from './actions'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/auth/current-user', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ getDb: vi.fn(() => ({})) }))
vi.mock('@/lib/db/repos', () => ({ createRepoStore: vi.fn() }))
vi.mock('@/lib/db/ai-mocks', () => ({ createAiMockStore: vi.fn() }))
vi.mock('@/lib/db/rate-limits', () => ({ createRateLimitStore: vi.fn() }))
// Never call Claude from tests.
vi.mock('@/lib/ai/claude', () => ({ runRepoAgent: vi.fn() }))
vi.mock('@/lib/services/ai-mock', () => ({
  createAiMock: vi.fn(),
  submitAiMockAnswer: vi.fn(),
}))

const USER = { id: '12345', name: 'Student' }
const SESSION = 'cmsession1'
const QUESTION = '0b0e8d5c-2b8f-4a55-9d0e-6c1f5a4b3c2d'
const NOT_FOUND = {
  ok: false as const,
  error: 'AI mock not found.',
  code: 'not_found' as const,
  notFound: true as const,
}

const rateLimits = {
  acquire: vi.fn<RateLimitStore['acquire']>(),
  finish: vi.fn<RateLimitStore['finish']>(),
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

const submit = (answer = 'JWT in a cookie.') =>
  submitAnswerAction(SESSION, QUESTION, { status: 'idle' }, form({ answer }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getCurrentUser).mockResolvedValue(USER)
  rateLimits.acquire.mockResolvedValue({ allowed: true, eventId: 'event-1' })
  vi.mocked(createRateLimitStore).mockReturnValue(rateLimits)
})

async function expectAiLimit(deps: AiMockDeps) {
  expect(deps.runRepoAgent).toBe(runRepoAgent)
  const run = vi.fn(async () => 'done')
  expect(await deps.limit(run)).toEqual({ ok: true, value: 'done' })
  expect(createRateLimitStore).toHaveBeenCalledWith(getDb)
  expect(rateLimits.acquire).toHaveBeenCalledWith(USER.id, 'ai', RATE_LIMITS.ai, expect.any(Date))
}

describe('every AI mock action', () => {
  const calls: [string, () => Promise<unknown>, () => unknown][] = [
    ['create', () => createAiMockAction('repo1'), () => createAiMock],
    ['answer', () => submit(), () => submitAiMockAnswer],
  ]

  it.each(calls)('%s rejects and logs a signed out user (A01, A09)', async (_, run, service) => {
    vi.mocked(getCurrentUser).mockResolvedValue(null)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await run()).toEqual({ status: 'error', error: expect.stringMatching(/sign in/i) })
    expect(service()).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })
})

describe('createAiMockAction', () => {
  it('prepares questions under the AI rate limit and opens the session', async () => {
    vi.mocked(createAiMock).mockResolvedValue({ ok: true, sessionId: SESSION })

    await createAiMockAction('repo1')

    expect(createAiMock).toHaveBeenCalledWith(USER.id, 'repo1', expect.anything())
    await expectAiLimit(vi.mocked(createAiMock).mock.calls[0][2])
    expect(redirect).toHaveBeenCalledWith(`/ai-mocks/${SESSION}`)
  })

  it('rejects a repo id that is not a plain id string', async () => {
    expect(await createAiMockAction('../x')).toEqual({ status: 'error', error: 'Repo not found.' })
    expect(createAiMock).not.toHaveBeenCalled()
  })

  it("logs a denial for another user's repo", async () => {
    vi.mocked(createAiMock).mockResolvedValue({ ...NOT_FOUND, error: 'Repo not found.' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await createAiMockAction('repo1')).toEqual({ status: 'error', error: 'Repo not found.' })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    expect(redirect).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('returns a generic error and logs only the error type when something throws (A05)', async () => {
    vi.mocked(createAiMock).mockRejectedValue(new Error('postgresql://user:pw@db/app'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await createAiMockAction('repo1')).toEqual({
      status: 'error',
      error: expect.stringMatching(/try again/),
    })
    expect(JSON.stringify(error.mock.calls)).not.toContain('postgresql')
    error.mockRestore()
  })
})

describe('submitAnswerAction', () => {
  it('grades the answer under the AI rate limit and refreshes', async () => {
    vi.mocked(submitAiMockAnswer).mockResolvedValue({ ok: true, completed: false })

    expect(await submit('JWT in a cookie.')).toEqual({ status: 'idle' })

    expect(submitAiMockAnswer).toHaveBeenCalledWith(
      USER.id,
      SESSION,
      QUESTION,
      'JWT in a cookie.',
      expect.anything(),
    )
    await expectAiLimit(vi.mocked(submitAiMockAnswer).mock.calls[0][4])
    expect(refresh).toHaveBeenCalled()
  })

  it('shows why a completed session rejects the answer', async () => {
    vi.mocked(submitAiMockAnswer).mockResolvedValue({
      ok: false,
      code: 'session_completed',
      error: 'This AI mock is completed and read only.',
    })

    expect(await submit()).toEqual({
      status: 'error',
      error: 'This AI mock is completed and read only.',
    })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('logs a denial when the user does not own the session', async () => {
    vi.mocked(submitAiMockAnswer).mockResolvedValue(NOT_FOUND)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await submit()).toEqual({ status: 'error', error: 'AI mock not found.' })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })

  it('rejects ids that are not plain id strings', async () => {
    const bad = await submitAnswerAction('x/y', QUESTION, { status: 'idle' }, form({ answer: 'a' }))
    expect(bad).toEqual({ status: 'error', error: 'AI mock not found.' })
    expect(submitAiMockAnswer).not.toHaveBeenCalled()
  })

  it('passes a missing answer field on as empty text for the service to reject', async () => {
    vi.mocked(submitAiMockAnswer).mockResolvedValue({
      ok: false,
      code: 'invalid_answer',
      error: 'Write an answer.',
    })

    await submitAnswerAction(SESSION, QUESTION, { status: 'idle' }, new FormData())

    expect(vi.mocked(submitAiMockAnswer).mock.calls[0][3]).toBe('')
  })
})
