import Link from 'next/link'
import type { RepoSummary } from '@/lib/db/repos'

/** The signed in user's imported repos, newest first. Each whole row opens the repo page. */
export function HomeRepos({ repos }: { repos: RepoSummary[] }) {
  if (repos.length === 0) {
    return <p className="text-zinc-600 dark:text-zinc-400">No repos yet.</p>
  }

  return (
    <section aria-labelledby="your-repos" className="flex w-full flex-col gap-3">
      <h2 id="your-repos" className="text-xl font-semibold">
        Your repos
      </h2>
      <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {repos.map((repo) => (
          <li key={repo.id}>
            <Link
              href={`/repos/${repo.id}`}
              className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              <span className="truncate font-mono">{`${repo.owner}/${repo.name}`}</span>
              <span className="shrink-0 text-sm text-zinc-600 dark:text-zinc-400">
                {repo.fileCount} {repo.fileCount === 1 ? 'file' : 'files'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
