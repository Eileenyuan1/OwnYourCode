'use client'

import { useActionState } from 'react'
import { generateKnowledgeMapAction } from './actions'
import { initialMapState } from './map-state'

export function GenerateMapForm({ repoId }: { repoId: string }) {
  const [state, formAction, pending] = useActionState(
    () => generateKnowledgeMapAction(repoId),
    initialMapState,
  )

  return (
    <form action={formAction} className="flex flex-col items-start gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
      >
        {pending ? 'Reading your code…' : 'Build knowledge map'}
      </button>
      {pending && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Claude is exploring the repo. This can take a minute.
        </p>
      )}
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  )
}
