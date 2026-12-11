import Link from 'next/link'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import { CitationLinks } from './citation-links'

/** The saved topics. Titles and summaries are model output, so they render as plain text. */
export function KnowledgeMapView({
  repoId,
  owner,
  name,
  topics,
}: {
  repoId: string
  owner: string
  name: string
  topics: KnowledgeTopic[]
}) {
  return (
    <ol className="flex flex-col gap-4">
      {topics.map((topic, i) => (
        <li key={i} className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
          <div className="flex items-start justify-between gap-4">
            <h3 className="font-medium">{topic.title}</h3>
            <Link
              href={`/repos/${repoId}/learn/${i}`}
              className="shrink-0 rounded-md border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Learn
            </Link>
          </div>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{topic.summary}</p>
          <div className="mt-3">
            <CitationLinks owner={owner} name={name} citations={topic.citations} />
          </div>
        </li>
      ))}
    </ol>
  )
}
