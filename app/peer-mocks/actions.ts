'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createPeerMockStore } from '@/lib/db/peer-mocks'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { createRepoStore } from '@/lib/db/repos'
import type { PeerRating } from '@/lib/rules/peer-mock'
import { generatePeerQuestions } from '@/lib/services/generate-peer-questions'
import {
  completePeerMock,
  createPeerInvite,
  createPeerMock,
  joinPeerMock,
  ratePeerAnswer,
  revokePeerInterviewer,
  type PeerMockFailure,
} from '@/lib/services/peer-mock'
import { withRateLimit } from '@/lib/services/rate-limit'
import type { InviteState, PeerActionState } from './peer-state'

const FAILED = 'Something went wrong. Please try again.'
const SESSION_NOT_FOUND: PeerActionState = { status: 'error', error: 'Peer mock not found.' }

// Arguments come from the client: accept only plain id strings (A01 hardening).
const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9]{1,64}$/.test(value)
// Question ids are UUIDs.
const isQuestionId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value)
const isToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)

type Signed<T> = { userId: string } | { state: T }

async function signedIn<T extends PeerActionState | InviteState>(
  action: string,
): Promise<Signed<T>> {
  const user = await getCurrentUser()
  if (user) return { userId: user.id }
  // A09: log the denial without user data or tokens.
  console.warn(`access denied: ${action} without a session`)
  return { state: { status: 'error', error: 'Please sign in first.' } as T }
}

function failed(action: string, result: PeerMockFailure): PeerActionState {
  if (result.notFound)
    console.warn(`access denied: ${action} for a peer mock the user cannot access`)
  return { status: 'error', error: result.error }
}

/** Runs the service call; anything thrown becomes a generic error (A05). */
async function guarded<T>(action: string, run: () => Promise<T>): Promise<T | PeerActionState> {
  try {
    return await run()
  } catch (error) {
    // A05 and A09: log only the error type; messages can hold query details.
    console.error(`${action} failed (${error instanceof Error ? error.name : 'unknown'})`)
    return { status: 'error', error: FAILED }
  }
}

function storeDeps() {
  return { store: createPeerMockStore(getDb()) }
}

/** PRD F7: the repo owner creates a Peer Mock session and gets its invite link once. */
export async function createPeerMockAction(repoId: string): Promise<InviteState> {
  const action = 'createPeerMockAction'
  const auth = await signedIn<InviteState>(action)
  if ('state' in auth) return auth.state
  const { userId } = auth
  if (!isId(repoId)) return { status: 'error', error: 'Repo not found.' }

  return guarded<InviteState>(action, async () => {
    const db = getDb()
    const result = await createPeerMock(userId, repoId, {
      repos: createRepoStore(db),
      store: createPeerMockStore(db),
      generate: generatePeerQuestions,
      // #26: the question generation counts against the user's AI limit.
      limit: (run) => withRateLimit(userId, 'ai', createRateLimitStore(getDb), run),
    })
    if (!result.ok) return failed(action, result)
    refresh()
    return { status: 'created', sessionId: result.sessionId, invitePath: result.invitePath }
  })
}

/** Replaces the invite link of the candidate's session, for example after a revoke. */
export async function createInviteAction(sessionId: string): Promise<InviteState> {
  const action = 'createInviteAction'
  const auth = await signedIn<InviteState>(action)
  if ('state' in auth) return auth.state
  if (!isId(sessionId)) return SESSION_NOT_FOUND

  return guarded<InviteState>(action, async () => {
    const result = await createPeerInvite(auth.userId, sessionId, storeDeps())
    if (!result.ok) return failed(action, result)
    refresh()
    return { status: 'created', sessionId, invitePath: result.invitePath }
  })
}

export async function revokeInterviewerAction(sessionId: string): Promise<PeerActionState> {
  const action = 'revokeInterviewerAction'
  const auth = await signedIn<PeerActionState>(action)
  if ('state' in auth) return auth.state
  if (!isId(sessionId)) return SESSION_NOT_FOUND

  return guarded(action, async () => {
    const result = await revokePeerInterviewer(auth.userId, sessionId, storeDeps())
    if (!result.ok) return failed(action, result)
    refresh()
    return { status: 'idle' as const }
  })
}

/** Joins as the interviewer and opens the session. */
export async function joinPeerMockAction(token: string): Promise<PeerActionState> {
  const action = 'joinPeerMockAction'
  const auth = await signedIn<PeerActionState>(action)
  if ('state' in auth) return auth.state
  if (!isToken(token)) return SESSION_NOT_FOUND

  const result = await guarded(action, () => joinPeerMock(auth.userId, token, storeDeps()))
  if ('status' in result) return result
  if (!result.ok) return failed(action, result)
  // Outside the try: redirect works by throwing.
  redirect(`/peer-mocks/${result.sessionId}`)
}

export async function rateAnswerAction(
  sessionId: string,
  questionId: string,
  _state: PeerActionState,
  formData: FormData,
): Promise<PeerActionState> {
  const action = 'rateAnswerAction'
  const auth = await signedIn<PeerActionState>(action)
  if ('state' in auth) return auth.state
  if (!isId(sessionId) || !isQuestionId(questionId)) return SESSION_NOT_FOUND

  const rating = formData.get('rating')
  const note = formData.get('note')
  return guarded(action, async () => {
    // The rules reject any rating outside correct, partial, and incorrect.
    const result = await ratePeerAnswer(
      auth.userId,
      sessionId,
      questionId,
      (typeof rating === 'string' ? rating : '') as PeerRating,
      typeof note === 'string' ? note : undefined,
      storeDeps(),
    )
    if (!result.ok) return failed(action, result)
    refresh()
    return { status: 'idle' as const }
  })
}

export async function completePeerMockAction(sessionId: string): Promise<PeerActionState> {
  const action = 'completePeerMockAction'
  const auth = await signedIn<PeerActionState>(action)
  if ('state' in auth) return auth.state
  if (!isId(sessionId)) return SESSION_NOT_FOUND

  return guarded(action, async () => {
    const result = await completePeerMock(auth.userId, sessionId, storeDeps())
    if (!result.ok) return failed(action, result)
    refresh()
    return { status: 'idle' as const }
  })
}
