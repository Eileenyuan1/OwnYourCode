import type { RepoAgentRequest } from '@/lib/ai/claude'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { AiMockQuestionDraft, GradedAnswer } from '@/lib/rules/ai-mock-content'
import type { Citation } from '@/lib/rules/citations'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'

export const MAX_ATTEMPTS = 2

export type AiMockAgentDeps = {
  runRepoAgent: (request: RepoAgentRequest) => Promise<string>
}

export type GenerateAiMockQuestionsResult =
  { ok: true; questions: AiMockQuestionDraft[] } | { ok: false; error: string }

export type GradeRequest = {
  topic: { title: string; summary: string }
  question: string
  questionCitations: Citation[]
  answer: string
  /** Present when grading the answer to the follow-up; then no further follow-up is asked. */
  followUp?: { question: string; answer: string }
}

export type GradeResult = { ok: true; graded: GradedAnswer } | { ok: false; error: string }

export async function generateAiMockQuestions(
  _topics: readonly KnowledgeTopic[],
  _repo: RepoSnapshot,
  _deps: AiMockAgentDeps,
): Promise<GenerateAiMockQuestionsResult> {
  throw new Error('not implemented')
}

export async function gradeAiMockAnswer(
  _request: GradeRequest,
  _repo: RepoSnapshot,
  _deps: AiMockAgentDeps,
): Promise<GradeResult> {
  throw new Error('not implemented')
}
