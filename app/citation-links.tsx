import { formatCitation, type Citation } from '@/lib/rules/citations'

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

/** Citations as links to the cited lines on GitHub. */
export function CitationLinks({
  owner,
  name,
  citations,
  className = '',
}: {
  owner: string
  name: string
  citations: Citation[]
  className?: string
}) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {citations.map((citation) => (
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
  )
}
