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

/**
 * An unfinished request older than this is treated as crashed, not running.
 * Keep it above the pages' `maxDuration` (300 s), so a request the platform kills frees the slot soon after.
 */
export const IN_FLIGHT_STALE_MS = 10 * 60 * 1000

export function checkRateLimit(
  events: RateLimitEvent[],
  policy: RateLimitPolicy,
  now: Date,
): RateLimitDecision {
  const nowMs = now.getTime()

  // A request exactly one window old has left the window.
  const inWindow = events
    .map((event) => event.startedAt.getTime())
    .filter((startedMs) => nowMs - startedMs < policy.windowMs)
  if (inWindow.length >= policy.limit) {
    const oldestMs = Math.min(...inWindow)
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestMs + policy.windowMs - nowMs) / 1000))
    return { allowed: false, reason: 'rate', retryAfterSeconds }
  }

  if (policy.maxConcurrent !== undefined) {
    const running = events.filter(
      (event) =>
        event.finishedAt === null && nowMs - event.startedAt.getTime() < IN_FLIGHT_STALE_MS,
    ).length
    if (running >= policy.maxConcurrent) return { allowed: false, reason: 'concurrent' }
  }

  return { allowed: true }
}

const NOUNS: Record<RateLimitBucket, string> = { import: 'imports', ai: 'AI requests' }

export function rateLimitMessage(
  bucket: RateLimitBucket,
  decision: Exclude<RateLimitDecision, { allowed: true }>,
): string {
  if (decision.reason === 'concurrent') {
    return 'Another AI request is still running. Please wait for it to finish.'
  }
  const minutes = Math.ceil(decision.retryAfterSeconds / 60)
  const unit = minutes === 1 ? 'minute' : 'minutes'
  return `Too many ${NOUNS[bucket]}. Please try again in ${minutes} ${unit}.`
}
