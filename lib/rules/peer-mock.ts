import { randomBytes as nodeRandomBytes } from 'node:crypto'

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

export type PeerMockResult<T> = ({ ok: true } & T) | { ok: false; error: PeerMockError }

export type MasteryUpdate = { topicId: string; outcome: PeerRating }

export type RandomBytes = (size: number) => Uint8Array

export const INVITE_TOKEN_BYTES = 32

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

function notImplemented(...args: unknown[]): never {
  void args
  throw new Error('not implemented')
}

export function createPeerMockSession(
  userId: string,
  repoOwnerId: string,
  questions: PeerMockQuestion[],
): PeerMockResult<{ session: PeerMockSession }> {
  return notImplemented(userId, repoOwnerId, questions)
}

export function createInvite(
  session: PeerMockSession,
  userId: string,
  now: Date,
  randomBytes: RandomBytes = nodeRandomBytes,
): PeerMockResult<{ session: PeerMockSession; invite: Invite }> {
  return notImplemented(session, userId, now, randomBytes)
}

export function isInviteExpired(invite: Invite, now: Date): boolean {
  return notImplemented(invite, now)
}

export function joinSession(
  session: PeerMockSession,
  userId: string,
  token: string,
  now: Date,
): PeerMockResult<{ session: PeerMockSession }> {
  return notImplemented(session, userId, token, now)
}

export function canViewSession(session: PeerMockSession, userId: string): boolean {
  return notImplemented(session, userId)
}

export function canSeeReferenceAnswers(session: PeerMockSession, userId: string): boolean {
  return notImplemented(session, userId)
}

export function canViewMastery(userId: string, ownerId: string): boolean {
  return notImplemented(userId, ownerId)
}

export function rateAnswer(
  session: PeerMockSession,
  userId: string,
  questionId: string,
  rating: PeerRating,
  note?: string,
): PeerMockResult<{ session: PeerMockSession }> {
  return notImplemented(session, userId, questionId, rating, note)
}

export function completeSession(
  session: PeerMockSession,
  userId: string,
): PeerMockResult<{ session: PeerMockSession; masteryUpdates: MasteryUpdate[] }> {
  return notImplemented(session, userId)
}

export function revokeInterviewer(
  session: PeerMockSession,
  userId: string,
): PeerMockResult<{ session: PeerMockSession }> {
  return notImplemented(session, userId)
}

export function toMasteryOutcome(rating: PeerRating): PeerRating {
  return notImplemented(rating)
}
