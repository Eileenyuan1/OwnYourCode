'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createKnowledgeMapStore } from '@/lib/db/knowledge-maps'
import { createLessonStore } from '@/lib/db/lessons'
import { createMasteryStore } from '@/lib/db/mastery'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { createRepoStore } from '@/lib/db/repos'
import { MAX_TOPICS } from '@/lib/rules/knowledge-map'
import { MAX_QUESTION_LENGTH } from '@/lib/rules/learn'
import { answerFollowUp, generateLesson } from '@/lib/services/generate-lesson'
import { askFollowUp, createLesson, submitQuiz, type LearnDeps } from '@/lib/services/learn'
import { withRateLimit } from '@/lib/services/rate-limit'
import type { FollowUpState, LessonState, QuizState } from './learn-state'

const SIGN_IN = { status: 'error', error: 'Please sign in first.' } as const
const NOT_FOUND = { status: 'error', error: 'Topic not found.' } as const
const FAILED = { status: 'error', error: 'Something went wrong. Please try again.' } as const

/** The arguments come from the client: accept only a plain id and a topic position (A01). */
function validTarget(repoId: unknown, position: unknown): boolean {
  return (
    typeof repoId === 'string' &&
    /^[a-z0-9]{1,64}$/.test(repoId) &&
    Number.isInteger(position) &&
    (position as number) >= 0 &&
    (position as number) < MAX_TOPICS
  )
}

async function signedInUser(action: string) {
  const user = await getCurrentUser()
  // A09: log the denial without user data or tokens.
  if (!user) console.warn(`access denied: ${action} without a session`)
  return user
}

function deps(): LearnDeps {
  const db = getDb()
  const maps = createKnowledgeMapStore(db)
  return {
    repos: createRepoStore(db),
    lessons: createLessonStore(db),
    getFileContents: (repoId) => maps.getFileContents(repoId),
    generateLesson,
    answerFollowUp,
    mastery: createMasteryStore(db),
  }
}

function logFailure(action: string, error: unknown) {
  // A05 and A09: log only the error type; messages can hold query details.
  console.error(`${action} failed (${error instanceof Error ? error.name : 'unknown'})`)
}

function logNotFound(action: string, result: { ok: boolean; notFound?: true }) {
  if (!result.ok && result.notFound) {
    console.warn(`access denied: ${action} for a topic the user does not own`)
  }
}

/** PRD F4: generates (once) and saves the lesson for one topic of the user's repo. */
export async function generateLessonAction(repoId: string, position: number): Promise<LessonState> {
  const user = await signedInUser('generateLessonAction')
  if (!user) return SIGN_IN
  if (!validTarget(repoId, position)) return NOT_FOUND

  try {
    // #26: one running AI request per user, and a per hour cap, before Claude.
    const limited = await withRateLimit(user.id, 'ai', createRateLimitStore(getDb), () =>
      // A01: the service loads the repo only under the signed in user's id.
      createLesson(user.id, repoId, position, deps()),
    )
    if (!limited.ok) return { status: 'error', error: limited.error }
    logNotFound('generateLessonAction', limited.value)
    if (!limited.value.ok) return { status: 'error', error: limited.value.error }
  } catch (error) {
    logFailure('generateLessonAction', error)
    return FAILED
  }

  // Re-render the page so it shows the saved lesson.
  refresh()
  return { status: 'idle' }
}

/** PRD F4: answers one follow-up question from the code, with citations. */
export async function askFollowUpAction(
  repoId: string,
  position: number,
  question: string,
): Promise<FollowUpState> {
  const user = await signedInUser('askFollowUpAction')
  if (!user) return SIGN_IN
  if (!validTarget(repoId, position)) return NOT_FOUND
  // Checked before the rate limit, so an empty or oversized question spends no AI quota.
  if (typeof question !== 'string' || !question.trim()) {
    return { status: 'error', error: 'Please type a question.' }
  }
  if (question.trim().length > MAX_QUESTION_LENGTH) {
    return {
      status: 'error',
      error: `Please keep questions under ${MAX_QUESTION_LENGTH} characters.`,
    }
  }

  try {
    const limited = await withRateLimit(user.id, 'ai', createRateLimitStore(getDb), () =>
      askFollowUp(user.id, repoId, position, question, deps()),
    )
    if (!limited.ok) return { status: 'error', error: limited.error }
    const result = limited.value
    logNotFound('askFollowUpAction', result)
    if (!result.ok) return { status: 'error', error: result.error }
    return { status: 'answered', question, answer: result.answer }
  } catch (error) {
    logFailure('askFollowUpAction', error)
    return FAILED
  }
}

/** PRD F4: grades the quiz. No Claude call, so it does not spend the AI limit. */
export async function submitQuizAction(
  repoId: string,
  position: number,
  answers: number[],
): Promise<QuizState> {
  const user = await signedInUser('submitQuizAction')
  if (!user) return SIGN_IN
  if (!validTarget(repoId, position)) return NOT_FOUND

  try {
    const result = await submitQuiz(user.id, repoId, position, answers, deps())
    logNotFound('submitQuizAction', result)
    if (!result.ok) return { status: 'error', error: result.error }
    return { status: 'graded', results: result.results, recorded: result.recorded }
  } catch (error) {
    logFailure('submitQuizAction', error)
    return FAILED
  }
}
