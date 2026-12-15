'use client'

import { useActionState } from 'react'
import { completePeerMockAction } from './actions'
import { initialPeerActionState } from './peer-state'

export function CompleteForm({ sessionId }: { sessionId: string }) {
  const [state, formAction, pending] = useActionState(
    () => completePeerMockAction(sessionId),
    initialPeerActionState,
  )

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
      >
        Complete peer mock
      </button>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Ratings are final after this, and the candidate sees them with the reference answers.
      </p>
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  )
}
