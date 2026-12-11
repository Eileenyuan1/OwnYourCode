'use client'

import { useActionState } from 'react'
import type { PeerMockAnswerRating } from '@/lib/rules/peer-mock'
import { PEER_RATINGS } from '@/lib/rules/peer-mock'
import { MAX_NOTE_LENGTH } from '@/lib/rules/peer-mock-content'
import { rateAnswerAction } from './actions'
import { initialPeerActionState } from './peer-state'

/** The interviewer's rating of one answer. Saving again replaces it. */
export function RateAnswerForm({
  sessionId,
  questionId,
  current,
}: {
  sessionId: string
  questionId: string
  current?: PeerMockAnswerRating
}) {
  const [state, formAction, pending] = useActionState(
    rateAnswerAction.bind(null, sessionId, questionId),
    initialPeerActionState,
  )

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-2">
      <fieldset className="flex gap-4">
        <legend className="sr-only">Rating</legend>
        {PEER_RATINGS.map((rating) => (
          <label key={rating} className="flex items-center gap-1 text-sm capitalize">
            <input
              type="radio"
              name="rating"
              value={rating}
              required
              defaultChecked={current?.rating === rating}
            />
            {rating}
          </label>
        ))}
      </fieldset>
      <textarea
        name="note"
        aria-label="Note"
        placeholder="Optional note for the candidate"
        maxLength={MAX_NOTE_LENGTH}
        defaultValue={current?.note ?? ''}
        rows={2}
        className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700"
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700"
        >
          {current ? 'Update rating' : 'Save rating'}
        </button>
        {state.status === 'error' && (
          <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>
        )}
      </div>
    </form>
  )
}
