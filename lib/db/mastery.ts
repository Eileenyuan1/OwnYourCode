import 'server-only'
import type { PrismaClient } from '@/lib/generated/prisma/client'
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

export function createMasteryStore(db: PrismaClient): MasteryDbStore {
  void db
  async function record(userId: string, updates: MasteryUpdate[]): Promise<boolean> {
    void userId
    void updates
    throw new Error('not implemented')
  }
  async function weakTopics(userId: string, repoId: string): Promise<WeakTopic[]> {
    void userId
    void repoId
    throw new Error('not implemented')
  }
  return { record, weakTopics }
}
