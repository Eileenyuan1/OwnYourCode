import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { Citation } from '@/lib/rules/citations'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import type {
  MasteryUpdate,
  PeerMockAnswerRating,
  PeerMockError,
  PeerMockSession,
  PeerMockStatus,
  PeerRating,
  RandomBytes,
} from '@/lib/rules/peer-mock'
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
  repo: { id: string; owner: string; name: string }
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

export type PeerMockFailureCode = PeerMockError | 'not_found' | 'no_map' | 'conflict' | 'failed'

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
  repo: { owner: string; name: string }
  status: PeerMockStatus
  hasInterviewer: boolean
  /** Candidate only. */
  inviteExpiresAt: Date | null
  questions: PeerMockQuestionView[]
}

export type InviteView = { ok: true; joined: boolean; sessionId: string } | PeerMockFailure

export function hashInviteToken(token: string): string {
  void token
  throw new Error('not implemented')
}

export async function createPeerMock(
  userId: string,
  repoId: string,
  deps: PeerMockDeps,
): Promise<{ ok: true; sessionId: string; invitePath: string } | PeerMockFailure> {
  void userId
  void repoId
  void deps
  throw new Error('not implemented')
}

export async function listPeerMocks(
  userId: string,
  repoId: string,
  deps: Pick<PeerMockDeps, 'repos' | 'store'>,
): Promise<{ ok: true; sessions: PeerMockSummary[] } | PeerMockFailure> {
  void userId
  void repoId
  void deps
  throw new Error('not implemented')
}

export async function getPeerMockView(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true; view: PeerMockView } | PeerMockFailure> {
  void userId
  void sessionId
  void deps
  throw new Error('not implemented')
}

export async function getInviteView(
  userId: string,
  token: string,
  deps: StoreDeps,
): Promise<InviteView> {
  void userId
  void token
  void deps
  throw new Error('not implemented')
}

export async function joinPeerMock(
  userId: string,
  token: string,
  deps: StoreDeps,
): Promise<{ ok: true; sessionId: string } | PeerMockFailure> {
  void userId
  void token
  void deps
  throw new Error('not implemented')
}

export async function ratePeerAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  rating: PeerRating,
  note: string | undefined,
  deps: StoreDeps,
): Promise<{ ok: true } | PeerMockFailure> {
  void userId
  void sessionId
  void questionId
  void rating
  void note
  void deps
  throw new Error('not implemented')
}

export async function completePeerMock(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true } | PeerMockFailure> {
  void userId
  void sessionId
  void deps
  throw new Error('not implemented')
}

export async function revokePeerInterviewer(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true } | PeerMockFailure> {
  void userId
  void sessionId
  void deps
  throw new Error('not implemented')
}

export async function createPeerInvite(
  userId: string,
  sessionId: string,
  deps: StoreDeps,
): Promise<{ ok: true; invitePath: string } | PeerMockFailure> {
  void userId
  void sessionId
  void deps
  throw new Error('not implemented')
}
