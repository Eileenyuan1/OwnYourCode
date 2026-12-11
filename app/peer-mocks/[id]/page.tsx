import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createPeerMockStore } from '@/lib/db/peer-mocks'
import { getPeerMockView } from '@/lib/services/peer-mock'
import { PeerMockSessionView } from '../peer-mock-view'

export const metadata: Metadata = {
  title: 'Peer mock · OwnYourCode',
}

async function SessionView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(`/peer-mocks/${id}`)}`)

  // A01: only the candidate and the current interviewer see the session; a revoked
  // interviewer gets the same not found page as a stranger.
  const result = await getPeerMockView(user.id, id, { store: createPeerMockStore(getDb()) })
  if (!result.ok) {
    // A09: log the denial without user data.
    console.warn('access denied: peer mock page for a session the user cannot access')
    notFound()
  }
  return <PeerMockSessionView view={result.view} />
}

// Next.js requires a default export for pages; the only exception to the named exports rule.
export default function PeerMockPage({ params }: PageProps<'/peer-mocks/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-zinc-600">Loading…</p>}>
        <SessionView params={params} />
      </Suspense>
    </main>
  )
}
