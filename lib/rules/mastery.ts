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

export function applyOutcome(mastery: Mastery, outcome: MasteryOutcome): Mastery {
  const score = Math.min(100, Math.max(0, mastery.score + DELTAS[outcome]))
  return { score, attempts: mastery.attempts + 1 }
}

export function isWeak(mastery: Mastery): boolean {
  return mastery.attempts >= 1 && mastery.score < 40
}

export function recommendWeakTopics<T extends { mastery: Mastery }>(topics: T[]): T[] {
  return topics.filter((t) => isWeak(t.mastery)).sort((a, b) => a.mastery.score - b.mastery.score)
}
