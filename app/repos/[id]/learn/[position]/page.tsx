import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createLessonStore } from '@/lib/db/lessons'
import { createRepoStore } from '@/lib/db/repos'
import { getLesson } from '@/lib/services/learn'
import { CitationLinks } from '@/app/citation-links'
import { FollowUpForm } from './follow-up-form'
import { GenerateLessonForm } from './generate-lesson-form'
import { LessonView } from './lesson-view'
import { QuizForm } from './quiz-form'

// A lesson can run two agent turns; stays below IN_FLIGHT_STALE_MS (lib/rules/rate-limit.ts).
export const maxDuration = 300

export const metadata: Metadata = {
  title: 'Learn · OwnYourCode',
}

async function LearnView({ params }: { params: Promise<{ id: string; position: string }> }) {
  const { id, position: positionParam } = await params
  const user = await getCurrentUser()
  if (!user) {
    const back = `/repos/${id}/learn/${positionParam}`
    redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(back)}`)
  }

  const position = /^\d{1,2}$/.test(positionParam) ? Number(positionParam) : -1
  const db = getDb()
  // A01: another user's repo looks missing.
  const view =
    position >= 0
      ? await getLesson(user.id, id, position, {
          repos: createRepoStore(db),
          lessons: createLessonStore(db),
        })
      : null
  if (!view?.ok) {
    // A09: log the denial without user data.
    console.warn('access denied: learn page for a topic the user does not own')
    notFound()
  }

  const { repo, topic, lesson } = view
  return (
    <>
      <div className="flex flex-col gap-2">
        <Link href={`/repos/${repo.id}`} className="text-sm text-zinc-600 hover:underline">
          ← {`${repo.owner}/${repo.name}`}
        </Link>
        <h1 className="text-2xl font-semibold">{topic.title}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">{topic.summary}</p>
        <CitationLinks
          owner={repo.owner}
          name={repo.name}
          commitSha={repo.commitSha}
          citations={topic.citations}
        />
      </div>

      {lesson ? (
        <>
          <section aria-labelledby="lesson" className="flex flex-col gap-4">
            <h2 id="lesson" className="text-xl font-semibold">
              How your code does it
            </h2>
            <LessonView
              owner={repo.owner}
              name={repo.name}
              commitSha={repo.commitSha}
              explanation={lesson.explanation}
              citations={lesson.citations}
            />
          </section>
          <section aria-labelledby="follow-up" className="flex flex-col gap-4">
            <h2 id="follow-up" className="text-xl font-semibold">
              Ask a follow-up
            </h2>
            <FollowUpForm
              repoId={repo.id}
              position={position}
              owner={repo.owner}
              name={repo.name}
              commitSha={repo.commitSha}
            />
          </section>
          <section aria-labelledby="quiz" className="flex flex-col gap-4">
            <h2 id="quiz" className="text-xl font-semibold">
              Quiz
            </h2>
            <QuizForm repoId={repo.id} position={position} quiz={lesson.quiz} />
          </section>
        </>
      ) : (
        <section className="flex flex-col gap-4">
          <p className="text-zinc-600 dark:text-zinc-400">
            Claude explains how your project handles this topic, citing your files, then asks 2 to 3
            quiz questions.
          </p>
          <GenerateLessonForm repoId={repo.id} position={position} />
        </section>
      )}
    </>
  )
}

// Next.js requires a default export for pages; the only exception to the named exports rule.
export default function LearnPage({ params }: PageProps<'/repos/[id]/learn/[position]'>) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-zinc-600">Loading…</p>}>
        <LearnView params={params} />
      </Suspense>
    </main>
  )
}
