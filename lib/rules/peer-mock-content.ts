import { citationProblem, parseCitation, type Citation, type RepoFileIndex } from './citations'

/** A question as the model proposes it. `topic` is the 1-based number of a saved topic. */
export type DraftPeerQuestion = {
  topic: number
  question: string
  referenceAnswer: string
  citations: string[]
}

/** A question whose topic exists and whose citations all point at real files and lines. */
export type PeerQuestion = {
  /** 0-based index into the saved topics. */
  topicIndex: number
  prompt: string
  referenceAnswer: string
  citations: Citation[]
}

export type PeerQuestionsCheck =
  { ok: true; questions: PeerQuestion[] } | { ok: false; errors: string[] }

export const PEER_QUESTION_COUNT = 5

export const MAX_NOTE_LENGTH = 500

/**
 * PRD F7: exactly 5 questions, each on a saved topic, with a question, a reference
 * answer, and at least one valid citation. Errors name questions by position only:
 * they go back to the model, so they never repeat model-written (repo-influenced) text.
 */
export function checkPeerQuestions(
  draft: readonly DraftPeerQuestion[],
  topicCount: number,
  files: RepoFileIndex,
): PeerQuestionsCheck {
  const errors: string[] = []
  if (draft.length !== PEER_QUESTION_COUNT) {
    errors.push(`Expected ${PEER_QUESTION_COUNT} questions, got ${draft.length}.`)
  }

  draft.forEach((question, i) => {
    const label = `Question ${i + 1}`
    if (!Number.isInteger(question.topic) || question.topic < 1 || question.topic > topicCount) {
      errors.push(`${label}: topic must be 1 to ${topicCount}.`)
    }
    if (!question.question.trim()) errors.push(`${label}: missing question.`)
    if (!question.referenceAnswer.trim()) errors.push(`${label}: missing reference answer.`)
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
      referenceAnswer: question.referenceAnswer.trim(),
      citations: question.citations.map((text) => parseCitation(text)!),
    })),
  }
}

/** An optional interviewer note: trimmed, blank means none, at most 500 characters. */
export function checkNote(note: string | undefined): { ok: true; note?: string } | { ok: false } {
  const trimmed = note?.trim()
  if (!trimmed) return { ok: true }
  if (trimmed.length > MAX_NOTE_LENGTH) return { ok: false }
  return { ok: true, note: trimmed }
}
