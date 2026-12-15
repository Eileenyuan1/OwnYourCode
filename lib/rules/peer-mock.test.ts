import { describe, expect, it, vi } from 'vitest'
import {
  INVITE_TOKEN_BYTES,
  INVITE_TTL_MS,
  canSeeReferenceAnswers,
  canViewMastery,
  canViewSession,
  completeSession,
  createInvite,
  createPeerMockSession,
  isInviteExpired,
  joinSession,
  rateAnswer,
  revokeInterviewer,
  toMasteryOutcome,
  type Invite,
  type PeerMockResult,
  type PeerMockSession,
  type PeerRating,
} from './peer-mock'

const CANDIDATE = 'user-candidate'
const INTERVIEWER = 'user-interviewer'
const STRANGER = 'user-stranger'

const NOW = new Date('2026-12-01T12:00:00.000Z')
const TOKEN = 'a'.repeat(64)

const QUESTIONS = [
  { id: 'q1', topicId: 'topic-auth' },
  { id: 'q2', topicId: 'topic-db' },
]

function validInvite(): Invite {
  return { token: TOKEN, expiresAt: new Date(NOW.getTime() + INVITE_TTL_MS) }
}

function makeSession(overrides: Partial<PeerMockSession> = {}): PeerMockSession {
  return {
    candidateId: CANDIDATE,
    interviewerId: null,
    status: 'not_started',
    invite: null,
    questions: QUESTIONS,
    ratings: {},
    ...overrides,
  }
}

function inProgressSession(overrides: Partial<PeerMockSession> = {}): PeerMockSession {
  return makeSession({
    interviewerId: INTERVIEWER,
    status: 'in_progress',
    invite: validInvite(),
    ...overrides,
  })
}

function fullyRated(overrides: Partial<PeerMockSession> = {}): PeerMockSession {
  return inProgressSession({
    ratings: { q1: { rating: 'correct' }, q2: { rating: 'incorrect', note: 'Mixed up JWT' } },
    ...overrides,
  })
}

function completedSession(): PeerMockSession {
  return fullyRated({ status: 'completed' })
}

function unwrap<T>(result: PeerMockResult<T>): T {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`)
  return result
}

describe('createPeerMockSession', () => {
  it('lets the repo owner create a not_started session with no interviewer or invite', () => {
    const { session } = unwrap(createPeerMockSession(CANDIDATE, CANDIDATE, QUESTIONS))
    expect(session).toEqual({
      candidateId: CANDIDATE,
      interviewerId: null,
      status: 'not_started',
      invite: null,
      questions: QUESTIONS,
      ratings: {},
    })
  })

  it('rejects anyone who does not own the repo', () => {
    expect(createPeerMockSession(STRANGER, CANDIDATE, QUESTIONS)).toEqual({
      ok: false,
      error: 'not_candidate',
    })
  })
})

describe('createInvite', () => {
  it('generates a 64 hex character token from 32 random bytes', () => {
    const { invite } = unwrap(createInvite(makeSession(), CANDIDATE, NOW))
    expect(invite.token).toMatch(/^[0-9a-f]{64}$/)
  })

  it('generates a different token each time', () => {
    const first = unwrap(createInvite(makeSession(), CANDIDATE, NOW)).invite.token
    const second = unwrap(createInvite(makeSession(), CANDIDATE, NOW)).invite.token
    expect(first).not.toBe(second)
  })

  it('asks the random source for exactly 32 bytes and hex encodes them', () => {
    const randomBytes = vi.fn((size: number) => new Uint8Array(size).fill(0xab))
    const { invite } = unwrap(createInvite(makeSession(), CANDIDATE, NOW, randomBytes))
    expect(randomBytes).toHaveBeenCalledWith(INVITE_TOKEN_BYTES)
    expect(invite.token).toBe('ab'.repeat(32))
  })

  it('expires exactly 7 days after creation', () => {
    const { invite } = unwrap(createInvite(makeSession(), CANDIDATE, NOW))
    expect(invite.expiresAt.getTime() - NOW.getTime()).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('stores the invite on the returned session without mutating the input', () => {
    const original = makeSession()
    const { session, invite } = unwrap(createInvite(original, CANDIDATE, NOW))
    expect(session.invite).toEqual(invite)
    expect(original.invite).toBeNull()
  })

  it.each([INTERVIEWER, STRANGER])('rejects %s because only the candidate can invite', (user) => {
    expect(createInvite(makeSession(), user, NOW)).toEqual({ ok: false, error: 'not_candidate' })
  })

  it('rejects a completed session', () => {
    expect(createInvite(completedSession(), CANDIDATE, NOW)).toEqual({
      ok: false,
      error: 'session_completed',
    })
  })
})

describe('isInviteExpired', () => {
  const invite = validInvite()
  const expiresAt = invite.expiresAt.getTime()

  it('is not expired 1 ms before expiresAt', () => {
    expect(isInviteExpired(invite, new Date(expiresAt - 1))).toBe(false)
  })

  it('is expired exactly at expiresAt', () => {
    expect(isInviteExpired(invite, new Date(expiresAt))).toBe(true)
  })

  it('is expired after expiresAt', () => {
    expect(isInviteExpired(invite, new Date(expiresAt + 1))).toBe(true)
  })
})

describe('joinSession', () => {
  const invited = () => makeSession({ invite: validInvite() })

  it('sets the interviewer and moves the session to in_progress', () => {
    const { session } = unwrap(joinSession(invited(), INTERVIEWER, TOKEN, NOW))
    expect(session.interviewerId).toBe(INTERVIEWER)
    expect(session.status).toBe('in_progress')
  })

  it('does not mutate the input session', () => {
    const original = invited()
    joinSession(original, INTERVIEWER, TOKEN, NOW)
    expect(original.interviewerId).toBeNull()
    expect(original.status).toBe('not_started')
  })

  it('accepts a join 1 ms before expiry', () => {
    const justBefore = new Date(validInvite().expiresAt.getTime() - 1)
    expect(joinSession(invited(), INTERVIEWER, TOKEN, justBefore).ok).toBe(true)
  })

  it('rejects a session with no invite', () => {
    expect(joinSession(makeSession(), INTERVIEWER, TOKEN, NOW)).toEqual({
      ok: false,
      error: 'no_invite',
    })
  })

  it.each(['', 'b'.repeat(64), TOKEN.slice(1)])('rejects the wrong token %j', (token) => {
    expect(joinSession(invited(), INTERVIEWER, token, NOW)).toEqual({
      ok: false,
      error: 'invalid_token',
    })
  })

  it('rejects an expired invite', () => {
    const atExpiry = validInvite().expiresAt
    expect(joinSession(invited(), INTERVIEWER, TOKEN, atExpiry)).toEqual({
      ok: false,
      error: 'invite_expired',
    })
  })

  it('rejects the candidate joining their own session', () => {
    expect(joinSession(invited(), CANDIDATE, TOKEN, NOW)).toEqual({
      ok: false,
      error: 'candidate_cannot_interview',
    })
  })

  it('rejects a second interviewer once one has joined', () => {
    const { session } = unwrap(joinSession(invited(), INTERVIEWER, TOKEN, NOW))
    expect(joinSession(session, STRANGER, TOKEN, NOW)).toEqual({
      ok: false,
      error: 'interviewer_already_joined',
    })
  })

  describe('checks the token before revealing session state', () => {
    const wrong = 'b'.repeat(64)

    it('returns invalid_token, not interviewer_already_joined, to a user without the token', () => {
      expect(joinSession(inProgressSession(), STRANGER, wrong, NOW)).toEqual({
        ok: false,
        error: 'invalid_token',
      })
    })

    it('returns invalid_token, not candidate_cannot_interview, to the candidate without the token', () => {
      expect(joinSession(invited(), CANDIDATE, wrong, NOW)).toEqual({
        ok: false,
        error: 'invalid_token',
      })
    })

    it('returns invalid_token, not session_completed, on a completed session', () => {
      const session = { ...completedSession(), interviewerId: null }
      expect(joinSession(session, STRANGER, wrong, NOW)).toEqual({
        ok: false,
        error: 'invalid_token',
      })
    })

    it('returns invite_expired, not interviewer_already_joined, for an expired token', () => {
      const atExpiry = validInvite().expiresAt
      expect(joinSession(inProgressSession(), STRANGER, TOKEN, atExpiry)).toEqual({
        ok: false,
        error: 'invite_expired',
      })
    })
  })

  it('rejects joining a completed session', () => {
    const session = completedSession()
    expect(joinSession({ ...session, interviewerId: null }, STRANGER, TOKEN, NOW)).toEqual({
      ok: false,
      error: 'session_completed',
    })
  })
})

describe('canViewSession', () => {
  it('allows the candidate', () => {
    expect(canViewSession(inProgressSession(), CANDIDATE)).toBe(true)
  })

  it('allows the current interviewer', () => {
    expect(canViewSession(inProgressSession(), INTERVIEWER)).toBe(true)
  })

  it('denies a stranger', () => {
    expect(canViewSession(inProgressSession(), STRANGER)).toBe(false)
  })

  it("denies the interviewer of session A access to the candidate's session B", () => {
    const sessionB = makeSession({ interviewerId: STRANGER, status: 'in_progress' })
    expect(canViewSession(sessionB, INTERVIEWER)).toBe(false)
  })

  it('denies an interviewer on a session that has none', () => {
    expect(canViewSession(makeSession(), INTERVIEWER)).toBe(false)
  })
})

describe('canSeeReferenceAnswers', () => {
  it.each([
    ['in_progress', true],
    ['completed', true],
  ] as const)('the interviewer in %s: %s', (status, expected) => {
    expect(canSeeReferenceAnswers(fullyRated({ status }), INTERVIEWER)).toBe(expected)
  })

  it.each([
    ['not_started', false],
    ['in_progress', false],
    ['completed', true],
  ] as const)('the candidate in %s: %s', (status, expected) => {
    expect(canSeeReferenceAnswers(fullyRated({ status }), CANDIDATE)).toBe(expected)
  })

  it.each(['not_started', 'in_progress', 'completed'] as const)(
    'a stranger in %s: false',
    (status) => {
      expect(canSeeReferenceAnswers(fullyRated({ status }), STRANGER)).toBe(false)
    },
  )
})

describe('canViewMastery', () => {
  it('allows the owner', () => {
    expect(canViewMastery(CANDIDATE, CANDIDATE)).toBe(true)
  })

  it.each([INTERVIEWER, STRANGER])('denies %s', (user) => {
    expect(canViewMastery(user, CANDIDATE)).toBe(false)
  })
})

describe('rateAnswer', () => {
  it.each(['correct', 'partial', 'incorrect'] as const)(
    'lets the interviewer rate %s without a note',
    (rating) => {
      const { session } = unwrap(rateAnswer(inProgressSession(), INTERVIEWER, 'q1', rating))
      expect(session.ratings.q1).toEqual({ rating })
    },
  )

  it('stores an optional note', () => {
    const { session } = unwrap(
      rateAnswer(inProgressSession(), INTERVIEWER, 'q1', 'partial', 'Missed refresh tokens'),
    )
    expect(session.ratings.q1).toEqual({ rating: 'partial', note: 'Missed refresh tokens' })
  })

  it('lets the interviewer change a rating before completion', () => {
    const first = unwrap(rateAnswer(inProgressSession(), INTERVIEWER, 'q1', 'incorrect')).session
    const { session } = unwrap(rateAnswer(first, INTERVIEWER, 'q1', 'correct'))
    expect(session.ratings.q1).toEqual({ rating: 'correct' })
  })

  it('does not mutate the input session', () => {
    const original = inProgressSession()
    rateAnswer(original, INTERVIEWER, 'q1', 'correct')
    expect(original.ratings).toEqual({})
  })

  it.each([CANDIDATE, STRANGER])('rejects %s because only the interviewer can rate', (user) => {
    expect(rateAnswer(inProgressSession(), user, 'q1', 'correct')).toEqual({
      ok: false,
      error: 'not_interviewer',
    })
  })

  it('rejects a question that is not in the session', () => {
    expect(rateAnswer(inProgressSession(), INTERVIEWER, 'q99', 'correct')).toEqual({
      ok: false,
      error: 'unknown_question',
    })
  })

  it.each(['great', 'consistent', ''])('rejects the invalid rating %j', (rating) => {
    expect(
      rateAnswer(inProgressSession(), INTERVIEWER, 'q1', rating as unknown as PeerRating),
    ).toEqual({ ok: false, error: 'invalid_rating' })
  })

  it('rejects rating a completed session', () => {
    expect(rateAnswer(completedSession(), INTERVIEWER, 'q1', 'partial')).toEqual({
      ok: false,
      error: 'session_completed',
    })
  })
})

describe('completeSession', () => {
  it('lets the interviewer complete a fully rated session', () => {
    const { session } = unwrap(completeSession(fullyRated(), INTERVIEWER))
    expect(session.status).toBe('completed')
  })

  it('returns one mastery update per question from the final ratings', () => {
    const { masteryUpdates } = unwrap(completeSession(fullyRated(), INTERVIEWER))
    expect(masteryUpdates).toEqual([
      { topicId: 'topic-auth', outcome: 'correct' },
      { topicId: 'topic-db', outcome: 'incorrect' },
    ])
  })

  it('does not mutate the input session', () => {
    const original = fullyRated()
    completeSession(original, INTERVIEWER)
    expect(original.status).toBe('in_progress')
  })

  it('rejects completing a session whose questions were all removed with its topics', () => {
    expect(completeSession(inProgressSession({ questions: [], ratings: {} }), INTERVIEWER)).toEqual(
      { ok: false, error: 'no_questions' },
    )
  })

  it('rejects completion while a question is unrated', () => {
    const partlyRated = inProgressSession({ ratings: { q1: { rating: 'correct' } } })
    expect(completeSession(partlyRated, INTERVIEWER)).toEqual({
      ok: false,
      error: 'unrated_questions',
    })
  })

  it.each([CANDIDATE, STRANGER])('rejects %s because only the interviewer can complete', (user) => {
    expect(completeSession(fullyRated(), user)).toEqual({ ok: false, error: 'not_interviewer' })
  })

  it('rejects completing an already completed session', () => {
    expect(completeSession(completedSession(), INTERVIEWER)).toEqual({
      ok: false,
      error: 'session_completed',
    })
  })
})

describe('revokeInterviewer', () => {
  it('clears the interviewer and the invite', () => {
    const { session } = unwrap(revokeInterviewer(inProgressSession(), CANDIDATE))
    expect(session.interviewerId).toBeNull()
    expect(session.invite).toBeNull()
  })

  it('does not mutate the input session', () => {
    const original = inProgressSession()
    revokeInterviewer(original, CANDIDATE)
    expect(original.interviewerId).toBe(INTERVIEWER)
  })

  it.each([INTERVIEWER, STRANGER])('rejects %s because only the candidate can revoke', (user) => {
    expect(revokeInterviewer(inProgressSession(), user)).toEqual({
      ok: false,
      error: 'not_candidate',
    })
  })

  describe("discards the revoked interviewer's ratings before completion", () => {
    it('resets ratings and moves the session back to not_started', () => {
      const { session } = unwrap(revokeInterviewer(fullyRated(), CANDIDATE))
      expect(session.ratings).toEqual({})
      expect(session.status).toBe('not_started')
    })

    it('stops a new interviewer from completing with the old ratings', () => {
      const revoked = unwrap(revokeInterviewer(fullyRated(), CANDIDATE)).session
      const { session: reinvited, invite } = unwrap(createInvite(revoked, CANDIDATE, NOW))
      const { session } = unwrap(joinSession(reinvited, STRANGER, invite.token, NOW))
      expect(completeSession(session, STRANGER)).toEqual({
        ok: false,
        error: 'unrated_questions',
      })
    })

    it('keeps the ratings of a completed session, which is read-only', () => {
      const { session } = unwrap(revokeInterviewer(completedSession(), CANDIDATE))
      expect(session.ratings).toEqual(completedSession().ratings)
    })
  })

  it('is allowed after completion', () => {
    const { session } = unwrap(revokeInterviewer(completedSession(), CANDIDATE))
    expect(session.interviewerId).toBeNull()
    expect(session.status).toBe('completed')
  })

  describe('the revoked interviewer loses access immediately', () => {
    const revoked = () => unwrap(revokeInterviewer(inProgressSession(), CANDIDATE)).session

    it('cannot view the session', () => {
      expect(canViewSession(revoked(), INTERVIEWER)).toBe(false)
    })

    it('cannot see reference answers', () => {
      expect(canSeeReferenceAnswers(revoked(), INTERVIEWER)).toBe(false)
    })

    it('cannot rate answers', () => {
      expect(rateAnswer(revoked(), INTERVIEWER, 'q1', 'correct')).toEqual({
        ok: false,
        error: 'not_interviewer',
      })
    })

    it('cannot complete the session', () => {
      expect(completeSession(revoked(), INTERVIEWER)).toEqual({
        ok: false,
        error: 'not_interviewer',
      })
    })

    it('cannot rejoin with the old link', () => {
      expect(joinSession(revoked(), INTERVIEWER, TOKEN, NOW)).toEqual({
        ok: false,
        error: 'no_invite',
      })
    })

    it('loses read access to a completed session too', () => {
      const session = unwrap(revokeInterviewer(completedSession(), CANDIDATE)).session
      expect(canViewSession(session, INTERVIEWER)).toBe(false)
      expect(canSeeReferenceAnswers(session, INTERVIEWER)).toBe(false)
    })
  })

  it('lets a new interviewer join with a fresh invite after revocation', () => {
    const revoked = unwrap(revokeInterviewer(inProgressSession(), CANDIDATE)).session
    const { session: reinvited, invite } = unwrap(createInvite(revoked, CANDIDATE, NOW))
    const { session } = unwrap(joinSession(reinvited, STRANGER, invite.token, NOW))
    expect(session.interviewerId).toBe(STRANGER)
  })
})

describe('toMasteryOutcome', () => {
  it.each(['correct', 'partial', 'incorrect'] as const)('maps %s 1:1 to §5.2', (rating) => {
    expect(toMasteryOutcome(rating)).toBe(rating)
  })
})
