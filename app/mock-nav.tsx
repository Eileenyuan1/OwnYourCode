import Link from 'next/link'

const linkStyle = 'text-sm text-zinc-600 hover:underline dark:text-zinc-400'

/**
 * The way back from an AI Mock or Peer Mock page. `repo` is null for a Peer Mock interviewer,
 * who may not open the candidate's repo page (§5.4), so they only get the home link.
 */
export function MockNav({ repo }: { repo: { id: string; owner: string; name: string } | null }) {
  return (
    <nav aria-label="Back" className="flex flex-wrap gap-x-6 gap-y-1">
      <Link href="/" className={linkStyle}>
        Back to home
      </Link>
      {repo && (
        <Link href={`/repos/${repo.id}`} className={linkStyle}>
          ← {`${repo.owner}/${repo.name}`}
        </Link>
      )}
    </nav>
  )
}
