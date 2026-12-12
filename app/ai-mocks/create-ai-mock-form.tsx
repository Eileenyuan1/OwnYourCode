'use client'

import { useActionState } from 'react'
import { createAiMockAction } from './actions'
import { initialAiMockState } from './ai-mock-state'

export function CreateAiMockForm({ repoId }: { repoId: string }) {
  const [state, formAction, pending] = useActionState(
    () => createAiMockAction(repoId),
    initialAiMockState,
  )

  return (
    <form action={formAction} className="flex flex-col items-start gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
      >
        {pending ? 'Preparing questions…' : 'Start AI mock interview'}
      </button>
      {pending && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Claude is reading your code and writing 5 questions. This can take a minute.
        </p>
      )}
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  )
}
