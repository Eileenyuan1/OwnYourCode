import { z } from 'zod'
import { runRepoAgent, type RepoAgentRequest } from '@/lib/ai/claude'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import {
  checkKnowledgeMap,
  MAX_TOPICS,
  MIN_TOPICS,
  type KnowledgeTopic,
} from '@/lib/rules/knowledge-map'

export const MAX_ATTEMPTS = 2
const FAILED = 'Could not generate a valid knowledge map. Please try again.'

export type GenerateKnowledgeMapDeps = {
  runRepoAgent: (request: RepoAgentRequest) => Promise<string>
}

export type GenerateKnowledgeMapResult =
  { ok: true; topics: KnowledgeTopic[] } | { ok: false; error: string }

const TASK = `You build a knowledge map of a student's GitHub project so they can learn to explain it in interviews.
Explore the repository with the tools, then pick ${MIN_TOPICS} to ${MAX_TOPICS} topics a technical interviewer would ask about (for example Auth, Database, API design, State management, Testing). Prefer topics that matter in this codebase over generic ones.
For each topic give a short title, a 1 to 3 sentence summary of how this project handles it, and 1 to 4 citations to the files or line ranges that show it.
Reply with only a JSON object, no prose: {"topics":[{"title":"...","summary":"...","citations":["src/file.ts:10-40"]}]}`

// Size caps keep model output short; anything larger counts as an invalid reply.
const DraftMap = z.object({
  topics: z
    .array(
      z.object({
        title: z.string().max(100),
        summary: z.string().max(600),
        citations: z.array(z.string().max(300)).max(8),
      }),
    )
    .max(20),
})

function parseDraft(text: string): z.infer<typeof DraftMap> | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end < start) return null
  try {
    const parsed = DraftMap.safeParse(JSON.parse(text.slice(start, end + 1)))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** PRD F3: asks the agent for a knowledge map and regenerates once if it breaks the rules. */
export async function generateKnowledgeMap(
  repo: RepoSnapshot,
  deps: GenerateKnowledgeMapDeps = { runRepoAgent },
): Promise<GenerateKnowledgeMapResult> {
  const lineCounts = new Map([...repo].map(([path, text]) => [path, text.split('\n').length]))
  let prompt = 'Generate the knowledge map for this repository.'

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let reply: string
    try {
      // The regeneration below is the one retry (docs/security.md A04).
      reply = await deps.runRepoAgent({ task: TASK, prompt, repo, maxRetries: 0 })
    } catch {
      // Refusals, API failures, and early stops all surface as a retryable error to the user.
      return { ok: false, error: FAILED }
    }
    const draft = parseDraft(reply)
    const check = draft
      ? checkKnowledgeMap(draft.topics, lineCounts)
      : {
          ok: false as const,
          errors: ['The reply was not the requested JSON object, or a field was too long.'],
        }
    if (check.ok) return { ok: true, topics: check.topics }

    prompt = [
      'Your previous knowledge map was rejected. Fix these problems and reply with the full JSON object again:',
      ...check.errors.map((error) => `- ${error}`),
    ].join('\n')
  }

  return { ok: false, error: FAILED }
}
