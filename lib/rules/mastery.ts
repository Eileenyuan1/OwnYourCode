export type MasteryOutcome =
  'consistent' | 'correct' | 'unclear' | 'partial' | 'contradicts' | 'incorrect'

export type Mastery = { score: number; attempts: number }

export const INITIAL_MASTERY: Mastery = { score: 0, attempts: 0 }

export function applyOutcome(_mastery: Mastery, _outcome: MasteryOutcome): Mastery {
  throw new Error('not implemented')
}

export function isWeak(_mastery: Mastery): boolean {
  throw new Error('not implemented')
}

export function recommendWeakTopics<T extends { mastery: Mastery }>(_topics: T[]): T[] {
  throw new Error('not implemented')
}
