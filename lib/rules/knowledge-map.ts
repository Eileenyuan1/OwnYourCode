import type { Citation, RepoFileIndex } from './citations'

/** A topic as the model proposes it: citations are raw `path:start-end` strings. */
export type DraftTopic = { title: string; summary: string; citations: string[] }

/** A topic whose citations all point at real files and lines. */
export type KnowledgeTopic = { title: string; summary: string; citations: Citation[] }

export type KnowledgeMapCheck =
  { ok: true; topics: KnowledgeTopic[] } | { ok: false; errors: string[] }

export const MIN_TOPICS = 4
export const MAX_TOPICS = 8

/** PRD F3: 4 to 8 topics, each with a title, a summary, and at least one valid citation. */
export function checkKnowledgeMap(
  _draft: readonly DraftTopic[],
  _files: RepoFileIndex,
): KnowledgeMapCheck {
  throw new Error('not implemented')
}
