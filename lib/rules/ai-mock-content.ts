import type { Citation, RepoFileIndex } from './citations'
import type { Verdict } from './ai-mock'

export const AI_MOCK_QUESTION_COUNT = 5

export const MAX_ANSWER_LENGTH = 4000

/** A question as the model proposes it. `topic` is the 1-based number of a saved topic. */
export type DraftAiMockQuestion = { topic: number; question: string; citations: string[] }

/** A question whose topic exists and whose citations all point at real files and lines. */
export type AiMockQuestionDraft = { topicIndex: number; prompt: string; citations: Citation[] }

export type AiMockQuestionsCheck =
  { ok: true; questions: AiMockQuestionDraft[] } | { ok: false; errors: string[] }

/** A verdict as the model proposes it. */
export type DraftVerdict = {
  verdict: string
  citation: string
  feedback: string
  followUp?: string
}

/** A checked verdict: one of the three values with exactly one valid citation. */
export type GradedAnswer = {
  verdict: Verdict
  citation: Citation
  feedback: string
  /** Only for an unclear first answer. */
  followUp?: string
}

export type VerdictCheck = { ok: true; graded: GradedAnswer } | { ok: false; errors: string[] }

export function checkAiMockQuestions(
  _draft: readonly DraftAiMockQuestion[],
  _topicCount: number,
  _files: RepoFileIndex,
): AiMockQuestionsCheck {
  throw new Error('not implemented')
}

export function checkVerdict(
  _draft: DraftVerdict,
  _files: RepoFileIndex,
  _followUpAllowed: boolean,
): VerdictCheck {
  throw new Error('not implemented')
}

export function checkAnswerText(_answer: string): { ok: true; answer: string } | { ok: false } {
  throw new Error('not implemented')
}
