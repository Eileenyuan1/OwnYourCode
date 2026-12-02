import { describe, expect, it } from 'vitest'
import { checkKnowledgeMap, MAX_TOPICS, MIN_TOPICS, type DraftTopic } from './knowledge-map'

const files = new Map([
  ['src/auth.ts', 40],
  ['src/db.ts', 20],
  ['README.md', 10],
])

function topic(n: number, overrides: Partial<DraftTopic> = {}): DraftTopic {
  return {
    title: `Topic ${n}`,
    summary: `Summary ${n}`,
    citations: ['src/auth.ts:1-5'],
    ...overrides,
  }
}

function topics(count: number): DraftTopic[] {
  return Array.from({ length: count }, (_, i) => topic(i + 1))
}

function errorsOf(draft: DraftTopic[]): string[] {
  const result = checkKnowledgeMap(draft, files)
  return result.ok ? [] : result.errors
}

describe('checkKnowledgeMap', () => {
  it('accepts a valid map and returns parsed citations', () => {
    const result = checkKnowledgeMap(
      [topic(1, { citations: ['src/auth.ts:10-20', 'README.md'] }), ...topics(4).slice(1)],
      files,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.topics).toHaveLength(4)
    expect(result.topics[0]).toEqual({
      title: 'Topic 1',
      summary: 'Summary 1',
      citations: [{ path: 'src/auth.ts', startLine: 10, endLine: 20 }, { path: 'README.md' }],
    })
  })

  describe('topic count', () => {
    it.each([MIN_TOPICS, MAX_TOPICS])('accepts %i topics', (count) => {
      expect(checkKnowledgeMap(topics(count), files).ok).toBe(true)
    })

    it.each([0, MIN_TOPICS - 1, MAX_TOPICS + 1])('rejects %i topics', (count) => {
      expect(errorsOf(topics(count))).toEqual([expect.stringMatching(/4 to 8 topics/)])
    })
  })

  it('rejects a blank title or summary', () => {
    const draft = [topic(1, { title: '  ' }), topic(2, { summary: '' }), ...topics(4).slice(2)]

    expect(errorsOf(draft)).toEqual([
      expect.stringMatching(/topic 1.*title/i),
      expect.stringMatching(/topic 2.*summary/i),
    ])
  })

  it('rejects a topic with no citations', () => {
    expect(errorsOf([topic(1, { citations: [] }), ...topics(4).slice(1)])).toEqual([
      expect.stringMatching(/Topic 1.*at least one citation/),
    ])
  })

  it('rejects the map when any citation is invalid, naming it (PRD §6 regeneration)', () => {
    const draft = [
      topic(1, { citations: ['src/auth.ts:1-5', 'src/missing.ts'] }),
      ...topics(4).slice(1),
    ]

    expect(errorsOf(draft)).toEqual([
      expect.stringMatching(/Topic 1.*src\/missing\.ts.*not in the repo/),
    ])
  })

  it('rejects duplicate titles, ignoring case and spaces (team decision)', () => {
    const draft = [
      topic(1, { title: 'Auth' }),
      topic(2, { title: ' auth ' }),
      ...topics(4).slice(2),
    ]

    expect(errorsOf(draft)).toEqual([expect.stringMatching(/duplicate.*auth/i)])
  })

  it('reports every problem at once so one regeneration can fix them all', () => {
    const draft = [topic(1, { title: '', summary: '', citations: [] }), ...topics(4).slice(1)]

    expect(errorsOf(draft)).toHaveLength(3)
  })
})
