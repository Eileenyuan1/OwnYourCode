import { describe, expect, it } from 'vitest'
import {
  AI_MOCK_QUESTION_COUNT,
  MAX_ANSWER_LENGTH,
  checkAiMockQuestions,
  checkAnswerText,
  checkVerdict,
  type DraftAiMockQuestion,
  type DraftVerdict,
} from './ai-mock-content'

const files = new Map([
  ['src/auth.ts', 30],
  ['src/db.ts', 10],
])

function draft(count: number, citation = 'src/auth.ts:1-5'): DraftAiMockQuestion[] {
  return Array.from({ length: count }, (_, i) => ({
    topic: (i % 2) + 1,
    question: ` Question ${i + 1}? `,
    citations: [citation],
  }))
}

describe('checkAiMockQuestions', () => {
  it('accepts exactly 5 questions with valid citations', () => {
    const result = checkAiMockQuestions(draft(AI_MOCK_QUESTION_COUNT), 2, files)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.questions).toHaveLength(5)
    expect(result.questions[1]).toEqual({
      topicIndex: 1,
      prompt: 'Question 2?',
      citations: [{ path: 'src/auth.ts', startLine: 1, endLine: 5 }],
    })
  })

  it.each([4, 6])('rejects %i questions', (count) => {
    expect(checkAiMockQuestions(draft(count), 2, files)).toEqual({
      ok: false,
      errors: [`Expected 5 questions, got ${count}.`],
    })
  })

  it('rejects a citation to a file that is not in the repo, by position only', () => {
    const result = checkAiMockQuestions(draft(5, 'src/secret-name.ts'), 2, files)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors[0]).toBe('Question 1, citation 1: file is not in the repo.')
    expect(result.errors.join(' ')).not.toContain('secret-name')
  })

  it('rejects a missing citation, a missing question, and an unknown topic', () => {
    const questions = draft(5)
    questions[0] = { topic: 3, question: ' ', citations: [] }
    const result = checkAiMockQuestions(questions, 2, files)
    expect(result).toEqual({
      ok: false,
      errors: [
        'Question 1: topic must be 1 to 2.',
        'Question 1: missing question.',
        'Question 1: needs at least one citation.',
      ],
    })
  })
})

describe('checkVerdict', () => {
  const valid: DraftVerdict = {
    verdict: 'consistent',
    citation: 'src/db.ts:2-4',
    feedback: ' Matches the code. ',
  }

  it('accepts a verdict with one valid citation', () => {
    expect(checkVerdict(valid, files, true)).toEqual({
      ok: true,
      graded: {
        verdict: 'consistent',
        citation: { path: 'src/db.ts', startLine: 2, endLine: 4 },
        feedback: 'Matches the code.',
      },
    })
  })

  it('rejects any verdict outside consistent, unclear, and contradicts', () => {
    expect(checkVerdict({ ...valid, verdict: 'correct' }, files, true)).toEqual({
      ok: false,
      errors: ['Verdict must be consistent, unclear, or contradicts.'],
    })
  })

  it('rejects an invalid citation and missing feedback', () => {
    expect(
      checkVerdict({ ...valid, citation: 'src/db.ts:9-20', feedback: '' }, files, true),
    ).toEqual({
      ok: false,
      errors: ['Citation: line range is past the end of the file.', 'Missing feedback.'],
    })
  })

  it('requires a follow-up question for an unclear first answer', () => {
    expect(checkVerdict({ ...valid, verdict: 'unclear' }, files, true)).toEqual({
      ok: false,
      errors: ['An unclear verdict needs a follow-up question.'],
    })
    expect(
      checkVerdict({ ...valid, verdict: 'unclear', followUp: ' Which file? ' }, files, true),
    ).toMatchObject({ ok: true, graded: { verdict: 'unclear', followUp: 'Which file?' } })
  })

  it('drops a follow-up when none is allowed or the verdict is not unclear', () => {
    const asked = checkVerdict({ ...valid, verdict: 'unclear', followUp: 'Again?' }, files, false)
    expect(asked.ok && asked.graded.followUp).toBeUndefined()
    const consistent = checkVerdict({ ...valid, followUp: 'Why?' }, files, true)
    expect(consistent.ok && consistent.graded.followUp).toBeUndefined()
  })
})

describe('checkAnswerText', () => {
  it('trims the answer', () => {
    expect(checkAnswerText('  JWT in a cookie. ')).toEqual({ ok: true, answer: 'JWT in a cookie.' })
  })

  it('rejects a blank answer and one longer than the limit', () => {
    expect(checkAnswerText('   ')).toEqual({ ok: false })
    expect(checkAnswerText('x'.repeat(MAX_ANSWER_LENGTH + 1))).toEqual({ ok: false })
    expect(checkAnswerText('x'.repeat(MAX_ANSWER_LENGTH)).ok).toBe(true)
  })
})
