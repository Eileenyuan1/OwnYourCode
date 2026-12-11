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

export type AiMockError = 'not_candidate' | 'session_completed' | 'not_current_question'

export type AiMockResult<T> = ({ ok: true } & T) | { ok: false; error: AiMockError }

export type MasteryUpdate = { topicId: string; outcome: MasteryOutcome }

export function createAiMockSession(
  _userId: string,
  _repoOwnerId: string,
  _questions: { id: string; topicId: string }[],
): AiMockResult<{ session: AiMockSession }> {
  throw new Error('not implemented')
}

export function currentTurn(_session: AiMockSession): Turn | null {
  throw new Error('not implemented')
}

export function checkCanAnswer(
  _session: AiMockSession,
  _userId: string,
  _questionId: string,
): AiMockResult<{ turn: Turn }> {
  throw new Error('not implemented')
}

export function recordVerdict(
  _session: AiMockSession,
  _userId: string,
  _questionId: string,
  _verdict: Verdict,
): AiMockResult<{
  session: AiMockSession
  turn: Turn
  followUpAsked: boolean
  masteryUpdate: MasteryUpdate
}> {
  throw new Error('not implemented')
}

export function canViewReport(_session: AiMockSession, _userId: string): boolean {
  throw new Error('not implemented')
}
