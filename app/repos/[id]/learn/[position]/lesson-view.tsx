import type { Citation } from '@/lib/rules/citations'
import { CitationLinks } from '@/app/citation-links'

/** The explanation is model output, so it renders as plain text paragraphs (A03). */
export function LessonView({
  owner,
  name,
  commitSha,
  explanation,
  citations,
}: {
  owner: string
  name: string
  commitSha: string
  explanation: string
  citations: Citation[]
}) {
  const paragraphs = explanation.split(/\n\s*\n/).filter((p) => p.trim())
  return (
    <div className="flex flex-col gap-4">
      {paragraphs.map((paragraph, i) => (
        <p key={i} className="leading-7 whitespace-pre-line">
          {paragraph.trim()}
        </p>
      ))}
      <CitationLinks owner={owner} name={name} commitSha={commitSha} citations={citations} />
    </div>
  )
}
