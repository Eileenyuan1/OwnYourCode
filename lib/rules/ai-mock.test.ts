import { describe, expect, it } from 'vitest'
import {
  canViewReport,
  checkCanAnswer,
  createAiMockSession,
  currentTurn,
  finalVerdict,
  recordVerdict,
  type AiMockSession,
  type Verdict,
} from './ai-mock'

const CANDIDATE = 'user-candidate'
const STRANGER = 'user-stranger'

const QUESTIONS = [
  { id: 'q1', topicId: 'topic-auth' },
  { id: 'q2', topicId: 'topic-db' },
]

function started(): AiMockSession {
  const result = createAiMockSession(CANDIDATE, CANDIDATE, QUESTIONS)
  if (!result.ok) throw new Error(result.error)
  return result.session
}

function record(session: AiMockSession, questionId: string, verdict: Verdict) {
  const result = recordVerdict(session, CANDIDATE, questionId, verdict)
  if (!result.ok) throw new Error(result.error)
  return result
}

describe('createAiMockSession', () => {
  it('creates a not started session with unanswered questions for the repo owner', () => {
    expect(started()).toEqual({
      candidateId: CANDIDATE,
      status: 'not_started',
      questions: [
        { id: 'q1', topicId: 'topic-auth', verdict: null, followUp: null },
        { id: 'q2', topicId: 'topic-db', verdict: null, followUp: null },
      ],
    })
  })

  it('rejects anyone but the repo owner', () => {
    expect(createAiMockSession(STRANGER, CANDIDATE, QUESTIONS)).toEqual({
      ok: false,
      error: 'not_candidate',
    })
  })
})

describe('currentTurn', () => {
  it('starts at the first question', () => {
    expect(currentTurn(started())).toEqual({ questionId: 'q1', stage: 'answer' })
  })

  it('waits on the follow-up after an unclear answer', () => {
    const { session } = record(started(), 'q1', 'unclear')
    expect(currentTurn(session)).toEqual({ questionId: 'q1', stage: 'follow_up' })
  })

  it('is null once every question is resolved', () => {
    const one = record(started(), 'q1', 'consistent').session
    expect(currentTurn(record(one, 'q2', 'contradicts').session)).toBeNull()
  })
})

describe('checkCanAnswer', () => {
  it('rejects an answer when the session has no questions left (topics rebuilt)', () => {
    const empty: AiMockSession = { candidateId: CANDIDATE, status: 'in_progress', questions: [] }
    expect(checkCanAnswer(empty, CANDIDATE, 'q1')).toEqual({ ok: false, error: 'no_questions' })
    expect(recordVerdict(empty, CANDIDATE, 'q1', 'consistent')).toEqual({
      ok: false,
      error: 'no_questions',
    })
  })

  it('lets the candidate answer the current question', () => {
    expect(checkCanAnswer(started(), CANDIDATE, 'q1')).toEqual({
      ok: true,
      turn: { questionId: 'q1', stage: 'answer' },
    })
  })

  it('rejects anyone but the candidate', () => {
    expect(checkCanAnswer(started(), STRANGER, 'q1')).toEqual({
      ok: false,
      error: 'not_candidate',
    })
  })

  it('rejects a question that is not the current one', () => {
    expect(checkCanAnswer(started(), CANDIDATE, 'q2')).toEqual({
      ok: false,
      error: 'not_current_question',
    })
  })

  it('rejects any answer once the session is completed', () => {
    const one = record(started(), 'q1', 'consistent').session
    const done = record(one, 'q2', 'consistent').session
    expect(checkCanAnswer(done, CANDIDATE, 'q2')).toEqual({
      ok: false,
      error: 'session_completed',
    })
  })
})

describe('recordVerdict', () => {
  it('moves not started to in progress on the first answer', () => {
    const result = record(started(), 'q1', 'consistent')
    expect(result.session.status).toBe('in_progress')
    expect(result.followUpAsked).toBe(false)
    expect(result.turn).toEqual({ questionId: 'q1', stage: 'answer' })
  })

  it('completes the session after the last question', () => {
    const one = record(started(), 'q1', 'consistent').session
    expect(record(one, 'q2', 'consistent').session.status).toBe('completed')
  })

  it('opens exactly one follow-up for an unclear first answer', () => {
    const result = record(started(), 'q1', 'unclear')
    expect(result.followUpAsked).toBe(true)
    expect(result.session.questions[0]).toEqual({
      id: 'q1',
      topicId: 'topic-auth',
      verdict: 'unclear',
      followUp: { verdict: null },
    })
    expect(result.session.status).toBe('in_progress')
  })

  it('does not ask a second follow-up when the follow-up answer is unclear', () => {
    const asked = record(started(), 'q1', 'unclear').session
    const result = record(asked, 'q1', 'unclear')
    expect(result.followUpAsked).toBe(false)
    expect(result.turn).toEqual({ questionId: 'q1', stage: 'follow_up' })
    expect(result.session.questions[0].followUp).toEqual({ verdict: 'unclear' })
    expect(currentTurn(result.session)).toEqual({ questionId: 'q2', stage: 'answer' })
  })

  it.each<Verdict>(['consistent', 'contradicts'])(
    'turns a %s first answer into a mastery update for the question topic',
    (verdict) => {
      expect(record(started(), 'q1', verdict).masteryUpdate).toEqual({
        topicId: 'topic-auth',
        outcome: verdict,
      })
    },
  )

  it('scores nothing for an unclear first answer, which only opens the follow-up', () => {
    expect(record(started(), 'q1', 'unclear').masteryUpdate).toBeNull()
  })

  it.each<Verdict>(['consistent', 'unclear', 'contradicts'])(
    'scores the question once, with the %s follow-up verdict as its final verdict',
    (verdict) => {
      const asked = record(started(), 'q1', 'unclear').session
      expect(record(asked, 'q1', verdict).masteryUpdate).toEqual({
        topicId: 'topic-auth',
        outcome: verdict,
      })
    },
  )

  it('rejects a stranger, a completed session, and a question out of turn', () => {
    const one = record(started(), 'q1', 'consistent').session
    const done = record(one, 'q2', 'consistent').session
    expect(recordVerdict(started(), STRANGER, 'q1', 'consistent')).toEqual({
      ok: false,
      error: 'not_candidate',
    })
    expect(recordVerdict(done, CANDIDATE, 'q2', 'consistent')).toEqual({
      ok: false,
      error: 'session_completed',
    })
    expect(recordVerdict(started(), CANDIDATE, 'q2', 'consistent')).toEqual({
      ok: false,
      error: 'not_current_question',
    })
  })

  it('does not mutate the session it was given', () => {
    const session = started()
    record(session, 'q1', 'unclear')
    expect(session).toEqual(started())
  })
})

describe('canViewReport', () => {
  it('lets only the candidate see the report, and only once completed', () => {
    const one = record(started(), 'q1', 'consistent').session
    const done = record(one, 'q2', 'consistent').session
    expect(canViewReport(one, CANDIDATE)).toBe(false)
    expect(canViewReport(done, CANDIDATE)).toBe(true)
    expect(canViewReport(done, STRANGER)).toBe(false)
  })
})

describe('finalVerdict', () => {
  it('is null until the question is resolved', () => {
    expect(finalVerdict(started().questions[0])).toBeNull()
    expect(finalVerdict(record(started(), 'q1', 'unclear').session.questions[0])).toBeNull()
  })

  it('is the first verdict without a follow-up, and the follow-up verdict with one', () => {
    expect(finalVerdict(record(started(), 'q1', 'contradicts').session.questions[0])).toBe(
      'contradicts',
    )
    const asked = record(started(), 'q1', 'unclear').session
    expect(finalVerdict(record(asked, 'q1', 'consistent').session.questions[0])).toBe('consistent')
  })
})
