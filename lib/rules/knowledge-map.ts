import { parseCitation, type Citation, type RepoFileIndex } from './citations'

/** A topic as the model proposes it: citations are raw `path:start-end` strings. */
export type DraftTopic = { title: string; summary: string; citations: string[] }

/** A topic whose citations all point at real files and lines. */
export type KnowledgeTopic = { title: string; summary: string; citations: Citation[] }

export type KnowledgeMapCheck =
  { ok: true; topics: KnowledgeTopic[] } | { ok: false; errors: string[] }

export const MIN_TOPICS = 4
export const MAX_TOPICS = 8

function citationProblem(text: string, files: RepoFileIndex): string | null {
  const citation = parseCitation(text)
  if (!citation) return 'malformed citation'
  const lineCount = files.get(citation.path)
  if (lineCount === undefined) return 'file is not in the repo'
  if ((citation.endLine ?? 0) > lineCount) return 'line range is past the end of the file'
  return null
}

/**
 * PRD F3: 4 to 8 topics, each with a title, a summary, and at least one valid citation.
 * Errors name topics and citations by position only: they go back to the model in a
 * regeneration prompt, so they must never repeat model-written (repo-influenced) text.
 */
export function checkKnowledgeMap(
  draft: readonly DraftTopic[],
  files: RepoFileIndex,
): KnowledgeMapCheck {
  const errors: string[] = []
  if (draft.length < MIN_TOPICS || draft.length > MAX_TOPICS) {
    errors.push(`Expected ${MIN_TOPICS} to ${MAX_TOPICS} topics, got ${draft.length}.`)
  }

  const firstTopicWithTitle = new Map<string, number>()
  draft.forEach((topic, i) => {
    const label = `Topic ${i + 1}`
    const key = topic.title.trim().toLowerCase()

    if (!key) errors.push(`${label}: missing title.`)
    else if (firstTopicWithTitle.has(key)) {
      errors.push(`${label}: title duplicates topic ${firstTopicWithTitle.get(key)}.`)
    } else firstTopicWithTitle.set(key, i + 1)

    if (!topic.summary.trim()) errors.push(`${label}: missing summary.`)
    if (topic.citations.length === 0) errors.push(`${label}: needs at least one citation.`)

    topic.citations.forEach((text, j) => {
      const problem = citationProblem(text, files)
      if (problem) errors.push(`${label}, citation ${j + 1}: ${problem}.`)
    })
  })

  if (errors.length > 0) return { ok: false, errors }
  return {
    ok: true,
    topics: draft.map((topic) => ({
      title: topic.title.trim(),
      summary: topic.summary.trim(),
      citations: topic.citations.map((text) => parseCitation(text)!),
    })),
  }
}
