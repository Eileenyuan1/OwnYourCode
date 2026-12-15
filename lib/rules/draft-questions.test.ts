import { describe, expect, it } from 'vitest'
import { checkDraftQuestions, type DraftQuestion } from './draft-questions'

const files = new Map([['src/auth.ts', 20]])

const question = (overrides: Partial<DraftQuestion> = {}): DraftQuestion => ({
  topic: 1,
  question: ' Why JWT? ',
  citations: ['src/auth.ts:1-5'],
  ...overrides,
})

describe('checkDraftQuestions (PRD §6)', () => {
  it('returns trimmed questions with a 0-based topic index and parsed citations', () => {
    expect(checkDraftQuestions([question(), question({ topic: 2 })], 2, files, 2)).toEqual({
      ok: true,
      questions: [
        {
          topicIndex: 0,
          prompt: 'Why JWT?',
          citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 5 }],
        },
        {
          topicIndex: 1,
          prompt: 'Why JWT?',
          citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 5 }],
        },
      ],
    })
  })

  it('names every problem by position, never by model text', () => {
    const result = checkDraftQuestions(
      [question({ topic: 3, question: ' ', citations: ['src/missing.ts'] })],
      2,
      files,
      2,
    )
    expect(result).toEqual({
      ok: false,
      errors: [
        'Expected 2 questions, got 1.',
        'Question 1: topic must be 1 to 2.',
        'Question 1: missing question.',
        'Question 1, citation 1: file is not in the repo.',
      ],
    })
  })

  it('adds extra problems after the question check and before the citations', () => {
    const result = checkDraftQuestions([question({ citations: [] })], 1, files, 1, (_, label) => [
      `${label}: missing reference answer.`,
    ])
    expect(result).toEqual({
      ok: false,
      errors: ['Question 1: missing reference answer.', 'Question 1: needs at least one citation.'],
    })
  })
})
