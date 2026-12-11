'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { createPeerMockAction } from './actions'
import { InviteLink } from './invite-link'
import { initialInviteState } from './peer-state'

export function CreatePeerMockForm({ repoId }: { repoId: string }) {
  const [state, formAction, pending] = useActionState(
    () => createPeerMockAction(repoId),
    initialInviteState,
  )

  return (
    <form action={formAction} className="flex flex-col items-start gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
      >
        {pending ? 'Preparing questions…' : 'Create peer mock'}
      </button>
      {pending && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Claude is writing 5 questions with reference answers. This can take a minute.
        </p>
      )}
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
      {state.status === 'created' && (
        <>
          <InviteLink invitePath={state.invitePath} />
          <Link href={`/peer-mocks/${state.sessionId}`} className="underline">
            Open the session
          </Link>
        </>
      )}
    </form>
  )
}
