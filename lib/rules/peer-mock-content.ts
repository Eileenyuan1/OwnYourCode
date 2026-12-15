import type { Citation, RepoFileIndex } from './citations'
import { checkDraftQuestions, type DraftQuestion } from './draft-questions'

/** A question as the model proposes it. `topic` is the 1-based number of a saved topic. */
export type DraftPeerQuestion = DraftQuestion & { referenceAnswer: string }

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
 * PRD F7: exactly 5 grounded questions (checkDraftQuestions), each also with a reference
 * answer.
 */
export function checkPeerQuestions(
  draft: readonly DraftPeerQuestion[],
  topicCount: number,
  files: RepoFileIndex,
): PeerQuestionsCheck {
  const checked = checkDraftQuestions(draft, topicCount, files, PEER_QUESTION_COUNT, (q, label) =>
    q.referenceAnswer.trim() ? [] : [`${label}: missing reference answer.`],
  )
  if (!checked.ok) return checked
  return {
    ok: true,
    questions: checked.questions.map((question, i) => ({
      ...question,
      referenceAnswer: draft[i].referenceAnswer.trim(),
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
