export type MasteryOutcome =
  'consistent' | 'correct' | 'unclear' | 'partial' | 'contradicts' | 'incorrect'

export type Mastery = { score: number; attempts: number }

export const INITIAL_MASTERY: Mastery = { score: 0, attempts: 0 }

const DELTAS: Record<MasteryOutcome, number> = {
  consistent: 10,
  correct: 10,
  unclear: 3,
  partial: 3,
  contradicts: -10,
  incorrect: -10,
}

export const MIN_SCORE = 0
export const MAX_SCORE = 100
const WEAK_THRESHOLD = 40

/** PRD §5.2: the points one outcome adds to the score, before clamping. */
export function outcomePoints(outcome: MasteryOutcome): number {
  return DELTAS[outcome]
}

export function applyOutcome(mastery: Mastery, outcome: MasteryOutcome): Mastery {
  const score = Math.min(MAX_SCORE, Math.max(MIN_SCORE, mastery.score + DELTAS[outcome]))
  return { score, attempts: mastery.attempts + 1 }
}

export function isWeak(mastery: Mastery): boolean {
  return mastery.attempts > 0 && mastery.score < WEAK_THRESHOLD
}

// filter() returns a copy, so sorting never mutates the caller's array.
// Array.prototype.sort is stable (ES2019+), so equal scores keep input order.
export function recommendWeakTopics<T extends { mastery: Mastery }>(topics: T[]): T[] {
  return topics
    .filter((topic) => isWeak(topic.mastery))
    .sort((a, b) => a.mastery.score - b.mastery.score)
}
