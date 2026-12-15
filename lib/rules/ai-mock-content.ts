import { VERDICTS, type Verdict } from './ai-mock'
import { citationProblem, parseCitation, type Citation, type RepoFileIndex } from './citations'
import {
  checkDraftQuestions,
  type CheckedQuestion,
  type DraftQuestion,
  type DraftQuestionsCheck,
} from './draft-questions'

export const AI_MOCK_QUESTION_COUNT = 5

export const MAX_ANSWER_LENGTH = 4000

export type DraftAiMockQuestion = DraftQuestion

/** A question whose topic exists and whose citations all point at real files and lines. */
export type AiMockQuestionDraft = CheckedQuestion

export type AiMockQuestionsCheck = DraftQuestionsCheck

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

/** PRD F5: exactly 5 grounded questions (checkDraftQuestions). */
export function checkAiMockQuestions(
  draft: readonly DraftAiMockQuestion[],
  topicCount: number,
  files: RepoFileIndex,
): AiMockQuestionsCheck {
  return checkDraftQuestions(draft, topicCount, files, AI_MOCK_QUESTION_COUNT)
}

function isVerdict(value: string): value is Verdict {
  return (VERDICTS as readonly string[]).includes(value)
}

/**
 * PRD F5: exactly one of the three verdicts with one valid citation. An unclear first answer
 * needs a follow-up question; otherwise any follow-up the model wrote is dropped.
 */
export function checkVerdict(
  draft: DraftVerdict,
  files: RepoFileIndex,
  followUpAllowed: boolean,
): VerdictCheck {
  const errors: string[] = []
  const verdict = draft.verdict.trim()
  if (!isVerdict(verdict)) errors.push('Verdict must be consistent, unclear, or contradicts.')
  const problem = citationProblem(draft.citation, files)
  if (problem) errors.push(`Citation: ${problem}.`)
  const feedback = draft.feedback.trim()
  if (!feedback) errors.push('Missing feedback.')
  const followUp = draft.followUp?.trim()
  const asksFollowUp = followUpAllowed && verdict === 'unclear'
  if (asksFollowUp && !followUp) errors.push('An unclear verdict needs a follow-up question.')

  if (errors.length > 0 || !isVerdict(verdict)) return { ok: false, errors }
  const graded: GradedAnswer = { verdict, citation: parseCitation(draft.citation)!, feedback }
  return { ok: true, graded: asksFollowUp ? { ...graded, followUp } : graded }
}

/** The candidate's answer: trimmed, not blank, at most 4000 characters. */
export function checkAnswerText(answer: string): { ok: true; answer: string } | { ok: false } {
  const trimmed = answer.trim()
  if (!trimmed || trimmed.length > MAX_ANSWER_LENGTH) return { ok: false }
  return { ok: true, answer: trimmed }
}
