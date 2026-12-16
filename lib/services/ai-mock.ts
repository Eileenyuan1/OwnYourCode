import { randomUUID } from 'node:crypto'
import type { RepoAgentRequest } from '@/lib/ai/claude'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import {
  canViewReport,
  checkCanAnswer,
  currentTurn,
  finalVerdict,
  recordVerdict,
  type AiMockError,
  type AiMockSession,
  type AiMockStatus,
  type MasteryUpdate,
  type TurnStage,
  type Verdict,
} from '@/lib/rules/ai-mock'
import { checkAnswerText, MAX_ANSWER_LENGTH } from '@/lib/rules/ai-mock-content'
import type { Citation } from '@/lib/rules/citations'
import { outcomePoints, recommendWeakTopics, type Mastery } from '@/lib/rules/mastery'
import { generateAiMockQuestions, gradeAiMockAnswer, TURN_TIMEOUT_MS } from './ai-mock-agent'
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
  repo: { id: string; owner: string; name: string; commitSha: string }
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
  /** The session if `userId` is its candidate, else null (A01). */
  findByIdForCandidate: (userId: string, sessionId: string) => Promise<StoredAiMock | null>
  /**
   * Saves the graded answer, the new status, and the candidate's mastery change in one
   * transaction; false if `version` is no longer current. A null update saves no mastery.
   */
  recordAnswer: (
    sessionId: string,
    version: number,
    status: AiMockStatus,
    write: AnswerWrite,
    candidateId: string,
    update: MasteryUpdate | null,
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
  /** `id` is for the link back to the repo page; only the candidate sees an AI mock. */
  repo: { id: string; owner: string; name: string; commitSha: string }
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

/** PRD F5 and §5.2: the final verdict that scored the question, and its points. */
export type QuestionScore = { verdict: Verdict; points: number }

export type AiMockReport = {
  id: string
  repo: { id: string; owner: string; name: string; commitSha: string }
  questions: (ReportTurn & {
    number: number
    topicTitle: string
    prompt: string
    score: QuestionScore
    followUp: (ReportTurn & { prompt: string }) | null
  })[]
  contradictions: { number: number; prompt: string; feedback: string; citation: Citation }[]
  weakTopics: { title: string; score: number }[]
}

const NOT_FOUND: AiMockFailure = {
  ok: false,
  error: 'AI mock not found.',
  code: 'not_found',
  notFound: true,
}

const REPO_NOT_FOUND: AiMockFailure = { ...NOT_FOUND, error: 'Repo not found.' }

const NO_MAP: AiMockFailure = {
  ok: false,
  error: 'Build the knowledge map first, then start an AI mock interview.',
  code: 'no_map',
}

const CONFLICT: AiMockFailure = {
  ok: false,
  error: 'This interview just changed. Reload the page and try again.',
  code: 'conflict',
}

const INVALID_ANSWER: AiMockFailure = {
  ok: false,
  error: `Write an answer of at most ${MAX_ANSWER_LENGTH} characters.`,
  code: 'invalid_answer',
}

const NOT_COMPLETED: AiMockFailure = {
  ok: false,
  error: 'The report is ready once you answer every question.',
  code: 'not_completed',
}

const MESSAGES: Record<AiMockError, string> = {
  not_candidate: NOT_FOUND.error,
  session_completed: 'This AI mock is completed and read only.',
  not_current_question: 'That question is not the current one. Reload the page.',
  no_questions:
    "The questions of this interview were removed when the repo's knowledge map was rebuilt. Start a new one.",
}

function failure(error: AiMockError): AiMockFailure {
  // A01: someone else's session looks the same as a missing one.
  if (error === 'not_candidate') return NOT_FOUND
  return { ok: false, error: MESSAGES[error], code: error }
}

function toSession(stored: StoredAiMock): AiMockSession {
  return {
    candidateId: stored.candidateId,
    status: stored.status,
    questions: stored.questions.map((question) => ({
      id: question.id,
      topicId: question.topicId,
      verdict: question.answer?.verdict ?? null,
      followUp: question.followUp && { verdict: question.followUp.answer?.verdict ?? null },
    })),
  }
}

/** PRD F5: the repo owner starts an interview with 5 grounded questions from the saved map. */
export async function createAiMock(
  userId: string,
  repoId: string,
  deps: AiMockDeps,
): Promise<{ ok: true; sessionId: string } | AiMockFailure> {
  // The deadline covers the whole turn, so the request ends before the platform kills it.
  const signal = AbortSignal.timeout(TURN_TIMEOUT_MS)
  // A01: the same ownership lookup as the repo page; another user's repo looks missing.
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return REPO_NOT_FOUND

  // No map means no AI request, so the rate limit is not spent.
  const topics = await deps.store.findTopics(repo.id)
  if (!topics) return NO_MAP
  const contents = await deps.store.getFileContents(repo.id)
  if (contents.size === 0) return NO_MAP

  const limited = await deps.limit(() =>
    generateAiMockQuestions(
      topics.map(({ title, summary, citations }) => ({ title, summary, citations })),
      contents,
      deps,
      signal,
    ),
  )
  if (!limited.ok) return { ok: false, error: limited.error, code: 'rate_limited' }
  const generated = limited.value
  if (!generated.ok) return { ok: false, error: generated.error, code: 'failed' }

  const questions: NewAiMockQuestion[] = generated.questions.map((question) => ({
    id: randomUUID(),
    topicId: topics[question.topicIndex].id,
    prompt: question.prompt,
    citations: question.citations,
  }))
  // getByIdForUser matched the repo on userId, so the signed in user is its owner and the
  // candidate (PRD §3): no further ownership check is needed here.
  return { ok: true, sessionId: await deps.store.create(repo.id, userId, questions) }
}

/** The candidate's interviews on one of their repos. */
export async function listAiMocks(
  userId: string,
  repoId: string,
  deps: Pick<AiMockDeps, 'repos' | 'store'>,
): Promise<{ ok: true; sessions: AiMockSummary[] } | AiMockFailure> {
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return REPO_NOT_FOUND
  return { ok: true, sessions: await deps.store.listForCandidate(userId, repo.id) }
}

/** The interview so far for the candidate. Verdicts stay hidden until the report. */
export async function getAiMockView(
  userId: string,
  sessionId: string,
  deps: Pick<AiMockDeps, 'store'>,
): Promise<{ ok: true; view: AiMockView } | AiMockFailure> {
  const stored = await deps.store.findByIdForCandidate(userId, sessionId)
  if (!stored) return NOT_FOUND

  const turn = currentTurn(toSession(stored))
  const reached = turn
    ? stored.questions.findIndex((question) => question.id === turn.questionId) + 1
    : stored.questions.length
  const asked = stored.questions.slice(0, reached).map((question, i) => ({
    id: question.id,
    number: i + 1,
    topicTitle: question.topicTitle,
    prompt: question.prompt,
    answer: question.answer?.text ?? null,
    followUp: question.followUp && {
      prompt: question.followUp.prompt,
      answer: question.followUp.answer?.text ?? null,
    },
  }))
  const current = turn && stored.questions[reached - 1]
  return {
    ok: true,
    view: {
      id: stored.id,
      repo: {
        id: stored.repo.id,
        owner: stored.repo.owner,
        name: stored.repo.name,
        commitSha: stored.repo.commitSha,
      },
      status: stored.status,
      total: stored.questions.length,
      asked,
      turn:
        turn && current
          ? {
              ...turn,
              prompt: turn.stage === 'answer' ? current.prompt : current.followUp!.prompt,
            }
          : null,
    },
  }
}

/**
 * PRD F5 and §5.3: the candidate answers the current turn. The agent checks the answer against
 * the code in one rate limited request; the verdict, the answer, the status, and the mastery
 * change are saved together. An unclear first answer opens one follow-up.
 */
export async function submitAiMockAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  answer: string,
  deps: AiMockDeps,
): Promise<{ ok: true; completed: boolean } | AiMockFailure> {
  // The deadline covers the whole turn, so the request ends before the platform kills it.
  const signal = AbortSignal.timeout(TURN_TIMEOUT_MS)
  const stored = await deps.store.findByIdForCandidate(userId, sessionId)
  if (!stored) return NOT_FOUND
  const session = toSession(stored)
  // Access and status first, so a rejected answer spends no AI request.
  const allowed = checkCanAnswer(session, userId, questionId)
  if (!allowed.ok) return failure(allowed.error)
  const text = checkAnswerText(answer)
  if (!text.ok) return INVALID_ANSWER

  const question = stored.questions.find((q) => q.id === questionId)!
  const isFollowUp = allowed.turn.stage === 'follow_up'
  const contents = await deps.store.getFileContents(stored.repo.id)
  const limited = await deps.limit(() =>
    gradeAiMockAnswer(
      {
        topic: { title: question.topicTitle, summary: question.topicSummary },
        question: question.prompt,
        questionCitations: question.citations,
        answer: isFollowUp ? question.answer!.text : text.answer,
        ...(isFollowUp && {
          followUp: { question: question.followUp!.prompt, answer: text.answer },
        }),
      },
      contents,
      deps,
      signal,
    ),
  )
  if (!limited.ok) return { ok: false, error: limited.error, code: 'rate_limited' }
  const grade = limited.value
  if (!grade.ok) return { ok: false, error: grade.error, code: 'failed' }
  const { graded } = grade

  const recorded = recordVerdict(session, userId, questionId, graded.verdict)
  if (!recorded.ok) return failure(recorded.error)
  const saved = await deps.store.recordAnswer(
    stored.id,
    stored.version,
    recorded.session.status,
    {
      questionId,
      stage: recorded.turn.stage,
      answer: {
        text: text.answer,
        verdict: graded.verdict,
        feedback: graded.feedback,
        citation: graded.citation,
      },
      ...(recorded.followUpAsked && { followUpPrompt: graded.followUp }),
    },
    userId,
    recorded.masteryUpdate,
  )
  // Another request answered first; grading again would spend a second AI request.
  if (!saved) return CONFLICT
  return { ok: true, completed: recorded.session.status === 'completed' }
}

function reportTurn(answer: AnswerRecord): ReportTurn {
  return {
    answer: answer.text,
    verdict: answer.verdict,
    feedback: answer.feedback,
    citation: answer.citation,
  }
}

/**
 * PRD F5: after completion, every verdict with its citation, the contradictions with file
 * links, and the repo's weak topics for this user (PRD §5.2).
 */
export async function getAiMockReport(
  userId: string,
  sessionId: string,
  deps: Pick<AiMockDeps, 'store'>,
): Promise<{ ok: true; report: AiMockReport } | AiMockFailure> {
  const stored = await deps.store.findByIdForCandidate(userId, sessionId)
  if (!stored) return NOT_FOUND
  const session = toSession(stored)
  if (!canViewReport(session, userId)) return NOT_COMPLETED

  const questions = stored.questions.map((question, i) => {
    // A completed session has a final verdict for every question.
    const verdict = finalVerdict(session.questions[i])!
    return {
      number: i + 1,
      topicTitle: question.topicTitle,
      prompt: question.prompt,
      ...reportTurn(question.answer!),
      score: { verdict, points: outcomePoints(verdict) },
      followUp: question.followUp?.answer
        ? { prompt: question.followUp.prompt, ...reportTurn(question.followUp.answer) }
        : null,
    }
  })
  const contradictions = questions.flatMap((question) =>
    [question, question.followUp]
      .filter((turn) => turn?.verdict === 'contradicts')
      .map((turn) => ({
        number: question.number,
        prompt: turn!.prompt,
        feedback: turn!.feedback,
        citation: turn!.citation,
      })),
  )
  const mastery = await deps.store.findTopicMastery(userId, stored.repo.id)
  return {
    ok: true,
    report: {
      id: stored.id,
      repo: {
        id: stored.repo.id,
        owner: stored.repo.owner,
        name: stored.repo.name,
        commitSha: stored.repo.commitSha,
      },
      questions,
      contradictions,
      weakTopics: recommendWeakTopics(mastery).map(({ title, mastery: m }) => ({
        title,
        score: m.score,
      })),
    },
  }
}
