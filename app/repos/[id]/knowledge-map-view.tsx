import { formatCitation, type Citation } from '@/lib/rules/citations'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'

function githubUrl(owner: string, name: string, citation: Citation): string {
  const path = citation.path.split('/').map(encodeURIComponent).join('/')
  const lines =
    citation.startLine === undefined
      ? ''
      : citation.startLine === citation.endLine
        ? `#L${citation.startLine}`
        : `#L${citation.startLine}-L${citation.endLine}`
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/blob/HEAD/${path}${lines}`
}

/** The saved topics. Titles and summaries are model output, so they render as plain text. */
export function KnowledgeMapView({
  owner,
  name,
  topics,
}: {
  owner: string
  name: string
  topics: KnowledgeTopic[]
}) {
  return (
    <ol className="flex flex-col gap-4">
      {topics.map((topic, i) => (
        <li key={i} className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
          <h3 className="font-medium">{topic.title}</h3>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{topic.summary}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {topic.citations.map((citation) => (
              <li key={formatCitation(citation)}>
                <a
                  href={githubUrl(owner, name, citation)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-zinc-300 px-2 py-0.5 font-mono text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
                >
                  {formatCitation(citation)}
                </a>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
