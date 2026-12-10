'use client'

import { useActionState, useState } from 'react'
import type { PublicQuizQuestion } from '@/lib/services/learn'
import { submitQuizAction } from './actions'
import type { QuizState } from './learn-state'

const initialState: QuizState = { status: 'idle' }

/** PRD F4: the 2 to 3 question quiz. Answers are graded on the server, never sent to the page. */
export function QuizForm({
  repoId,
  position,
  quiz,
}: {
  repoId: string
  position: number
  quiz: PublicQuizQuestion[]
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => quiz.map(() => null))
  const [state, formAction, pending] = useActionState(
    () => submitQuizAction(repoId, position, answers as number[]),
    initialState,
  )
  const graded = state.status === 'graded' ? state.results : null
  const complete = answers.every((answer) => answer !== null)

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {quiz.map((question, i) => {
        const result = graded?.[i]
        return (
          <fieldset key={i} className="flex flex-col gap-2">
            <p className="font-medium">
              <span aria-hidden="true">{i + 1}. </span>
              <span id={`q${i}`}>{question.question}</span>
            </p>
            <div role="radiogroup" aria-labelledby={`q${i}`} className="flex flex-col gap-1">
              {question.options.map((option, j) => (
                <label key={j} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`q${i}`}
                    checked={answers[i] === j}
                    disabled={!!graded}
                    onChange={() => setAnswers((prev) => prev.map((a, k) => (k === i ? j : a)))}
                  />
                  {option}
                </label>
              ))}
            </div>
            {result && (
              <p
                className={
                  result.correct
                    ? 'text-sm text-green-700 dark:text-green-400'
                    : 'text-sm text-red-600 dark:text-red-400'
                }
              >
                {result.correct
                  ? 'Correct.'
                  : `Not quite. Correct answer: ${question.options[result.answerIndex]}`}
              </p>
            )}
          </fieldset>
        )
      })}
      {graded ? (
        <div className="flex flex-col gap-1">
          <p className="font-medium">
            {graded.filter((r) => r.correct).length} of {graded.length} correct
          </p>
          {state.status === 'graded' && !state.recorded && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Only your first attempt counts toward your mastery score.
            </p>
          )}
        </div>
      ) : (
        <button
          type="submit"
          disabled={!complete || pending}
          className="self-start rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-50"
        >
          {pending ? 'Checking…' : 'Submit answers'}
        </button>
      )}
      {state.status === 'error' && <p className="text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  )
}
