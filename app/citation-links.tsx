import { formatCitation, type Citation } from '@/lib/rules/citations'

/**
 * The commit the repo was imported at, so a link keeps pointing at the code the agent read
 * after the repo moves on. A repo saved before #27 has no pinned commit and links to HEAD.
 */
function revision(commitSha: string): string {
  return /^[0-9a-f]{40}$/.test(commitSha) ? commitSha : 'HEAD'
}

function githubUrl(owner: string, name: string, commitSha: string, citation: Citation): string {
  const path = citation.path.split('/').map(encodeURIComponent).join('/')
  const lines =
    citation.startLine === undefined
      ? ''
      : citation.startLine === citation.endLine
        ? `#L${citation.startLine}`
        : `#L${citation.startLine}-L${citation.endLine}`
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/blob/${revision(commitSha)}/${path}${lines}`
}

/** Citations as links to the cited lines on GitHub. */
export function CitationLinks({
  owner,
  name,
  commitSha,
  citations,
  className = '',
}: {
  owner: string
  name: string
  /** The repo's pinned commit; '' (not pinned) links to HEAD. */
  commitSha: string
  citations: Citation[]
  className?: string
}) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {citations.map((citation) => (
        <li key={formatCitation(citation)}>
          <a
            href={githubUrl(owner, name, commitSha, citation)}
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
