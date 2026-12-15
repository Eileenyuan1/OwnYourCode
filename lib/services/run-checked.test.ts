import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { RepoAgentRequest } from '@/lib/ai/claude'
import { MAX_ATTEMPTS, parseJson, runChecked, type Check } from './run-checked'

// The lib/ai wrapper is replaced by a mock; the real Claude API is never called.
vi.mock('@/lib/ai/claude', () => ({ runRepoAgent: vi.fn() }))

const repo = new Map([['src/a.ts', 'a']])
const request = { task: 'Task.', data: 'Data.', ask: 'Ask.', repo, name: 'Test agent' }
const Reply = z.object({ value: z.number() })
const check = (reply: string): Check<number> => {
  const parsed = parseJson(Reply, reply)
  return parsed ? { ok: true, value: parsed.value } : { ok: false, errors: ['Bad reply.'] }
}

function agent(...replies: string[]) {
  const runRepoAgent = vi.fn<(r: RepoAgentRequest) => Promise<string>>()
  for (const reply of replies) runRepoAgent.mockResolvedValueOnce(reply)
  return runRepoAgent
}

describe('runChecked (PRD §6, A04)', () => {
  it('returns the first valid reply, with no SDK retries', async () => {
    const runRepoAgent = agent('Here: {"value": 3}')

    expect(await runChecked(request, check, { runRepoAgent })).toBe(3)
    expect(runRepoAgent.mock.calls[0][0]).toEqual({
      task: 'Task.',
      prompt: 'Data.\n\nAsk.',
      repo,
      maxRetries: 0,
    })
  })

  it('regenerates once with the problems, then gives up', async () => {
    const runRepoAgent = agent('nope', 'still nope')

    expect(await runChecked(request, check, { runRepoAgent })).toBeNull()
    expect(runRepoAgent).toHaveBeenCalledTimes(MAX_ATTEMPTS)
    expect(runRepoAgent.mock.calls[1][0].prompt).toMatch(
      /^Data\.\n\n.*rejected[\s\S]*- Bad reply\.\n\nAsk\.$/,
    )
  })

  it('logs only the caller name and error type when the agent throws (A09)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const runRepoAgent = vi.fn().mockRejectedValue(new TypeError('req_abc123'))

    expect(await runChecked(request, check, { runRepoAgent })).toBeNull()
    expect(log).toHaveBeenCalledWith('Test agent failed (TypeError)')
    expect(JSON.stringify(log.mock.calls)).not.toContain('req_abc123')
    log.mockRestore()
  })

  it('starts no run once the signal has aborted', async () => {
    const runRepoAgent = agent('{"value": 1}')

    const result = await runChecked({ ...request, signal: AbortSignal.abort() }, check, {
      runRepoAgent,
    })

    expect(result).toBeNull()
    expect(runRepoAgent).not.toHaveBeenCalled()
  })
})

describe('parseJson', () => {
  it('reads the outermost object and rejects invalid JSON or shapes', () => {
    expect(parseJson(Reply, 'x {"value": 2} y')).toEqual({ value: 2 })
    expect(parseJson(Reply, '{"value": "2"}')).toBeNull()
    expect(parseJson(Reply, '{oops}')).toBeNull()
    expect(parseJson(Reply, 'no braces')).toBeNull()
  })
})
