import { describe, expect, it } from 'vitest'
import {
  applyOutcome,
  INITIAL_MASTERY,
  isWeak,
  outcomePoints,
  recommendWeakTopics,
  type Mastery,
  type MasteryOutcome,
} from './mastery'

describe('INITIAL_MASTERY', () => {
  it('starts at score 0 with no attempts', () => {
    expect(INITIAL_MASTERY).toEqual({ score: 0, attempts: 0 })
  })

  it('is not weak before any attempt', () => {
    expect(isWeak(INITIAL_MASTERY)).toBe(false)
  })
})

describe('outcomePoints', () => {
  it.each<[MasteryOutcome, number]>([
    ['consistent', 10],
    ['correct', 10],
    ['unclear', 3],
    ['partial', 3],
    ['contradicts', -10],
    ['incorrect', -10],
  ])('gives %s %i points (§5.2)', (outcome, points) => {
    expect(outcomePoints(outcome)).toBe(points)
  })
})

describe('applyOutcome', () => {
  describe('changes the score by the outcome delta', () => {
    it.each<[MasteryOutcome, number]>([
      ['consistent', 60],
      ['correct', 60],
      ['unclear', 53],
      ['partial', 53],
      ['contradicts', 40],
      ['incorrect', 40],
    ])('%s from 50 gives %i', (outcome, expected) => {
      expect(applyOutcome({ score: 50, attempts: 2 }, outcome).score).toBe(expected)
    })
  })

  describe('counts one attempt for every outcome', () => {
    it.each<MasteryOutcome>([
      'consistent',
      'correct',
      'unclear',
      'partial',
      'contradicts',
      'incorrect',
    ])('%s', (outcome) => {
      expect(applyOutcome({ score: 50, attempts: 2 }, outcome).attempts).toBe(3)
    })
  })

  it('does not mutate the input', () => {
    const mastery: Mastery = { score: 50, attempts: 2 }
    applyOutcome(mastery, 'correct')
    expect(mastery).toEqual({ score: 50, attempts: 2 })
  })

  describe('clamps the score to [0, 100]', () => {
    it.each<[number, MasteryOutcome, number]>([
      [0, 'contradicts', 0],
      [5, 'incorrect', 0],
      [95, 'correct', 100],
      [100, 'consistent', 100],
      [99, 'partial', 100],
      [100, 'contradicts', 90],
    ])('%i with %s gives %i', (score, outcome, expected) => {
      expect(applyOutcome({ score, attempts: 1 }, outcome).score).toBe(expected)
    })

    it('still counts the attempt when the score is clamped at 0', () => {
      expect(applyOutcome(INITIAL_MASTERY, 'contradicts')).toEqual({ score: 0, attempts: 1 })
    })
  })
})

describe('isWeak', () => {
  it('is weak below 40 after an attempt', () => {
    expect(isWeak({ score: 39, attempts: 1 })).toBe(true)
  })

  it('is not weak at exactly 40', () => {
    expect(isWeak({ score: 40, attempts: 1 })).toBe(false)
  })

  it('is not weak above 40', () => {
    expect(isWeak({ score: 80, attempts: 4 })).toBe(false)
  })

  it('is not weak at 0 with no attempts', () => {
    expect(isWeak({ score: 0, attempts: 0 })).toBe(false)
  })

  it('is weak at 0 after an attempt', () => {
    expect(isWeak({ score: 0, attempts: 1 })).toBe(true)
  })
})

describe('recommendWeakTopics', () => {
  type Topic = { id: string; mastery: Mastery }
  const topic = (id: string, score: number, attempts: number): Topic => ({
    id,
    mastery: { score, attempts },
  })

  it('returns only weak topics, excluding strong and unstarted ones', () => {
    const topics = [
      topic('auth', 20, 2),
      topic('db', 80, 3),
      topic('api', 0, 0),
      topic('ui', 39, 1),
      topic('ci', 40, 1),
    ]
    expect(recommendWeakTopics(topics).map((t) => t.id)).toEqual(['auth', 'ui'])
  })

  it('orders by score, lowest first', () => {
    const topics = [topic('a', 30, 1), topic('b', 0, 2), topic('c', 10, 1)]
    expect(recommendWeakTopics(topics).map((t) => t.id)).toEqual(['b', 'c', 'a'])
  })

  it('keeps input order for equal scores', () => {
    const topics = [topic('x', 10, 1), topic('y', 5, 1), topic('z', 10, 3), topic('w', 10, 2)]
    expect(recommendWeakTopics(topics).map((t) => t.id)).toEqual(['y', 'x', 'z', 'w'])
  })

  it('returns the original topic objects', () => {
    const auth = topic('auth', 20, 1)
    expect(recommendWeakTopics([auth])[0]).toBe(auth)
  })

  it('returns [] for an empty input', () => {
    expect(recommendWeakTopics([])).toEqual([])
  })

  it('returns [] when no topic is weak', () => {
    expect(recommendWeakTopics([topic('a', 50, 1), topic('b', 0, 0)])).toEqual([])
  })

  it('does not mutate the input array', () => {
    const topics = [topic('a', 30, 1), topic('b', 10, 1)]
    recommendWeakTopics(topics)
    expect(topics.map((t) => t.id)).toEqual(['a', 'b'])
  })
})
