import { checkCitations, type Citation, type RepoFileIndex } from './citations'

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
  draft: readonly DraftTopic[],
  files: RepoFileIndex,
): KnowledgeMapCheck {
  if (draft.length < MIN_TOPICS || draft.length > MAX_TOPICS) {
    return {
      ok: false,
      errors: [`Expected ${MIN_TOPICS} to ${MAX_TOPICS} topics, got ${draft.length}.`],
    }
  }

  const errors: string[] = []
  const topics: KnowledgeTopic[] = []
  const seenTitles = new Set<string>()

  draft.forEach((topic, i) => {
    const title = topic.title.trim()
    const label = title || `Topic ${i + 1}`
    const key = title.toLowerCase()

    if (!title) errors.push(`Topic ${i + 1} has no title.`)
    else if (seenTitles.has(key)) errors.push(`Duplicate topic title "${title}".`)
    seenTitles.add(key)

    if (!topic.summary.trim()) errors.push(`Topic ${i + 1} (${label}) has no summary.`)

    if (topic.citations.length === 0) {
      errors.push(`${label} needs at least one citation.`)
    }
    const { valid, invalid } = checkCitations(topic.citations, files)
    for (const { citation, reason } of invalid) {
      errors.push(`${label} cites ${citation}: ${reason}.`)
    }

    topics.push({ title, summary: topic.summary.trim(), citations: valid })
  })

  return errors.length > 0 ? { ok: false, errors } : { ok: true, topics }
}
