import { describe, expect, it } from 'vitest'
import {
  checkRateLimit,
  IN_FLIGHT_STALE_MS,
  RATE_LIMITS,
  rateLimitMessage,
  type RateLimitEvent,
  type RateLimitPolicy,
} from './rate-limit'

const NOW = new Date('2026-12-04T12:00:00Z')
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

function ago(ms: number): Date {
  return new Date(NOW.getTime() - ms)
}

/** A finished request that started `ms` before NOW. */
function done(ms: number): RateLimitEvent {
  return { startedAt: ago(ms), finishedAt: ago(ms - 1000) }
}

/** A request that started `ms` before NOW and has not finished. */
function running(ms: number): RateLimitEvent {
  return { startedAt: ago(ms), finishedAt: null }
}

const POLICY: RateLimitPolicy = { limit: 3, windowMs: HOUR }
const CAPPED: RateLimitPolicy = { limit: 3, windowMs: HOUR, maxConcurrent: 1 }

describe('RATE_LIMITS', () => {
  it('allows 10 imports per user per hour with no concurrency cap (team decision)', () => {
    expect(RATE_LIMITS.import).toEqual({ limit: 10, windowMs: HOUR })
  })

  it('allows 20 AI requests per user per hour, one at a time (team decision)', () => {
    expect(RATE_LIMITS.ai).toEqual({ limit: 20, windowMs: HOUR, maxConcurrent: 1 })
  })
})

describe('checkRateLimit: requests per window', () => {
  it('allows the first request', () => {
    expect(checkRateLimit([], POLICY, NOW)).toEqual({ allowed: true })
  })

  it('allows a request while the window holds one less than the limit', () => {
    expect(checkRateLimit([done(1 * MINUTE), done(2 * MINUTE)], POLICY, NOW)).toEqual({
      allowed: true,
    })
  })

  it('rejects a request once the window holds the limit', () => {
    const events = [done(1 * MINUTE), done(2 * MINUTE), done(3 * MINUTE)]
    expect(checkRateLimit(events, POLICY, NOW)).toMatchObject({ allowed: false, reason: 'rate' })
  })

  it('ignores requests older than the window', () => {
    const events = [done(1 * MINUTE), done(2 * MINUTE), done(HOUR + MINUTE)]
    expect(checkRateLimit(events, POLICY, NOW)).toEqual({ allowed: true })
  })

  it('drops a request exactly one window old (team decision)', () => {
    const events = [done(1 * MINUTE), done(2 * MINUTE), done(HOUR)]
    expect(checkRateLimit(events, POLICY, NOW)).toEqual({ allowed: true })
  })

  it('counts a request just inside the window', () => {
    const events = [done(1 * MINUTE), done(2 * MINUTE), done(HOUR - 1)]
    expect(checkRateLimit(events, POLICY, NOW)).toMatchObject({ allowed: false, reason: 'rate' })
  })

  it('counts unfinished requests toward the limit too', () => {
    const events = [running(1 * MINUTE), done(2 * MINUTE), done(3 * MINUTE)]
    expect(checkRateLimit(events, POLICY, NOW)).toMatchObject({ allowed: false, reason: 'rate' })
  })

  it('does not depend on the order of the events', () => {
    const events = [done(40 * MINUTE), done(1 * MINUTE), done(20 * MINUTE)]
    expect(checkRateLimit(events, POLICY, NOW)).toEqual({
      allowed: false,
      reason: 'rate',
      retryAfterSeconds: 20 * 60,
    })
  })

  it('says to retry when the oldest request in the window leaves it', () => {
    const events = [done(1 * MINUTE), done(2 * MINUTE), done(50 * MINUTE)]
    expect(checkRateLimit(events, POLICY, NOW)).toEqual({
      allowed: false,
      reason: 'rate',
      retryAfterSeconds: 10 * 60,
    })
  })

  it('rounds the retry time up to a whole second', () => {
    const events = [done(1 * MINUTE), done(2 * MINUTE), done(HOUR - 1)]
    expect(checkRateLimit(events, POLICY, NOW)).toEqual({
      allowed: false,
      reason: 'rate',
      retryAfterSeconds: 1,
    })
  })
})

describe('checkRateLimit: requests running at once', () => {
  it('rejects a request while another one is running', () => {
    expect(checkRateLimit([running(30 * 1000)], CAPPED, NOW)).toEqual({
      allowed: false,
      reason: 'concurrent',
    })
  })

  it('allows a request once the earlier ones have finished', () => {
    expect(checkRateLimit([done(1 * MINUTE), done(2 * MINUTE)], CAPPED, NOW)).toEqual({
      allowed: true,
    })
  })

  it('treats an unfinished request older than the stale limit as crashed (team decision)', () => {
    expect(checkRateLimit([running(IN_FLIGHT_STALE_MS + 1)], CAPPED, NOW)).toEqual({
      allowed: true,
    })
  })

  it('treats an unfinished request exactly at the stale limit as crashed (team decision)', () => {
    expect(checkRateLimit([running(IN_FLIGHT_STALE_MS)], CAPPED, NOW)).toEqual({ allowed: true })
  })

  it('still blocks just inside the stale limit', () => {
    expect(checkRateLimit([running(IN_FLIGHT_STALE_MS - 1)], CAPPED, NOW)).toEqual({
      allowed: false,
      reason: 'concurrent',
    })
  })

  it('has no concurrency cap when the policy sets none', () => {
    expect(checkRateLimit([running(1000), running(2000)], POLICY, NOW)).toEqual({
      allowed: true,
    })
  })

  it('allows up to maxConcurrent running requests', () => {
    const policy = { ...CAPPED, maxConcurrent: 2 }
    expect(checkRateLimit([running(1000)], policy, NOW)).toEqual({ allowed: true })
    expect(checkRateLimit([running(1000), running(2000)], policy, NOW)).toEqual({
      allowed: false,
      reason: 'concurrent',
    })
  })

  it('reports the rate limit when both limits are hit (team decision)', () => {
    const events = [running(1 * MINUTE), done(2 * MINUTE), done(30 * MINUTE)]
    expect(checkRateLimit(events, CAPPED, NOW)).toEqual({
      allowed: false,
      reason: 'rate',
      retryAfterSeconds: 30 * 60,
    })
  })
})

describe('rateLimitMessage', () => {
  it('tells the user how many minutes to wait for imports', () => {
    expect(
      rateLimitMessage('import', { allowed: false, reason: 'rate', retryAfterSeconds: 600 }),
    ).toBe('Too many imports. Please try again in 10 minutes.')
  })

  it('tells the user how many minutes to wait for AI requests', () => {
    expect(rateLimitMessage('ai', { allowed: false, reason: 'rate', retryAfterSeconds: 600 })).toBe(
      'Too many AI requests. Please try again in 10 minutes.',
    )
  })

  it('rounds partial minutes up', () => {
    expect(rateLimitMessage('ai', { allowed: false, reason: 'rate', retryAfterSeconds: 61 })).toBe(
      'Too many AI requests. Please try again in 2 minutes.',
    )
  })

  it('uses the singular for one minute', () => {
    expect(rateLimitMessage('ai', { allowed: false, reason: 'rate', retryAfterSeconds: 1 })).toBe(
      'Too many AI requests. Please try again in 1 minute.',
    )
  })

  it('asks the user to wait for a running AI request', () => {
    expect(rateLimitMessage('ai', { allowed: false, reason: 'concurrent' })).toBe(
      'Another AI request is still running. Please wait for it to finish.',
    )
  })
})
