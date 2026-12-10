import {
  RATE_LIMITS,
  rateLimitMessage,
  type RateLimitBucket,
  type RateLimitDecision,
  type RateLimitPolicy,
} from '@/lib/rules/rate-limit'

export type RateLimitStore = {
  /** Checks the policy against the user's recent requests and, if allowed, records this one. */
  acquire: (
    userId: string,
    bucket: RateLimitBucket,
    policy: RateLimitPolicy,
    now: Date,
  ) => Promise<{ allowed: true; eventId: string } | Exclude<RateLimitDecision, { allowed: true }>>
  /** Marks a recorded request finished, so it no longer counts as running. */
  finish: (eventId: string, now: Date) => Promise<void>
}

export type RateLimitedResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Runs `run` only if the user is under the bucket's limit (PRD §6, docs/security.md). */
export async function withRateLimit<T>(
  userId: string,
  bucket: RateLimitBucket,
  store: RateLimitStore,
  run: () => Promise<T>,
  clock: () => Date = () => new Date(),
): Promise<RateLimitedResult<T>> {
  const decision = await store.acquire(userId, bucket, RATE_LIMITS[bucket], clock())
  if (!decision.allowed) return { ok: false, error: rateLimitMessage(bucket, decision) }

  try {
    return { ok: true, value: await run() }
  } finally {
    await store.finish(decision.eventId, clock())
  }
}
