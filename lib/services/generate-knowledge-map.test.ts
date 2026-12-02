import { describe, expect, it, vi } from 'vitest'
import type { RepoAgentRequest } from '@/lib/ai/claude'
import { generateKnowledgeMap, MAX_ATTEMPTS } from './generate-knowledge-map'

// Mocks the lib/ai wrapper's entry point; the real Claude API is never called.
vi.mock('@/lib/ai/claude', () => ({ runRepoAgent: vi.fn() }))

const repo = new Map([
  ['src/auth.ts', 'line\n'.repeat(30)],
  ['src/db.ts', 'line\n'.repeat(10)],
])

function map(count: number, citation = 'src/auth.ts:1-5') {
  return JSON.stringify({
    topics: Array.from({ length: count }, (_, i) => ({
      title: `Topic ${i + 1}`,
      summary: `How topic ${i + 1} works.`,
      citations: [citation],
    })),
  })
}

function agentReplying(...replies: string[]) {
  const runRepoAgent = vi.fn<(request: RepoAgentRequest) => Promise<string>>()
  for (const reply of replies) runRepoAgent.mockResolvedValueOnce(reply)
  return runRepoAgent
}

describe('generateKnowledgeMap', () => {
  it('returns the topics when the first reply is valid', async () => {
    const runRepoAgent = agentReplying(map(5))

    const result = await generateKnowledgeMap(repo, { runRepoAgent })

    expect(result.ok && result.topics).toHaveLength(5)
    expect(runRepoAgent).toHaveBeenCalledTimes(1)
    const request = runRepoAgent.mock.calls[0][0]
    expect(request.repo).toBe(repo)
    expect(request.task).toMatch(/4 to 8 topics/)
  })

  it('accepts JSON wrapped in prose or a code fence', async () => {
    const runRepoAgent = agentReplying('Here it is:\n```json\n' + map(4) + '\n```')

    expect((await generateKnowledgeMap(repo, { runRepoAgent })).ok).toBe(true)
  })

  it('regenerates with the rule errors when citations are invalid (PRD §6)', async () => {
    const runRepoAgent = agentReplying(map(4, 'src/missing.ts'), map(4))

    const result = await generateKnowledgeMap(repo, { runRepoAgent })

    expect(result.ok).toBe(true)
    expect(runRepoAgent).toHaveBeenCalledTimes(2)
    const retryPrompt = runRepoAgent.mock.calls[1][0].prompt
    expect(retryPrompt).toMatch(/rejected[\s\S]*citation 1: file is not in the repo/)
    // Model output stays out of the trusted user turn (review blocking item).
    expect(retryPrompt).not.toContain('src/missing.ts')
  })

  it('regenerates when the reply is not JSON', async () => {
    const runRepoAgent = agentReplying('Sorry, here are some thoughts.', map(4))

    expect((await generateKnowledgeMap(repo, { runRepoAgent })).ok).toBe(true)
    expect(runRepoAgent.mock.calls[1][0].prompt).toMatch(/not the requested JSON/)
  })

  it(`gives up after ${MAX_ATTEMPTS} attempts`, async () => {
    const runRepoAgent = agentReplying(map(2), map(9), map(4))

    const result = await generateKnowledgeMap(repo, { runRepoAgent })

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/try again/) })
    expect(runRepoAgent).toHaveBeenCalledTimes(MAX_ATTEMPTS)
  })

  it('accepts a citation to the last line, counting a trailing empty line (matches read_file)', async () => {
    const runRepoAgent = agentReplying(map(4, 'src/db.ts:11'))

    expect((await generateKnowledgeMap(repo, { runRepoAgent })).ok).toBe(true)
  })

  it('returns an error instead of throwing when the agent fails', async () => {
    const runRepoAgent = vi.fn().mockRejectedValue(new Error('Claude is unavailable'))

    expect(await generateKnowledgeMap(repo, { runRepoAgent })).toEqual({
      ok: false,
      error: expect.stringMatching(/try again/),
    })
  })

  it('rejects oversized fields from the model', async () => {
    const huge = JSON.stringify({
      topics: Array.from({ length: 4 }, (_, i) => ({
        title: 'T'.repeat(500) + i,
        summary: 'S',
        citations: ['src/auth.ts'],
      })),
    })
    const runRepoAgent = agentReplying(huge, huge)

    expect((await generateKnowledgeMap(repo, { runRepoAgent })).ok).toBe(false)
  })

  it('checks line ranges against the real file lengths', async () => {
    const runRepoAgent = agentReplying(map(4, 'src/db.ts:5-99'), map(4, 'src/db.ts:5-99'))

    expect((await generateKnowledgeMap(repo, { runRepoAgent })).ok).toBe(false)
  })
})
