import { VERDICTS, type Verdict } from './ai-mock'
import { citationProblem, parseCitation, type Citation, type RepoFileIndex } from './citations'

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

/**
 * PRD F5: exactly 5 questions, each on a saved topic with at least one valid citation.
 * Errors name questions by position only: they go back to the model, so they never repeat
 * model-written (repo-influenced) text.
 */
export function checkAiMockQuestions(
  draft: readonly DraftAiMockQuestion[],
  topicCount: number,
  files: RepoFileIndex,
): AiMockQuestionsCheck {
  const errors: string[] = []
  if (draft.length !== AI_MOCK_QUESTION_COUNT) {
    errors.push(`Expected ${AI_MOCK_QUESTION_COUNT} questions, got ${draft.length}.`)
  }

  draft.forEach((question, i) => {
    const label = `Question ${i + 1}`
    if (!Number.isInteger(question.topic) || question.topic < 1 || question.topic > topicCount) {
      errors.push(`${label}: topic must be 1 to ${topicCount}.`)
    }
    if (!question.question.trim()) errors.push(`${label}: missing question.`)
    if (question.citations.length === 0) errors.push(`${label}: needs at least one citation.`)
    question.citations.forEach((text, j) => {
      const problem = citationProblem(text, files)
      if (problem) errors.push(`${label}, citation ${j + 1}: ${problem}.`)
    })
  })

  if (errors.length > 0) return { ok: false, errors }
  return {
    ok: true,
    questions: draft.map((question) => ({
      topicIndex: question.topic - 1,
      prompt: question.question.trim(),
      citations: question.citations.map((text) => parseCitation(text)!),
    })),
  }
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
