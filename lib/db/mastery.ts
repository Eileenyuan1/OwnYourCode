import 'server-only'
import type { Prisma, PrismaClient } from '@/lib/generated/prisma/client'
import {
  INITIAL_MASTERY,
  MAX_SCORE,
  MIN_SCORE,
  outcomePoints,
  recommendWeakTopics,
  type MasteryOutcome,
} from '@/lib/rules/mastery'
import type { MasteryStore, MasteryUpdate } from '@/lib/services/learn'

/** A weak topic of one repo for the "Review these first" list (PRD F6). */
export type WeakTopic = {
  id: string
  title: string
  position: number
  score: number
  attempts: number
}

export type MasteryDbStore = MasteryStore & {
  weakTopics: (userId: string, repoId: string) => Promise<WeakTopic[]>
}

/**
 * PRD §5.2 in SQL, for every mastery write (Learn, Peer Mock, AI Mock). Each outcome is an
 * increment followed by a clamp, the same as applyOutcome in order. The UPDATE locks the row
 * until the transaction ends, so two writers on one user and topic queue up instead of one
 * overwriting the other, which a read and then an upsert would allow. Prisma only, no raw SQL
 * (A03). Run it inside the caller's transaction.
 */
export async function applyOutcomesAtomically(
  tx: Prisma.TransactionClient,
  userId: string,
  topicId: string,
  outcomes: readonly MasteryOutcome[],
): Promise<void> {
  if (outcomes.length === 0) return
  // ON CONFLICT DO NOTHING: a concurrent first write never raises P2002, which would abort the
  // Postgres transaction.
  await tx.mastery.createMany({
    data: [{ userId, topicId, ...INITIAL_MASTERY }],
    skipDuplicates: true,
  })
  const key = { userId, topicId }
  for (const outcome of outcomes) {
    const points = outcomePoints(outcome)
    await tx.mastery.update({
      where: { userId_topicId: key },
      data: { score: { increment: points }, attempts: { increment: 1 } },
    })
    // Only the bound the increment moved toward can be crossed.
    const bound = points > 0 ? MAX_SCORE : MIN_SCORE
    await tx.mastery.updateMany({
      where: { ...key, score: points > 0 ? { gt: bound } : { lt: bound } },
      data: { score: bound },
    })
  }
}

/** Groups updates by topic, keeping the order each topic first appears in. */
function byTopic(updates: MasteryUpdate[]): Map<string, MasteryUpdate['outcome'][]> {
  const groups = new Map<string, MasteryUpdate['outcome'][]>()
  for (const { topicId, outcome } of updates) {
    groups.set(topicId, [...(groups.get(topicId) ?? []), outcome])
  }
  return groups
}

// Callers check that the topic's repo belongs to the user before recording (A01).
export function createMasteryStore(db: PrismaClient): MasteryDbStore {
  async function record(userId: string, updates: MasteryUpdate[]) {
    return db.$transaction(async (tx) => {
      let claimed = false
      for (const [topicId, outcomes] of byTopic(updates)) {
        // The unique (userId, topicId) index decides the first attempt, so two simultaneous
        // submits cannot both score. skipDuplicates (ON CONFLICT DO NOTHING) reports that
        // conflict as count 0: a raised P2002 would abort the Postgres transaction.
        const { count } = await tx.quizAttempt.createMany({
          data: [{ userId, topicId }],
          skipDuplicates: true,
        })
        if (count === 0) continue
        claimed = true

        await applyOutcomesAtomically(tx, userId, topicId, outcomes)
      }
      return claimed
    })
  }

  async function weakTopics(userId: string, repoId: string): Promise<WeakTopic[]> {
    const rows = await db.knowledgeTopic.findMany({
      where: { repoId },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        title: true,
        position: true,
        mastery: { where: { userId }, select: { score: true, attempts: true } },
      },
    })
    const topics = rows.map(({ mastery, ...topic }) => ({
      ...topic,
      // No row yet means not started, which is never weak.
      mastery: mastery[0] ?? INITIAL_MASTERY,
    }))
    return recommendWeakTopics(topics).map(({ mastery, ...topic }) => ({ ...topic, ...mastery }))
  }

  return { record, weakTopics }
}
