'use client'

import { useActionState } from 'react'
import { generateLessonAction } from './actions'
import type { LessonState } from './learn-state'

const initialState: LessonState = { status: 'idle' }

export function GenerateLessonForm({ repoId, position }: { repoId: string; position: number }) {
  const [state, formAction, pending] = useActionState(
    () => generateLessonAction(repoId, position),
    initialState,
  )

  return (
    <form action={formAction} className="flex flex-col items-start gap-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
      >
        {pending ? 'Reading your code…' : 'Start lesson'}
      </button>
      {pending && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Claude is reading the code behind this topic. This can take a minute.
        </p>
      )}
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  )
}
