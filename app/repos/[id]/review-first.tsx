import type { WeakTopic } from '@/lib/db/mastery'

/** PRD F6: weak topics to review before the rest of the map. Renders nothing when none. */
export function ReviewFirst({ repoId, topics }: { repoId: string; topics: WeakTopic[] }) {
  void repoId
  void topics
  throw new Error('not implemented')
}
