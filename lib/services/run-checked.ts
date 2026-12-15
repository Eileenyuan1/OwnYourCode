import type { z } from 'zod'
import type { RepoAgentRequest } from '@/lib/ai/claude'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { RepoFileIndex } from '@/lib/rules/citations'

/**
 * One try plus one regeneration when the reply or its citations are invalid (PRD §6). The
 * regeneration is the turn's one retry, so each run asks the SDK for no retries of its own
 * (docs/security.md A04). Each run is capped at 12 model iterations in lib/ai/claude.ts.
 */
export const MAX_ATTEMPTS = 2

export const INVALID_REPLY = 'The reply was not the requested JSON object, or a field was too long.'

export type Check<T> = { ok: true; value: T } | { ok: false; errors: string[] }

export type RunCheckedRequest = {
  /** Trusted instructions. */
  task: string
  /** The data part of the user turn, repeated in the regeneration prompt. */
  data: string
  /** What to do with the data on the first try. */
  ask: string
  repo: RepoSnapshot
  /** Names the caller in the error log (A09: never the error message). */
  name: string
  /** Optional turn deadline; past it, no further run starts. */
  signal?: AbortSignal
}

export type RunCheckedDeps = {
  runRepoAgent: (request: RepoAgentRequest) => Promise<string>
}

/** The first `{` to the last `}` of a reply, parsed and checked against `schema`. */
export function parseJson<T>(schema: z.ZodType<T>, text: string): T | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end < start) return null
  try {
    const parsed = schema.safeParse(JSON.parse(text.slice(start, end + 1)))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** Line counts per path, for checking citations against the snapshot. */
export function lineCounts(repo: RepoSnapshot): RepoFileIndex {
  return new Map([...repo].map(([path, text]) => [path, text.split('\n').length]))
}

/**
 * Runs the agent and checks its reply; on failure asks once more with the problems listed.
 * Problems name fields by position only, so they never echo repo-influenced text.
 */
export async function runChecked<T>(
  { task, data, ask, repo, name, signal }: RunCheckedRequest,
  check: (reply: string) => Check<T>,
  deps: RunCheckedDeps,
): Promise<T | null> {
  let prompt = `${data}\n\n${ask}`
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // Past the deadline, a regeneration could not finish in time either.
    if (signal?.aborted) return null
    let reply: string
    try {
      reply = await deps.runRepoAgent({
        task,
        prompt,
        repo,
        maxRetries: 0,
        ...(signal && { signal }),
      })
    } catch (error) {
      // A09: only the error type; messages can hold request details. Refusals, API failures,
      // and early stops all surface as a retryable error to the user.
      console.error(`${name} failed (${error instanceof Error ? error.name : 'unknown'})`)
      return null
    }
    const checked = check(reply)
    if (checked.ok) return checked.value
    prompt = [
      data,
      '',
      'Your previous reply was rejected. Fix these problems and reply with the full JSON object again:',
      ...checked.errors.map((error) => `- ${error}`),
      '',
      ask,
    ].join('\n')
  }
  return null
}
