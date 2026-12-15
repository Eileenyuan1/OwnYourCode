import { randomBytes as nodeRandomBytes, timingSafeEqual } from 'node:crypto'
import type { MasteryOutcome } from './mastery'

export type PeerMockStatus = 'not_started' | 'in_progress' | 'completed'

export type PeerRating = 'correct' | 'partial' | 'incorrect'

export const PEER_RATINGS: readonly PeerRating[] = ['correct', 'partial', 'incorrect']

export type Invite = { token: string; expiresAt: Date }

export type PeerMockQuestion = { id: string; topicId: string }

export type PeerMockAnswerRating = { rating: PeerRating; note?: string }

export type PeerMockSession = {
  candidateId: string
  interviewerId: string | null
  status: PeerMockStatus
  invite: Invite | null
  questions: PeerMockQuestion[]
  ratings: Record<string, PeerMockAnswerRating>
}

export type PeerMockError =
  | 'not_candidate'
  | 'not_interviewer'
  | 'no_invite'
  | 'invalid_token'
  | 'invite_expired'
  | 'candidate_cannot_interview'
  | 'interviewer_already_joined'
  | 'session_completed'
  | 'unknown_question'
  | 'invalid_rating'
  | 'unrated_questions'
  | 'no_questions'

export type PeerMockResult<T> = ({ ok: true } & T) | { ok: false; error: PeerMockError }

// Peer ratings map 1:1 onto PRD §5.2 outcomes.
export type MasteryUpdate = { topicId: string; outcome: MasteryOutcome }

export type RandomBytes = (size: number) => Uint8Array

export const INVITE_TOKEN_BYTES = 32

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

function fail(error: PeerMockError): { ok: false; error: PeerMockError } {
  return { ok: false, error }
}

function tokensMatch(expected: string, actual: string): boolean {
  const a = Buffer.from(expected)
  const b = Buffer.from(actual)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function createPeerMockSession(
  userId: string,
  repoOwnerId: string,
  questions: PeerMockQuestion[],
): PeerMockResult<{ session: PeerMockSession }> {
  if (userId !== repoOwnerId) return fail('not_candidate')
  return {
    ok: true,
    session: {
      candidateId: userId,
      interviewerId: null,
      status: 'not_started',
      invite: null,
      questions,
      ratings: {},
    },
  }
}

export function createInvite(
  session: PeerMockSession,
  userId: string,
  now: Date,
  randomBytes: RandomBytes = nodeRandomBytes,
): PeerMockResult<{ session: PeerMockSession; invite: Invite }> {
  if (userId !== session.candidateId) return fail('not_candidate')
  if (session.status === 'completed') return fail('session_completed')
  const invite: Invite = {
    token: Buffer.from(randomBytes(INVITE_TOKEN_BYTES)).toString('hex'),
    expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
  }
  return { ok: true, session: { ...session, invite }, invite }
}

export function isInviteExpired(invite: Invite, now: Date): boolean {
  return now.getTime() >= invite.expiresAt.getTime()
}

export function joinSession(
  session: PeerMockSession,
  userId: string,
  token: string,
  now: Date,
): PeerMockResult<{ session: PeerMockSession }> {
  // Check the token before any session state, so a caller without a valid
  // link learns nothing about who joined or whether the session finished.
  if (!session.invite) return fail('no_invite')
  if (!tokensMatch(session.invite.token, token)) return fail('invalid_token')
  if (isInviteExpired(session.invite, now)) return fail('invite_expired')
  if (session.status === 'completed') return fail('session_completed')
  if (userId === session.candidateId) return fail('candidate_cannot_interview')
  if (session.interviewerId !== null) return fail('interviewer_already_joined')
  return { ok: true, session: { ...session, interviewerId: userId, status: 'in_progress' } }
}

function isInterviewer(session: PeerMockSession, userId: string): boolean {
  return session.interviewerId === userId
}

export function canViewSession(session: PeerMockSession, userId: string): boolean {
  return userId === session.candidateId || isInterviewer(session, userId)
}

export function canSeeReferenceAnswers(session: PeerMockSession, userId: string): boolean {
  if (isInterviewer(session, userId)) return true
  return userId === session.candidateId && session.status === 'completed'
}

export function canViewMastery(userId: string, ownerId: string): boolean {
  return userId === ownerId
}

export function rateAnswer(
  session: PeerMockSession,
  userId: string,
  questionId: string,
  rating: PeerRating,
  note?: string,
): PeerMockResult<{ session: PeerMockSession }> {
  if (!isInterviewer(session, userId)) return fail('not_interviewer')
  if (session.status === 'completed') return fail('session_completed')
  if (!session.questions.some((question) => question.id === questionId)) {
    return fail('unknown_question')
  }
  if (!PEER_RATINGS.includes(rating)) return fail('invalid_rating')
  const entry: PeerMockAnswerRating = note === undefined ? { rating } : { rating, note }
  return { ok: true, session: { ...session, ratings: { ...session.ratings, [questionId]: entry } } }
}

export function completeSession(
  session: PeerMockSession,
  userId: string,
): PeerMockResult<{ session: PeerMockSession; masteryUpdates: MasteryUpdate[] }> {
  if (!isInterviewer(session, userId)) return fail('not_interviewer')
  if (session.status === 'completed') return fail('session_completed')
  // Rebuilding the repo's topics deletes their questions; nothing is left to complete.
  if (session.questions.length === 0) return fail('no_questions')
  // Object.hasOwn ignores inherited keys, so a question id like "constructor"
  // cannot look rated through Object.prototype.
  const isRated = (question: PeerMockQuestion) => Object.hasOwn(session.ratings, question.id)
  if (!session.questions.every(isRated)) return fail('unrated_questions')

  const masteryUpdates = session.questions.map((question) => ({
    topicId: question.topicId,
    outcome: toMasteryOutcome(session.ratings[question.id].rating),
  }))
  return { ok: true, session: { ...session, status: 'completed' }, masteryUpdates }
}

export function revokeInterviewer(
  session: PeerMockSession,
  userId: string,
): PeerMockResult<{ session: PeerMockSession }> {
  if (userId !== session.candidateId) return fail('not_candidate')
  const revoked = { ...session, interviewerId: null, invite: null }
  // A completed session is read-only, so its ratings stay. Otherwise drop the
  // revoked interviewer's ratings so a new interviewer starts from scratch.
  if (session.status === 'completed') return { ok: true, session: revoked }
  return { ok: true, session: { ...revoked, status: 'not_started', ratings: {} } }
}

export function toMasteryOutcome(rating: PeerRating): MasteryOutcome {
  return rating
}
