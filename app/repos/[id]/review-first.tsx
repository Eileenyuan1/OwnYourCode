import Link from 'next/link'
import type { WeakTopic } from '@/lib/db/mastery'

/** PRD F6: weak topics to review before the rest of the map. Renders nothing when none. */
export function ReviewFirst({ repoId, topics }: { repoId: string; topics: WeakTopic[] }) {
  if (topics.length === 0) return null
  return (
    <section aria-labelledby="review-first" className="flex flex-col gap-3">
      <h2 id="review-first" className="text-xl font-semibold">
        Review these first
      </h2>
      <ul className="flex flex-col gap-2">
        {topics.map((topic) => (
          <li key={topic.id} className="flex items-baseline justify-between gap-4">
            <Link
              href={`/repos/${repoId}/learn/${topic.position}`}
              className="font-medium underline underline-offset-4"
            >
              {topic.title}
            </Link>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              Score {topic.score} / 100
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
