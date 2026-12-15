// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { runRepoAgent } from '@/lib/ai/claude'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { RATE_LIMITS } from '@/lib/rules/rate-limit'
import { generatePeerQuestions } from '@/lib/services/generate-peer-questions'
import {
  completePeerMock,
  createPeerInvite,
  createPeerMock,
  joinPeerMock,
  ratePeerAnswer,
  revokePeerInterviewer,
  type PeerMockDeps,
} from '@/lib/services/peer-mock'
import type { RateLimitStore } from '@/lib/services/rate-limit'
import {
  completePeerMockAction,
  createInviteAction,
  createPeerMockAction,
  joinPeerMockAction,
  rateAnswerAction,
  revokeInterviewerAction,
} from './actions'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/auth/current-user', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/db/client', () => ({ getDb: vi.fn(() => ({})) }))
vi.mock('@/lib/db/repos', () => ({ createRepoStore: vi.fn() }))
vi.mock('@/lib/db/peer-mocks', () => ({ createPeerMockStore: vi.fn() }))
vi.mock('@/lib/db/rate-limits', () => ({ createRateLimitStore: vi.fn() }))
// Never call Claude from tests: the agent and the question generator are mocks.
vi.mock('@/lib/ai/claude', () => ({ runRepoAgent: vi.fn() }))
vi.mock('@/lib/services/generate-peer-questions', () => ({ generatePeerQuestions: vi.fn() }))
vi.mock('@/lib/services/peer-mock', () => ({
  createPeerMock: vi.fn(),
  createPeerInvite: vi.fn(),
  revokePeerInterviewer: vi.fn(),
  joinPeerMock: vi.fn(),
  ratePeerAnswer: vi.fn(),
  completePeerMock: vi.fn(),
}))

const USER = { id: '12345', name: 'Student' }
const SESSION = 'cmsession1'
const TOKEN = 'ab'.repeat(32)
const NOT_FOUND = {
  ok: false as const,
  error: 'Peer mock not found.',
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

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getCurrentUser).mockResolvedValue(USER)
  rateLimits.acquire.mockResolvedValue({ allowed: true, eventId: 'event-1' })
  vi.mocked(createRateLimitStore).mockReturnValue(rateLimits)
})

describe('every peer mock action', () => {
  const calls: [string, () => Promise<unknown>, () => unknown][] = [
    ['create', () => createPeerMockAction('repo1'), () => createPeerMock],
    ['invite', () => createInviteAction(SESSION), () => createPeerInvite],
    ['revoke', () => revokeInterviewerAction(SESSION), () => revokePeerInterviewer],
    ['join', () => joinPeerMockAction(TOKEN), () => joinPeerMock],
    [
      'rate',
      () => rateAnswerAction(SESSION, 'q1', { status: 'idle' }, form({ rating: 'correct' })),
      () => ratePeerAnswer,
    ],
    ['complete', () => completePeerMockAction(SESSION), () => completePeerMock],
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

describe('createPeerMockAction', () => {
  it('runs question generation under the AI rate limit and returns the invite once', async () => {
    vi.mocked(createPeerMock).mockResolvedValue({
      ok: true,
      sessionId: SESSION,
      invitePath: `/peer/${TOKEN}`,
    })

    expect(await createPeerMockAction('repo1')).toEqual({
      status: 'created',
      sessionId: SESSION,
      invitePath: `/peer/${TOKEN}`,
    })
    expect(createPeerMock).toHaveBeenCalledWith(USER.id, 'repo1', expect.anything())

    const deps = vi.mocked(createPeerMock).mock.calls[0][2] as PeerMockDeps
    expect(deps.generate).toBe(generatePeerQuestions)
    const run = vi.fn(async () => 'done')
    expect(await deps.limit(run)).toEqual({ ok: true, value: 'done' })
    expect(createRateLimitStore).toHaveBeenCalledWith(getDb)
    expect(rateLimits.acquire).toHaveBeenCalledWith(USER.id, 'ai', RATE_LIMITS.ai, expect.any(Date))
    expect(rateLimits.finish).toHaveBeenCalledWith('event-1', expect.any(Date))
    expect(runRepoAgent).not.toHaveBeenCalled()
  })

  it('rejects a repo id that is not a plain id string', async () => {
    expect(await createPeerMockAction('../x')).toEqual({
      status: 'error',
      error: 'Repo not found.',
    })
    expect(createPeerMock).not.toHaveBeenCalled()
  })

  it("logs a denial for another user's repo", async () => {
    vi.mocked(createPeerMock).mockResolvedValue({ ...NOT_FOUND, error: 'Repo not found.' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await createPeerMockAction('repo1')).toEqual({
      status: 'error',
      error: 'Repo not found.',
    })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    warn.mockRestore()
  })

  it('shows the build the map first error', async () => {
    vi.mocked(createPeerMock).mockResolvedValue({
      ok: false,
      code: 'no_map',
      error: 'Build the knowledge map first.',
    })

    expect(await createPeerMockAction('repo1')).toEqual({
      status: 'error',
      error: 'Build the knowledge map first.',
    })
  })

  it('returns a generic error and logs only the error type when something throws (A05)', async () => {
    vi.mocked(createPeerMock).mockRejectedValue(new Error('postgresql://user:pw@db/app'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await createPeerMockAction('repo1')).toEqual({
      status: 'error',
      error: expect.stringMatching(/try again/),
    })
    expect(JSON.stringify(error.mock.calls)).not.toContain('postgresql')
    error.mockRestore()
  })
})

describe('createInviteAction', () => {
  it('returns the new invite link and refreshes the page', async () => {
    vi.mocked(createPeerInvite).mockResolvedValue({ ok: true, invitePath: `/peer/${TOKEN}` })

    expect(await createInviteAction(SESSION)).toEqual({
      status: 'created',
      sessionId: SESSION,
      invitePath: `/peer/${TOKEN}`,
    })
    expect(createPeerInvite).toHaveBeenCalledWith(USER.id, SESSION, expect.anything())
    expect(refresh).toHaveBeenCalled()
  })
})

describe('revokeInterviewerAction', () => {
  it('revokes under the signed in user and refreshes', async () => {
    vi.mocked(revokePeerInterviewer).mockResolvedValue({ ok: true })

    expect(await revokeInterviewerAction(SESSION)).toEqual({ status: 'idle' })
    expect(revokePeerInterviewer).toHaveBeenCalledWith(USER.id, SESSION, expect.anything())
    expect(refresh).toHaveBeenCalled()
  })

  it('logs a denial and does not refresh when the user is not the candidate', async () => {
    vi.mocked(revokePeerInterviewer).mockResolvedValue(NOT_FOUND)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await revokeInterviewerAction(SESSION)).toEqual({
      status: 'error',
      error: 'Peer mock not found.',
    })
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/access denied/))
    expect(refresh).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('rejects a session id that is not a plain id string', async () => {
    expect(await revokeInterviewerAction({ id: 'x' } as unknown as string)).toEqual({
      status: 'error',
      error: 'Peer mock not found.',
    })
    expect(revokePeerInterviewer).not.toHaveBeenCalled()
  })
})

describe('joinPeerMockAction', () => {
  it('joins with the token and opens the session page', async () => {
    vi.mocked(joinPeerMock).mockResolvedValue({ ok: true, sessionId: SESSION })

    await joinPeerMockAction(TOKEN)

    expect(joinPeerMock).toHaveBeenCalledWith(USER.id, TOKEN, expect.anything())
    expect(redirect).toHaveBeenCalledWith(`/peer-mocks/${SESSION}`)
  })

  it('shows why the candidate cannot join their own session', async () => {
    vi.mocked(joinPeerMock).mockResolvedValue({
      ok: false,
      code: 'candidate_cannot_interview',
      error: "You can't interview yourself.",
    })

    expect(await joinPeerMockAction(TOKEN)).toEqual({
      status: 'error',
      error: "You can't interview yourself.",
    })
    expect(redirect).not.toHaveBeenCalled()
  })

  it('rejects a token that is not 64 hex characters', async () => {
    expect(await joinPeerMockAction('nope')).toEqual({
      status: 'error',
      error: 'Peer mock not found.',
    })
    expect(joinPeerMock).not.toHaveBeenCalled()
  })
})

describe('rateAnswerAction', () => {
  it('passes the rating and note to the service and refreshes', async () => {
    vi.mocked(ratePeerAnswer).mockResolvedValue({ ok: true })

    expect(
      await rateAnswerAction(
        SESSION,
        'q1',
        { status: 'idle' },
        form({ rating: 'partial', note: 'Missed X.' }),
      ),
    ).toEqual({ status: 'idle' })
    expect(ratePeerAnswer).toHaveBeenCalledWith(
      USER.id,
      SESSION,
      'q1',
      'partial',
      'Missed X.',
      expect.anything(),
    )
    expect(refresh).toHaveBeenCalled()
  })

  it('passes no note when the field is missing', async () => {
    vi.mocked(ratePeerAnswer).mockResolvedValue({ ok: true })

    await rateAnswerAction(SESSION, 'q1', { status: 'idle' }, form({ rating: 'correct' }))

    expect(ratePeerAnswer).toHaveBeenCalledWith(
      USER.id,
      SESSION,
      'q1',
      'correct',
      undefined,
      expect.anything(),
    )
  })

  it('shows the service error for an invalid rating', async () => {
    vi.mocked(ratePeerAnswer).mockResolvedValue({
      ok: false,
      code: 'invalid_rating',
      error: 'Choose a rating.',
    })

    expect(
      await rateAnswerAction(SESSION, 'q1', { status: 'idle' }, form({ rating: 'great' })),
    ).toEqual({ status: 'error', error: 'Choose a rating.' })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('rejects a question id that is not a plain id string', async () => {
    expect(
      await rateAnswerAction(SESSION, '../q', { status: 'idle' }, form({ rating: 'correct' })),
    ).toEqual({ status: 'error', error: 'Peer mock not found.' })
    expect(ratePeerAnswer).not.toHaveBeenCalled()
  })
})

describe('completePeerMockAction', () => {
  it('completes and refreshes, returning nothing about mastery', async () => {
    vi.mocked(completePeerMock).mockResolvedValue({ ok: true })

    expect(await completePeerMockAction(SESSION)).toEqual({ status: 'idle' })
    expect(completePeerMock).toHaveBeenCalledWith(USER.id, SESSION, expect.anything())
    expect(refresh).toHaveBeenCalled()
  })

  it('shows the unrated questions error', async () => {
    vi.mocked(completePeerMock).mockResolvedValue({
      ok: false,
      code: 'unrated_questions',
      error: 'Rate every question first.',
    })

    expect(await completePeerMockAction(SESSION)).toEqual({
      status: 'error',
      error: 'Rate every question first.',
    })
  })
})
