import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createAiMockStore } from '@/lib/db/ai-mocks'
import { getDb } from '@/lib/db/client'
import { getAiMockReport, getAiMockView } from '@/lib/services/ai-mock'
import { AiMockReportView, AiMockSessionView } from '../ai-mock-view'

// The answer action runs one agent turn, cut off at TURN_TIMEOUT_MS (240 s) so it ends before
// this limit; stays below IN_FLIGHT_STALE_MS (lib/rules/rate-limit.ts).
export const maxDuration = 300

export const metadata: Metadata = {
  title: 'AI mock interview · OwnYourCode',
}

async function SessionView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user) redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(`/ai-mocks/${id}`)}`)

  // A01: only the candidate sees the session; anyone else gets not found.
  const deps = { store: createAiMockStore(getDb()) }
  const result = await getAiMockView(user.id, id, deps)
  if (!result.ok) {
    // A09: log the denial without user data.
    console.warn('access denied: AI mock page for a session the user cannot access')
    notFound()
  }
  if (result.view.status !== 'completed') return <AiMockSessionView view={result.view} />

  const report = await getAiMockReport(user.id, id, deps)
  if (!report.ok) notFound()
  return <AiMockReportView report={report.report} />
}

// Next.js requires a default export for pages; the only exception to the named exports rule.
export default function AiMockPage({ params }: PageProps<'/ai-mocks/[id]'>) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <Suspense fallback={<p className="text-zinc-600">Loading…</p>}>
        <SessionView params={params} />
      </Suspense>
    </main>
  )
}
