import type { RepoAgentRequest } from '@/lib/ai/claude'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type {
  AiMockError,
  AiMockStatus,
  MasteryUpdate,
  TurnStage,
  Verdict,
} from '@/lib/rules/ai-mock'
import type { Citation } from '@/lib/rules/citations'
import type { Mastery } from '@/lib/rules/mastery'
import type { SavedRepo } from './import-repo'
import type { SavedTopic } from './peer-mock'
import type { RateLimitedResult } from './rate-limit'

export type NewAiMockQuestion = {
  id: string
  topicId: string
  prompt: string
  citations: Citation[]
}

/** One graded turn: the candidate's answer and the checked verdict. */
export type AnswerRecord = {
  text: string
  verdict: Verdict
  feedback: string
  citation: Citation
}

export type StoredAiMockQuestion = NewAiMockQuestion & {
  topicTitle: string
  topicSummary: string
  answer: AnswerRecord | null
  followUp: { prompt: string; answer: AnswerRecord | null } | null
}

export type StoredAiMock = {
  id: string
  repo: { id: string; owner: string; name: string }
  candidateId: string
  status: AiMockStatus
  /** Bumped on every write, so two requests cannot overwrite each other. */
  version: number
  questions: StoredAiMockQuestion[]
}

export type AiMockSummary = { id: string; status: AiMockStatus; createdAt: Date }

export type AnswerWrite = {
  questionId: string
  stage: TurnStage
  answer: AnswerRecord
  /** Set when this answer was unclear and opens the one follow-up. */
  followUpPrompt?: string
}

export type AiMockStore = {
  /** The saved topics in order with ids, or null if the repo has no map yet. */
  findTopics: (repoId: string) => Promise<SavedTopic[] | null>
  getFileContents: (repoId: string) => Promise<RepoSnapshot>
  /** Saves a new not started session with its questions and returns its id. */
  create: (repoId: string, candidateId: string, questions: NewAiMockQuestion[]) => Promise<string>
  findById: (sessionId: string) => Promise<StoredAiMock | null>
  /**
   * Saves the graded answer, the new status, and the candidate's mastery change in one
   * transaction; false if `version` is no longer current.
   */
  recordAnswer: (
    sessionId: string,
    version: number,
    status: AiMockStatus,
    write: AnswerWrite,
    candidateId: string,
    update: MasteryUpdate,
  ) => Promise<boolean>
  listForCandidate: (candidateId: string, repoId: string) => Promise<AiMockSummary[]>
  /** Every topic of the repo with this user's mastery (0 and 0 attempts when missing). */
  findTopicMastery: (
    userId: string,
    repoId: string,
  ) => Promise<{ topicId: string; title: string; mastery: Mastery }[]>
}

export type AiMockDeps = {
  repos: { getByIdForUser: (userId: string, repoId: string) => Promise<SavedRepo | null> }
  store: AiMockStore
  /** The lib/ai wrapper; tests pass a mock. */
  runRepoAgent: (request: RepoAgentRequest) => Promise<string>
  /** Runs the AI request under the user's `ai` rate limit. */
  limit: <T>(run: () => Promise<T>) => Promise<RateLimitedResult<T>>
}

export type AiMockFailureCode =
  | AiMockError
  | 'not_found'
  | 'no_map'
  | 'rate_limited'
  | 'conflict'
  | 'failed'
  | 'invalid_answer'
  | 'not_completed'

/** `notFound` marks a session or repo the user may not see, so callers can log the denial (A09). */
export type AiMockFailure = {
  ok: false
  error: string
  code: AiMockFailureCode
  notFound?: true
}

export type AiMockView = {
  id: string
  repo: { owner: string; name: string }
  status: AiMockStatus
  total: number
  /** Questions asked so far, in order. Verdicts stay hidden until the report. */
  asked: {
    id: string
    number: number
    topicTitle: string
    prompt: string
    answer: string | null
    followUp: { prompt: string; answer: string | null } | null
  }[]
  /** What the candidate answers next, or null once completed. */
  turn: { questionId: string; stage: TurnStage; prompt: string } | null
}

export type ReportTurn = {
  answer: string
  verdict: Verdict
  feedback: string
  citation: Citation
}

export type AiMockReport = {
  id: string
  repo: { owner: string; name: string }
  questions: (ReportTurn & {
    number: number
    topicTitle: string
    prompt: string
    followUp: (ReportTurn & { prompt: string }) | null
  })[]
  contradictions: { number: number; prompt: string; feedback: string; citation: Citation }[]
  weakTopics: { title: string; score: number }[]
}

export async function createAiMock(
  _userId: string,
  _repoId: string,
  _deps: AiMockDeps,
): Promise<{ ok: true; sessionId: string } | AiMockFailure> {
  throw new Error('not implemented')
}

export async function listAiMocks(
  _userId: string,
  _repoId: string,
  _deps: Pick<AiMockDeps, 'repos' | 'store'>,
): Promise<{ ok: true; sessions: AiMockSummary[] } | AiMockFailure> {
  throw new Error('not implemented')
}

export async function getAiMockView(
  _userId: string,
  _sessionId: string,
  _deps: Pick<AiMockDeps, 'store'>,
): Promise<{ ok: true; view: AiMockView } | AiMockFailure> {
  throw new Error('not implemented')
}

export async function submitAiMockAnswer(
  _userId: string,
  _sessionId: string,
  _questionId: string,
  _answer: string,
  _deps: AiMockDeps,
): Promise<{ ok: true; completed: boolean } | AiMockFailure> {
  throw new Error('not implemented')
}

export async function getAiMockReport(
  _userId: string,
  _sessionId: string,
  _deps: Pick<AiMockDeps, 'store'>,
): Promise<{ ok: true; report: AiMockReport } | AiMockFailure> {
  throw new Error('not implemented')
}
