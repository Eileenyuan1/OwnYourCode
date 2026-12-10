import { describe, expect, it, vi } from 'vitest'
import { RATE_LIMITS } from '@/lib/rules/rate-limit'
import { withRateLimit, type RateLimitStore } from './rate-limit'

const NOW = new Date('2026-12-10T12:00:00Z')

function fakeStore(decision: Awaited<ReturnType<RateLimitStore['acquire']>>) {
  return {
    acquire: vi.fn<RateLimitStore['acquire']>(async () => decision),
    finish: vi.fn<RateLimitStore['finish']>(async () => {}),
  }
}

describe('withRateLimit', () => {
  it('records the request under the bucket policy, runs it, and marks it finished', async () => {
    const store = fakeStore({ allowed: true, eventId: 'event-1' })
    const run = vi.fn(async () => 'value')

    const result = await withRateLimit('user-1', 'ai', store, run, () => NOW)

    expect(result).toEqual({ ok: true, value: 'value' })
    expect(store.acquire).toHaveBeenCalledWith('user-1', 'ai', RATE_LIMITS.ai, NOW)
    expect(store.finish).toHaveBeenCalledWith('event-1', NOW)
    expect(store.acquire.mock.invocationCallOrder[0]).toBeLessThan(run.mock.invocationCallOrder[0])
  })

  it('returns a friendly error and never runs the request when over the limit', async () => {
    const store = fakeStore({ allowed: false, reason: 'rate', retryAfterSeconds: 120 })
    const run = vi.fn(async () => 'value')

    const result = await withRateLimit('user-1', 'import', store, run, () => NOW)

    expect(result).toEqual({ ok: false, error: 'Too many imports. Please try again in 2 minutes.' })
    expect(run).not.toHaveBeenCalled()
    expect(store.finish).not.toHaveBeenCalled()
  })

  it('explains a request that is still running', async () => {
    const store = fakeStore({ allowed: false, reason: 'concurrent' })

    const result = await withRateLimit(
      'user-1',
      'ai',
      store,
      async () => 1,
      () => NOW,
    )

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/still running/) })
  })

  it('marks the request finished even when it throws, and rethrows', async () => {
    const store = fakeStore({ allowed: true, eventId: 'event-1' })

    await expect(
      withRateLimit('user-1', 'ai', store, async () => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(store.finish).toHaveBeenCalledWith('event-1', expect.any(Date))
  })
})
