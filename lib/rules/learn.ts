import { citationProblem, parseCitation, type Citation, type RepoFileIndex } from './citations'

/** A quiz question as the model proposes it: citations are raw `path:start-end` strings. */
export type DraftQuizQuestion = {
  question: string
  options: string[]
  /** Index of the correct option, counting from 0. */
  answerIndex: number
  citations: string[]
}

export type DraftLesson = { explanation: string; citations: string[]; quiz: DraftQuizQuestion[] }

export type QuizQuestion = Omit<DraftQuizQuestion, 'citations'> & { citations: Citation[] }

/** A lesson whose explanation and questions all cite real files and lines. */
export type Lesson = { explanation: string; citations: Citation[]; quiz: QuizQuestion[] }

export type DraftFollowUp = { answer: string; citations: string[] }
export type FollowUpAnswer = { answer: string; citations: Citation[] }

export type RuleCheck<T> = ({ ok: true } & T) | { ok: false; errors: string[] }

export const MIN_QUIZ_QUESTIONS = 2
export const MAX_QUIZ_QUESTIONS = 3
export const MIN_OPTIONS = 3
export const MAX_OPTIONS = 4
/** Longest follow-up question a student can ask, in characters. */
export const MAX_QUESTION_LENGTH = 500

// Errors name parts by position only: they go back to the model in a regeneration
// prompt, so they must never repeat model-written (repo-influenced) text.

function checkCited(label: string, text: string, citations: string[], files: RepoFileIndex) {
  const errors: string[] = []
  if (!text.trim()) errors.push(`${label}: missing text.`)
  if (citations.length === 0) errors.push(`${label}: needs at least one citation.`)
  citations.forEach((citation, i) => {
    const problem = citationProblem(citation, files)
    if (problem) errors.push(`${label}, citation ${i + 1}: ${problem}.`)
  })
  return errors
}

function checkOptions(label: string, question: DraftQuizQuestion): string[] {
  const { options, answerIndex } = question
  if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
    return [`${label}: needs ${MIN_OPTIONS} to ${MAX_OPTIONS} options, got ${options.length}.`]
  }

  const errors: string[] = []
  const firstWithText = new Map<string, number>()
  options.forEach((option, i) => {
    const key = option.trim().toLowerCase()
    if (!key) errors.push(`${label}, option ${i + 1}: missing text.`)
    else if (firstWithText.has(key)) {
      errors.push(`${label}, option ${i + 1}: duplicates option ${firstWithText.get(key)}.`)
    } else firstWithText.set(key, i + 1)
  })
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
    errors.push(`${label}: the answer must be the number of one option, counting from 0.`)
  }
  return errors
}

const parseAll = (citations: string[]) => citations.map((text) => parseCitation(text)!)

/** PRD F4: a cited explanation and a 2 to 3 question quiz, every question cited (PRD §6). */
export function checkLesson(
  draft: DraftLesson,
  files: RepoFileIndex,
): RuleCheck<{ lesson: Lesson }> {
  const errors = checkCited('Explanation', draft.explanation, draft.citations, files)

  const count = draft.quiz.length
  if (count < MIN_QUIZ_QUESTIONS || count > MAX_QUIZ_QUESTIONS) {
    errors.push(
      `Expected ${MIN_QUIZ_QUESTIONS} to ${MAX_QUIZ_QUESTIONS} quiz questions, got ${count}.`,
    )
  }
  draft.quiz.forEach((question, i) => {
    const label = `Question ${i + 1}`
    errors.push(...checkCited(label, question.question, question.citations, files))
    errors.push(...checkOptions(label, question))
  })

  if (errors.length > 0) return { ok: false, errors }
  return {
    ok: true,
    lesson: {
      explanation: draft.explanation.trim(),
      citations: parseAll(draft.citations),
      quiz: draft.quiz.map((question) => ({
        question: question.question.trim(),
        options: question.options.map((option) => option.trim()),
        answerIndex: question.answerIndex,
        citations: parseAll(question.citations),
      })),
    },
  }
}

/** PRD F4: a follow-up answer needs text and at least one valid citation. */
export function checkFollowUp(
  draft: DraftFollowUp,
  files: RepoFileIndex,
): RuleCheck<{ answer: FollowUpAnswer }> {
  const errors = checkCited('Answer', draft.answer, draft.citations, files)
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, answer: { answer: draft.answer.trim(), citations: parseAll(draft.citations) } }
}

export type QuizOutcome = 'correct' | 'incorrect'

export type QuizGrade =
  | {
      ok: true
      /** Per question: whether the student was right, and the correct option. */
      results: { correct: boolean; answerIndex: number }[]
      /** §5.2 mastery outcomes, one per question. */
      outcomes: QuizOutcome[]
    }
  | { ok: false; error: string }

/** Grades one quiz attempt. `answers` comes from the client, so it is checked first. */
export function gradeQuiz(quiz: readonly QuizQuestion[], answers: unknown): QuizGrade {
  const valid =
    Array.isArray(answers) &&
    answers.length === quiz.length &&
    answers.every(
      (answer, i) => Number.isInteger(answer) && answer >= 0 && answer < quiz[i].options.length,
    )
  if (!valid) return { ok: false, error: 'Please answer every question.' }

  const results = quiz.map((question, i) => ({
    correct: answers[i] === question.answerIndex,
    answerIndex: question.answerIndex,
  }))
  return {
    ok: true,
    results,
    outcomes: results.map(({ correct }) => (correct ? 'correct' : 'incorrect')),
  }
}
