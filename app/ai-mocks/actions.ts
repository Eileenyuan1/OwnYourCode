'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { runRepoAgent } from '@/lib/ai/claude'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createAiMockStore } from '@/lib/db/ai-mocks'
import { getDb } from '@/lib/db/client'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { createRepoStore } from '@/lib/db/repos'
import {
  createAiMock,
  submitAiMockAnswer,
  type AiMockDeps,
  type AiMockFailure,
} from '@/lib/services/ai-mock'
import { withRateLimit } from '@/lib/services/rate-limit'
import type { AiMockActionState } from './ai-mock-state'

const FAILED = 'Something went wrong. Please try again.'
const SESSION_NOT_FOUND: AiMockActionState = { status: 'error', error: 'AI mock not found.' }

// Arguments come from the client: accept only plain id strings (A01 hardening).
const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9]{1,64}$/.test(value)
// Question ids are UUIDs.
const isQuestionId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value)

async function signedIn(action: string): Promise<{ userId: string } | AiMockActionState> {
  const user = await getCurrentUser()
  if (user) return { userId: user.id }
  // A09: log the denial without user data.
  console.warn(`access denied: ${action} without a session`)
  return { status: 'error', error: 'Please sign in first.' }
}

function failed(action: string, result: AiMockFailure): AiMockActionState {
  if (result.notFound)
    console.warn(`access denied: ${action} for an AI mock the user cannot access`)
  return { status: 'error', error: result.error }
}

/** Runs the service call; anything thrown becomes a generic error (A05). */
async function guarded<T>(action: string, run: () => Promise<T>): Promise<T | AiMockActionState> {
  try {
    return await run()
  } catch (error) {
    // A05 and A09: log only the error type; messages can hold query details.
    console.error(`${action} failed (${error instanceof Error ? error.name : 'unknown'})`)
    return { status: 'error', error: FAILED }
  }
}

function deps(userId: string): AiMockDeps {
  const db = getDb()
  return {
    repos: createRepoStore(db),
    store: createAiMockStore(db),
    runRepoAgent,
    // #26: every agent request counts against the user's AI limit.
    limit: (run) => withRateLimit(userId, 'ai', createRateLimitStore(getDb), run),
  }
}

/** PRD F5: the repo owner starts an AI mock interview and lands on its page. */
export async function createAiMockAction(repoId: string): Promise<AiMockActionState> {
  const action = 'createAiMockAction'
  const auth = await signedIn(action)
  if ('status' in auth) return auth
  if (!isId(repoId)) return { status: 'error', error: 'Repo not found.' }

  const result = await guarded(action, () => createAiMock(auth.userId, repoId, deps(auth.userId)))
  if ('status' in result) return result
  if (!result.ok) return failed(action, result)
  // Outside the try: redirect works by throwing.
  redirect(`/ai-mocks/${result.sessionId}`)
}

/** The candidate answers the current question or follow-up; one AI request per turn. */
export async function submitAnswerAction(
  sessionId: string,
  questionId: string,
  _state: AiMockActionState,
  formData: FormData,
): Promise<AiMockActionState> {
  const action = 'submitAnswerAction'
  const auth = await signedIn(action)
  if ('status' in auth) return auth
  if (!isId(sessionId) || !isQuestionId(questionId)) return SESSION_NOT_FOUND

  const answer = formData.get('answer')
  return guarded(action, async () => {
    const result = await submitAiMockAnswer(
      auth.userId,
      sessionId,
      questionId,
      typeof answer === 'string' ? answer : '',
      deps(auth.userId),
    )
    if (!result.ok) return failed(action, result)
    refresh()
    return { status: 'idle' as const }
  })
}
