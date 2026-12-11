import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createKnowledgeMapStore } from '@/lib/db/knowledge-maps'
import { createMasteryStore } from '@/lib/db/mastery'
import { createRepoStore } from '@/lib/db/repos'
import { getKnowledgeMap } from '@/lib/services/knowledge-map'
import { GenerateMapForm } from './generate-map-form'
import { KnowledgeMapView } from './knowledge-map-view'
import { ReviewFirst } from './review-first'

// The map action can run two agent turns; stays below IN_FLIGHT_STALE_MS (lib/rules/rate-limit.ts).
export const maxDuration = 300

export const metadata: Metadata = {
  title: 'Knowledge map · OwnYourCode',
}

async function RepoView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(`/repos/${id}`)}`)

  const db = getDb()
  // A01: another user's repo looks missing.
  const view = await getKnowledgeMap(user.id, id, {
    repos: createRepoStore(db),
    maps: createKnowledgeMapStore(db),
  })
  if (!view.ok) {
    // A09: log the denial without user data.
    console.warn('access denied: repo page for a repo the user does not own')
    notFound()
  }

  const { repo, topics } = view
  // PRD F6: the repo is the user's (checked above), and scores are read for this user only.
  const weak = await createMasteryStore(db).weakTopics(user.id, repo.id)
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-mono text-2xl font-semibold">{`${repo.owner}/${repo.name}`}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {repo.files.length} {repo.files.length === 1 ? 'file' : 'files'} imported
        </p>
      </div>
      <ReviewFirst repoId={repo.id} topics={weak} />
      <section aria-labelledby="map" className="flex flex-col gap-4">
        <h2 id="map" className="text-xl font-semibold">
          Knowledge map
        </h2>
        {topics ? (
          <KnowledgeMapView repoId={repo.id} owner={repo.owner} name={repo.name} topics={topics} />
        ) : (
          <>
            <p className="text-zinc-600 dark:text-zinc-400">
              Claude reads your code and picks the 4 to 8 topics an interviewer would ask about,
              each linked to the files that show it.
            </p>
            <GenerateMapForm repoId={repo.id} />
          </>
        )}
      </section>
    </>
  )
}

// Next.js requires a default export for pages; the only exception to the named exports rule.
export default function RepoPage({ params }: PageProps<'/repos/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-zinc-600">Loading…</p>}>
        <RepoView params={params} />
      </Suspense>
    </main>
  )
}
