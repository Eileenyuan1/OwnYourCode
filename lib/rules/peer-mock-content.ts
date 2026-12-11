import type { Citation, RepoFileIndex } from './citations'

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

export function checkPeerQuestions(
  draft: readonly DraftPeerQuestion[],
  topicCount: number,
  files: RepoFileIndex,
): PeerQuestionsCheck {
  void draft
  void topicCount
  void files
  throw new Error('not implemented')
}

export function checkNote(note: string | undefined): { ok: true; note?: string } | { ok: false } {
  void note
  throw new Error('not implemented')
}
