'use client'

import { useActionState } from 'react'
import { joinPeerMockAction } from '@/app/peer-mocks/actions'
import { initialPeerActionState } from '@/app/peer-mocks/peer-state'

export function JoinForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    () => joinPeerMockAction(token),
    initialPeerActionState,
  )

  return (
    <form action={formAction} className="flex flex-col items-start gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
      >
        Join as interviewer
      </button>
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  )
}
