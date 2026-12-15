'use client'

import { useActionState } from 'react'
import type { Turn } from '@/lib/rules/ai-mock'
import { MAX_ANSWER_LENGTH } from '@/lib/rules/ai-mock-content'
import { submitAnswerAction } from './actions'
import { initialAiMockState } from './ai-mock-state'

/** The candidate's written answer to the current question or follow-up. */
export function AnswerForm({ sessionId, turn }: { sessionId: string; turn: Turn }) {
  const [state, formAction, pending] = useActionState(
    submitAnswerAction.bind(null, sessionId, turn.questionId),
    initialAiMockState,
  )

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <textarea
        name="answer"
        aria-label="Your answer"
        required
        maxLength={MAX_ANSWER_LENGTH}
        rows={5}
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700"
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
        >
          {pending ? 'Checking against your code…' : 'Submit answer'}
        </button>
        {state.status === 'error' && (
          <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>
        )}
      </div>
    </form>
  )
}
