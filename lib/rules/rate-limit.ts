export type RateLimitBucket = 'import' | 'ai'

export type RateLimitPolicy = {
  /** Requests allowed per user in one sliding window. */
  limit: number
  windowMs: number
  /** Requests one user may have running at once; no cap when absent. */
  maxConcurrent?: number
}

/** One recorded request; `finishedAt` is null while it is still running. */
export type RateLimitEvent = { startedAt: Date; finishedAt: Date | null }

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; reason: 'rate'; retryAfterSeconds: number }
  | { allowed: false; reason: 'concurrent' }

const HOUR_MS = 60 * 60 * 1000

export const RATE_LIMITS: Record<RateLimitBucket, RateLimitPolicy> = {
  import: { limit: 10, windowMs: HOUR_MS },
  ai: { limit: 20, windowMs: HOUR_MS, maxConcurrent: 1 },
}

/** An unfinished request older than this is treated as crashed, not running. */
export const IN_FLIGHT_STALE_MS = 10 * 60 * 1000

export function checkRateLimit(
  _events: RateLimitEvent[],
  _policy: RateLimitPolicy,
  _now: Date,
): RateLimitDecision {
  throw new Error('not implemented')
}

export function rateLimitMessage(
  _bucket: RateLimitBucket,
  _decision: Exclude<RateLimitDecision, { allowed: true }>,
): string {
  throw new Error('not implemented')
}
