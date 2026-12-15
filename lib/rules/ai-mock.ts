import type { MasteryOutcome } from './mastery'

export type AiMockStatus = 'not_started' | 'in_progress' | 'completed'

/** PRD F5: every graded answer gets exactly one of these. */
export type Verdict = 'consistent' | 'unclear' | 'contradicts'

export const VERDICTS: readonly Verdict[] = ['consistent', 'unclear', 'contradicts']

/** Where the interview is: a question's first answer, or its one follow-up. */
export type TurnStage = 'answer' | 'follow_up'

export type Turn = { questionId: string; stage: TurnStage }

export type AiMockQuestionState = {
  id: string
  topicId: string
  /** Verdict on the first answer, null until graded. */
  verdict: Verdict | null
  /** Set when the first answer was unclear; its verdict is null until graded. */
  followUp: { verdict: Verdict | null } | null
}

export type AiMockSession = {
  candidateId: string
  status: AiMockStatus
  questions: AiMockQuestionState[]
}

export type AiMockError =
  'not_candidate' | 'session_completed' | 'not_current_question' | 'no_questions'

export type AiMockResult<T> = ({ ok: true } & T) | { ok: false; error: AiMockError }

export type MasteryUpdate = { topicId: string; outcome: MasteryOutcome }

function fail(error: AiMockError): { ok: false; error: AiMockError } {
  return { ok: false, error }
}

export function createAiMockSession(
  userId: string,
  repoOwnerId: string,
  questions: { id: string; topicId: string }[],
): AiMockResult<{ session: AiMockSession }> {
  if (userId !== repoOwnerId) return fail('not_candidate')
  return {
    ok: true,
    session: {
      candidateId: userId,
      status: 'not_started',
      questions: questions.map(({ id, topicId }) => ({
        id,
        topicId,
        verdict: null,
        followUp: null,
      })),
    },
  }
}

/** The first question still waiting on an answer or on its follow-up answer. */
export function currentTurn(session: AiMockSession): Turn | null {
  for (const question of session.questions) {
    if (question.verdict === null) return { questionId: question.id, stage: 'answer' }
    if (question.followUp && question.followUp.verdict === null) {
      return { questionId: question.id, stage: 'follow_up' }
    }
  }
  return null
}

/** PRD §5.3: only the candidate answers, only the current turn, never after completion. */
export function checkCanAnswer(
  session: AiMockSession,
  userId: string,
  questionId: string,
): AiMockResult<{ turn: Turn }> {
  if (userId !== session.candidateId) return fail('not_candidate')
  // Rebuilding the repo's topics deletes their questions; nothing is left to answer.
  if (session.questions.length === 0) return fail('no_questions')
  const turn = currentTurn(session)
  if (session.status === 'completed' || !turn) return fail('session_completed')
  if (turn.questionId !== questionId) return fail('not_current_question')
  return { ok: true, turn }
}

/**
 * The verdict that scores a question (PRD §5.2): the follow-up verdict when a follow-up was
 * asked, otherwise the first verdict. Null until the question is resolved.
 */
export function finalVerdict(question: AiMockQuestionState): Verdict | null {
  return question.followUp ? question.followUp.verdict : question.verdict
}

/**
 * Records the verdict on the current turn. An unclear first answer opens the one follow-up;
 * the follow-up answer never opens another. The session completes once every question is
 * resolved. Only a question's final verdict changes the topic's mastery (PRD §5.2), so the
 * unclear answer that opens a follow-up returns no mastery update.
 */
export function recordVerdict(
  session: AiMockSession,
  userId: string,
  questionId: string,
  verdict: Verdict,
): AiMockResult<{
  session: AiMockSession
  turn: Turn
  followUpAsked: boolean
  masteryUpdate: MasteryUpdate | null
}> {
  const allowed = checkCanAnswer(session, userId, questionId)
  if (!allowed.ok) return allowed
  const { turn } = allowed

  const followUpAsked = turn.stage === 'answer' && verdict === 'unclear'
  const questions = session.questions.map((question) => {
    if (question.id !== questionId) return question
    if (turn.stage === 'follow_up') return { ...question, followUp: { verdict } }
    return { ...question, verdict, followUp: followUpAsked ? { verdict: null } : null }
  })
  const next = { ...session, questions }
  const topicId = session.questions.find((question) => question.id === questionId)!.topicId
  return {
    ok: true,
    session: { ...next, status: currentTurn(next) ? 'in_progress' : 'completed' },
    turn,
    followUpAsked,
    masteryUpdate: followUpAsked ? null : { topicId, outcome: verdict },
  }
}

export function canViewReport(session: AiMockSession, userId: string): boolean {
  return userId === session.candidateId && session.status === 'completed'
}
