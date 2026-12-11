import { runRepoAgent, type RepoAgentRequest } from '@/lib/ai/claude'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import type { PeerQuestion } from '@/lib/rules/peer-mock-content'

export const MAX_ATTEMPTS = 2

export type GeneratePeerQuestionsDeps = {
  runRepoAgent: (request: RepoAgentRequest) => Promise<string>
}

export type GeneratePeerQuestionsResult =
  { ok: true; questions: PeerQuestion[] } | { ok: false; error: string }

/** PRD F7: asks the agent for interview questions with reference answers, regenerating once. */
export async function generatePeerQuestions(
  topics: readonly KnowledgeTopic[],
  repo: RepoSnapshot,
  deps: GeneratePeerQuestionsDeps = { runRepoAgent },
): Promise<GeneratePeerQuestionsResult> {
  void topics
  void repo
  void deps
  throw new Error('not implemented')
}
