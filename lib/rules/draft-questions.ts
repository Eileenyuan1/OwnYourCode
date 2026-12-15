import { citationProblem, parseCitation, type Citation, type RepoFileIndex } from './citations'

/** A question as the model proposes it. `topic` is the 1-based number of a saved topic. */
export type DraftQuestion = { topic: number; question: string; citations: string[] }

/** A question whose topic exists and whose citations all point at real files and lines. */
export type CheckedQuestion = {
  /** 0-based index into the saved topics. */
  topicIndex: number
  prompt: string
  citations: Citation[]
}

export type DraftQuestionsCheck =
  { ok: true; questions: CheckedQuestion[] } | { ok: false; errors: string[] }

/**
 * PRD §6 grounding for generated interview questions (F5 and F7): exactly `count` questions,
 * each on a saved topic, with a question and at least one valid citation. `extraProblems`
 * adds checks for fields one kind of question has, such as a reference answer. Errors name
 * questions by position only: they go back to the model, so they never repeat model-written
 * (repo-influenced) text.
 */
export function checkDraftQuestions<D extends DraftQuestion>(
  draft: readonly D[],
  topicCount: number,
  files: RepoFileIndex,
  count: number,
  extraProblems: (question: D, label: string) => string[] = () => [],
): DraftQuestionsCheck {
  const errors: string[] = []
  if (draft.length !== count) errors.push(`Expected ${count} questions, got ${draft.length}.`)

  draft.forEach((question, i) => {
    const label = `Question ${i + 1}`
    if (!Number.isInteger(question.topic) || question.topic < 1 || question.topic > topicCount) {
      errors.push(`${label}: topic must be 1 to ${topicCount}.`)
    }
    if (!question.question.trim()) errors.push(`${label}: missing question.`)
    errors.push(...extraProblems(question, label))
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
