import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createPeerMockStore } from '@/lib/db/peer-mocks'
import { getInviteView } from '@/lib/services/peer-mock'
import { JoinForm } from './join-form'

export const metadata: Metadata = {
  title: 'Join a peer mock · OwnYourCode',
  // The URL holds the invite token: keep it out of Referer headers and search indexes.
  referrer: 'no-referrer',
  robots: { index: false },
}

async function InviteView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(`/peer/${token}`)}`)

  // joinSession decides here; joining itself waits for the button, so a GET never writes.
  const view = /^[0-9a-f]{64}$/.test(token)
    ? await getInviteView(user.id, token, { store: createPeerMockStore(getDb()) })
    : null
  if (!view || (!view.ok && view.notFound)) {
    // A09: log the denial without the token.
    console.warn('access denied: peer mock invite with an unknown or revoked token')
    notFound()
  }
  if (!view.ok) return <p className="text-red-600 dark:text-red-400">{view.error}</p>
  if (view.joined) redirect(`/peer-mocks/${view.sessionId}`)

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Interview a classmate</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          You will see 5 questions about their code, each with a reference answer. Ask them over
          your own call, rate each answer correct, partial, or incorrect, and complete the session.
        </p>
      </div>
      <JoinForm token={token} />
    </>
  )
}

// Next.js requires a default export for pages; the only exception to the named exports rule.
export default function JoinPeerMockPage({ params }: PageProps<'/peer/[token]'>) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-zinc-600">Loading…</p>}>
        <InviteView params={params} />
      </Suspense>
    </main>
  )
}
