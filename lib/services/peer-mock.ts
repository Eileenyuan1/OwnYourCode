import { createHash, randomUUID } from 'node:crypto'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { Citation } from '@/lib/rules/citations'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import {
  canSeeReferenceAnswers,
  canViewSession,
  completeSession,
  createInvite,
  createPeerMockSession,
  joinSession,
  rateAnswer,
  revokeInterviewer,
  type Invite,
  type MasteryUpdate,
  type PeerMockAnswerRating,
  type PeerMockError,
  type PeerMockResult,
  type PeerMockSession,
  type PeerMockStatus,
  type PeerRating,
  type RandomBytes,
} from '@/lib/rules/peer-mock'
import { checkNote } from '@/lib/rules/peer-mock-content'
import type { GeneratePeerQuestionsResult } from './generate-peer-questions'
import type { SavedRepo } from './import-repo'
import type { RateLimitedResult } from './rate-limit'

/** A saved knowledge map topic with its database id. */
export type SavedTopic = KnowledgeTopic & { id: string }

export type NewPeerQuestion = {
  id: string
  topicId: string
  prompt: string
  referenceAnswer: string
  citations: Citation[]
}

export type StoredPeerQuestion = NewPeerQuestion & { topicTitle: string }

/**
 * A saved Peer Mock session. `session.invite.token` holds the SHA-256 hex of the
 * invite token, never the raw token, so joinSession compares hashes.
 */
export type StoredPeerMock = {
  id: string
  repo: { id: string; owner: string; name: string; commitSha: string }
  /** Bumped on every write, so two requests cannot overwrite each other. */
  version: number
  session: PeerMockSession
  questions: StoredPeerQuestion[]
}

export type PeerMockSummary = { id: string; status: PeerMockStatus; createdAt: Date }

export type PeerMockStore = {
  /** The saved topics in order with ids, or null if the repo has no map yet. */
  findTopics: (repoId: string) => Promise<SavedTopic[] | null>
  getFileContents: (repoId: string) => Promise<RepoSnapshot>
  /** Saves a new session with its questions and returns its id. */
  create: (
    repoId: string,
    session: PeerMockSession,
    questions: NewPeerQuestion[],
  ) => Promise<string>
  findById: (sessionId: string) => Promise<StoredPeerMock | null>
  findByInviteHash: (tokenHash: string) => Promise<StoredPeerMock | null>
  /** Writes interviewer, status, invite, and ratings; false if `version` is no longer current. */
  save: (sessionId: string, version: number, next: PeerMockSession) => Promise<boolean>
  /** Marks the session completed and applies the mastery updates in one transaction. */
  complete: (
    sessionId: string,
    version: number,
    candidateId: string,
    updates: MasteryUpdate[],
  ) => Promise<boolean>
  listForCandidate: (candidateId: string, repoId: string) => Promise<PeerMockSummary[]>
}

export type PeerMockDeps = {
  repos: { getByIdForUser: (userId: string, repoId: string) => Promise<SavedRepo | null> }
  store: PeerMockStore
  generate: (topics: KnowledgeTopic[], repo: RepoSnapshot) => Promise<GeneratePeerQuestionsResult>
  /** Runs the AI request under the user's `ai` rate limit. */
  limit: <T>(run: () => Promise<T>) => Promise<RateLimitedResult<T>>
  clock?: () => Date
  randomBytes?: RandomBytes
}

type StoreDeps = Pick<PeerMockDeps, 'store' | 'clock' | 'randomBytes'>

export type PeerMockFailureCode =
  PeerMockError | 'not_found' | 'no_map' | 'rate_limited' | 'conflict' | 'failed'

/** `notFound` marks a session or repo the user may not see, so callers can log the denial (A09). */
export type PeerMockFailure = {
  ok: false
  error: string
  code: PeerMockFailureCode
  notFound?: true
}

export type PeerMockQuestionView = {
  id: string
  topicTitle: string
  prompt: string
  /** Only for the interviewer, or the candidate once the session is completed. */
  answer?: { referenceAnswer: string; citations: Citation[] }
  rating?: PeerMockAnswerRating
}

export type PeerMockView = {
  id: string
  role: 'candidate' | 'interviewer'
  repo: { owner: string; name: string; commitSha: string }
  /** Candidate only, for the link back to the repo page; the interviewer may not open it. */
  repoId: string | null
  status: PeerMockStatus
  hasInterviewer: boolean
  /** Candidate only. */
  inviteExpiresAt: Date | null
  questions: PeerMockQuestionView[]
}

export type InviteView = { ok: true; joined: boolean; sessionId: string } | PeerMockFailure

const NOT_FOUND: PeerMockFailure = {
  ok: false,
  error: 'Peer mock not found.',
  code: 'not_found',
  notFound: true,
}

const REPO_NOT_FOUND: PeerMockFailure = { ...NOT_FOUND, error: 'Repo not found.' }

const NO_MAP: PeerMockFailure = {
  ok: false,
  error: 'Build the knowledge map first, then create a peer mock.',
  code: 'no_map',
}

const CONFLICT: PeerMockFailure = {
  ok: false,
  error: 'This peer mock just changed. Reload the page and try again.',
  code: 'conflict',
}

const NO_QUESTIONS: PeerMockFailure = {
  ok: false,
  error: 'Could not prepare interview questions. Please try again.',
  code: 'failed',
}

// A01: these mean the user has no access (or no valid link), so they look the same as a
// session that does not exist, and reveal nothing about it.
const HIDDEN: ReadonlySet<PeerMockError> = new Set([
  'not_candidate',
  'not_interviewer',
  'no_invite',
  'invalid_token',
])

const MESSAGES: Record<PeerMockError, string> = {
  not_candidate: NOT_FOUND.error,
  not_interviewer: NOT_FOUND.error,
  no_invite: NOT_FOUND.error,
  invalid_token: NOT_FOUND.error,
  invite_expired: 'This invite link has expired. Ask the candidate for a new one.',
  candidate_cannot_interview:
    "You can't interview yourself. Share this link with a classmate instead.",
  interviewer_already_joined: 'This peer mock already has an interviewer.',
  session_completed: 'This peer mock is completed and read only.',
  unknown_question: 'Question not found.',
  invalid_rating: 'Choose correct, partial, or incorrect, with a note of at most 500 characters.',
  unrated_questions: 'Rate every question before completing the peer mock.',
  no_questions:
    "The questions of this peer mock were removed when the repo's knowledge map was rebuilt. Start a new one.",
}

function failure(error: PeerMockError): PeerMockFailure {
  if (HIDDEN.has(error)) return NOT_FOUND
  return { ok: false, error: MESSAGES[error], code: error }
}

const now = (deps: Pick<PeerMockDeps, 'clock'>) => (deps.clock ?? (() => new Date()))()

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function invitePath(invite: Invite): string {
  return `/peer/${invite.token}`
}

/** The session to save: the invite keeps only the token's hash (A02). */
function withHashedInvite(session: PeerMockSession, invite: Invite): PeerMockSession {
  return {
    ...session,
    invite: { token: hashInviteToken(invite.token), expiresAt: invite.expiresAt },
  }
}

// Two tries: if another request wrote first, the rules run again on the fresh state.
const WRITE_ATTEMPTS = 2

/**
 * Loads the session, lets the PRD §5.4 rules decide the change, and saves it only if
 * nobody wrote in between. `write` returns false when the version moved on.
 */
async function update<T extends { session: PeerMockSession }>(
  load: () => Promise<StoredPeerMock | null>,
  decide: (stored: StoredPeerMock) => PeerMockResult<T>,
  write: (stored: StoredPeerMock, decided: T) => Promise<boolean>,
): Promise<({ ok: true; stored: StoredPeerMock } & T) | PeerMockFailure> {
  for (let attempt = 1; attempt <= WRITE_ATTEMPTS; attempt++) {
    const stored = await load()
    if (!stored) return NOT_FOUND
    const decided = decide(stored)
    if (!decided.ok) return failure(decided.error)
    if (await write(stored, decided)) return { ...decided, stored }
  }
  return CONFLICT
}

function save(deps: StoreDeps) {
  return (stored: StoredPeerMock, { session }: { session: PeerMockSession }) =>
    deps.store.save(stored.id, stored.version, session)
}

/** PRD F7: the repo owner creates a session with 5 AI prepared questions and an invite link. */
export async function createPeerMock(
  userId: string,
  repoId: string,
  deps: PeerMockDeps,
): Promise<{ ok: true; sessionId: string; invitePath: string } | PeerMockFailure> {
  // A01: the same ownership lookup as the repo page; another user's repo looks missing.
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return REPO_NOT_FOUND

  const topics = await deps.store.findTopics(repo.id)
  if (!topics) return NO_MAP
  const contents = await deps.store.getFileContents(repo.id)
  if (contents.size === 0) return NO_MAP

  const limited = await deps.limit(() =>
    deps.generate(
      topics.map(({ title, summary, citations }) => ({ title, summary, citations })),
      contents,
    ),
  )
  if (!limited.ok) return { ok: false, error: limited.error, code: 'rate_limited' }
  const generated = limited.value
  if (!generated.ok) return { ok: false, error: generated.error, code: 'failed' }
  if (generated.questions.length === 0) return NO_QUESTIONS

  const questions: NewPeerQuestion[] = generated.questions.map((question) => ({
    id: randomUUID(),
    topicId: topics[question.topicIndex].id,
    prompt: question.prompt,
    referenceAnswer: question.referenceAnswer,
    citations: question.citations,
  }))
  // getByIdForUser matched the repo on userId, so the signed in user is its owner.
  const created = createPeerMockSession(
    userId,
    userId,
    questions.map(({ id, topicId }) => ({ id, topicId })),
  )
  if (!created.ok) return failure(created.error)
  const invited = createInvite(created.session, userId, now(deps), deps.randomBytes)
  if (!invited.ok) return failure(invited.error)

  const sessionId = await deps.store.create(
    repo.id,
    withHashedInvite(invited.session, invited.invite),
    questions,
  )
  return { ok: true, sessionId, invitePath: invitePath(invited.invite) }
}

/** The candidate's sessions on one of their repos. */
export async function listPeerMocks(
  userId: string,
  repoId: string,
  deps: Pick<PeerMockDeps, 'repos' | 'store'>,
): Promise<{ ok: true; sessions: PeerMockSummary[] } | PeerMockFailure> {
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return REPO_NOT_FOUND
  return { ok: true, sessions: await deps.store.listForCandidate(userId, repo.id) }
}

/**
 * The session as this user may see it. The interviewer gets questions, reference answers,
 * and ratings, never mastery or other sessions. The candidate gets reference answers and
 * ratings only once the session is completed.
 */
export async function getPeerMockView(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true; view: PeerMockView } | PeerMockFailure> {
  const stored = await deps.store.findById(sessionId)
  if (!stored || !canViewSession(stored.session, userId)) return NOT_FOUND

  const { session } = stored
  const isCandidate = userId === session.candidateId
  const reveal = canSeeReferenceAnswers(session, userId)
  return {
    ok: true,
    view: {
      id: stored.id,
      role: isCandidate ? 'candidate' : 'interviewer',
      repo: {
        owner: stored.repo.owner,
        name: stored.repo.name,
        commitSha: stored.repo.commitSha,
      },
      repoId: isCandidate ? stored.repo.id : null,
      status: session.status,
      hasInterviewer: session.interviewerId !== null,
      inviteExpiresAt: isCandidate ? (session.invite?.expiresAt ?? null) : null,
      questions: stored.questions.map((question) => {
        const base = { id: question.id, topicTitle: question.topicTitle, prompt: question.prompt }
        if (!reveal) return base
        const rating = Object.hasOwn(session.ratings, question.id)
          ? session.ratings[question.id]
          : undefined
        return {
          ...base,
          answer: { referenceAnswer: question.referenceAnswer, citations: question.citations },
          ...(rating && { rating }),
        }
      }),
    },
  }
}

function isJoinedInterviewer(session: PeerMockSession, userId: string): boolean {
  return userId !== session.candidateId && canViewSession(session, userId)
}

/** What /peer/{token} shows: whether this user already joined, or may join now. */
export async function getInviteView(
  userId: string,
  token: string,
  deps: StoreDeps,
): Promise<InviteView> {
  const tokenHash = hashInviteToken(token)
  const stored = await deps.store.findByInviteHash(tokenHash)
  if (!stored) return NOT_FOUND
  if (isJoinedInterviewer(stored.session, userId)) {
    return { ok: true, joined: true, sessionId: stored.id }
  }
  const joined = joinSession(stored.session, userId, tokenHash, now(deps))
  if (!joined.ok) return failure(joined.error)
  return { ok: true, joined: false, sessionId: stored.id }
}

/** Joins as the session's only interviewer, which starts the session. */
export async function joinPeerMock(
  userId: string,
  token: string,
  deps: StoreDeps,
): Promise<{ ok: true; sessionId: string } | PeerMockFailure> {
  const tokenHash = hashInviteToken(token)
  const at = now(deps)
  let alreadyJoined: string | null = null
  const result = await update(
    () => deps.store.findByInviteHash(tokenHash),
    (stored) => {
      if (isJoinedInterviewer(stored.session, userId)) alreadyJoined = stored.id
      return joinSession(stored.session, userId, tokenHash, at)
    },
    save(deps),
  )
  if (result.ok) return { ok: true, sessionId: result.stored.id }
  // Opening the link again after joining is not an error.
  if (alreadyJoined) return { ok: true, sessionId: alreadyJoined }
  return result
}

/** The interviewer rates one answer; ratings can change until the session is completed. */
export async function ratePeerAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  rating: PeerRating,
  note: string | undefined,
  deps: StoreDeps,
): Promise<{ ok: true } | PeerMockFailure> {
  const checked = checkNote(note)
  const result = await update(
    () => deps.store.findById(sessionId),
    (stored) => {
      // The rules run first, so a user without access never learns the note was invalid.
      const rated = rateAnswer(
        stored.session,
        userId,
        questionId,
        rating,
        checked.ok ? checked.note : undefined,
      )
      return rated.ok && !checked.ok ? { ok: false, error: 'invalid_rating' } : rated
    },
    save(deps),
  )
  return result.ok ? { ok: true } : result
}

/** The interviewer completes the session; the candidate's mastery updates in the same write. */
export async function completePeerMock(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true } | PeerMockFailure> {
  const result = await update(
    () => deps.store.findById(sessionId),
    (stored) => completeSession(stored.session, userId),
    (stored, { masteryUpdates }) =>
      deps.store.complete(stored.id, stored.version, stored.session.candidateId, masteryUpdates),
  )
  // Nothing about mastery goes back to the interviewer.
  return result.ok ? { ok: true } : result
}

/** The candidate removes the interviewer and the invite; access ends at once. */
export async function revokePeerInterviewer(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true } | PeerMockFailure> {
  const result = await update(
    () => deps.store.findById(sessionId),
    (stored) => revokeInterviewer(stored.session, userId),
    save(deps),
  )
  return result.ok ? { ok: true } : result
}

/** The candidate replaces the invite link; the old link stops working. Shown once. */
export async function createPeerInvite(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true; invitePath: string } | PeerMockFailure> {
  const result = await update(
    () => deps.store.findById(sessionId),
    (stored) => createInvite(stored.session, userId, now(deps), deps.randomBytes),
    (stored, { session, invite }) =>
      deps.store.save(stored.id, stored.version, withHashedInvite(session, invite)),
  )
  return result.ok ? { ok: true, invitePath: invitePath(result.invite) } : result
}
