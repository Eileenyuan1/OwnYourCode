'use client'

import { useActionState } from 'react'
import { MAX_QUESTION_LENGTH } from '@/lib/rules/learn'
import { CitationLinks } from '@/app/citation-links'
import { askFollowUpAction } from './actions'
import type { FollowUpState } from './learn-state'

const initialState: FollowUpState = { status: 'idle' }

export function FollowUpForm({
  repoId,
  position,
  owner,
  name,
  commitSha,
}: {
  repoId: string
  position: number
  owner: string
  name: string
  commitSha: string
}) {
  const [state, formAction, pending] = useActionState(
    (_prev: FollowUpState, formData: FormData) =>
      askFollowUpAction(repoId, position, String(formData.get('question') ?? '')),
    initialState,
  )

  return (
    <div className="flex flex-col gap-4">
      <form action={formAction} className="flex flex-col gap-3">
        <label htmlFor="question" className="text-sm font-medium">
          Your question
        </label>
        <textarea
          id="question"
          name="question"
          required
          maxLength={MAX_QUESTION_LENGTH}
          rows={2}
          placeholder="Why does it work this way?"
          className="rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-md border border-zinc-300 px-4 py-2 font-medium disabled:opacity-50 dark:border-zinc-700"
        >
          {pending ? 'Checking the code…' : 'Ask'}
        </button>
      </form>
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
      {state.status === 'answered' && (
        <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{state.question}</p>
          <p className="leading-7 whitespace-pre-line">{state.answer.answer}</p>
          <CitationLinks
            owner={owner}
            name={name}
            commitSha={commitSha}
            citations={state.answer.citations}
          />
        </div>
      )}
    </div>
  )
}
