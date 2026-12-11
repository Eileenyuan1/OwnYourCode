import 'server-only'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import {
  applyOutcome,
  INITIAL_MASTERY,
  recommendWeakTopics,
  type Mastery,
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

        const saved = await tx.mastery.findUnique({
          where: { userId_topicId: { userId, topicId } },
          select: { score: true, attempts: true },
        })
        const next = outcomes.reduce<Mastery>(applyOutcome, saved ?? INITIAL_MASTERY)
        await tx.mastery.upsert({
          where: { userId_topicId: { userId, topicId } },
          create: { userId, topicId, ...next },
          update: next,
        })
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
