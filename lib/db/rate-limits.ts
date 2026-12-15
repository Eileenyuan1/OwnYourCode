import 'server-only'
import { Prisma, type PrismaClient } from '@/lib/generated/prisma/client'
import { checkRateLimit, IN_FLIGHT_STALE_MS } from '@/lib/rules/rate-limit'
import type { RateLimitStore } from '@/lib/services/rate-limit'

const MAX_ATTEMPTS = 3

/**
 * A lost Serializable conflict (Postgres 40001 or 40P01). Prisma reports it as P2034, except at
 * COMMIT through the pg driver adapter, which throws a DriverAdapterError whose cause has the
 * kind TransactionWriteConflict. Two users' requests at once can hit either.
 */
function isSerializationFailure(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code === 'P2034'
  if (!(error instanceof Error) || error.name !== 'DriverAdapterError') return false
  const cause: unknown = error.cause
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { kind?: unknown }).kind === 'TransactionWriteConflict'
  )
}

/** The Prisma RateLimitStore. Takes a getter so callers that fail validation never open the database. */
export function createRateLimitStore(getClient: () => PrismaClient): RateLimitStore {
  async function acquire(...[userId, bucket, policy, now]: Parameters<RateLimitStore['acquire']>) {
    // Events older than both the window and the stale running cutoff can no longer matter.
    const since = new Date(now.getTime() - Math.max(policy.windowMs, IN_FLIGHT_STALE_MS))

    // Serializable, so two requests at once cannot both pass the check (#26 review comment).
    for (let attempt = 1; ; attempt++) {
      try {
        return await getClient().$transaction(
          async (tx) => {
            await tx.rateLimitEvent.deleteMany({
              where: { userId, bucket, startedAt: { lt: since } },
            })
            const events = await tx.rateLimitEvent.findMany({
              where: { userId, bucket },
              select: { startedAt: true, finishedAt: true },
            })
            const decision = checkRateLimit(events, policy, now)
            if (!decision.allowed) return decision

            const event = await tx.rateLimitEvent.create({
              data: { userId, bucket, startedAt: now },
              select: { id: true },
            })
            return { allowed: true as const, eventId: event.id }
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        )
      } catch (error) {
        if (!isSerializationFailure(error) || attempt >= MAX_ATTEMPTS) throw error
      }
    }
  }

  async function finish(eventId: string, now: Date) {
    await getClient().rateLimitEvent.updateMany({
      where: { id: eventId },
      data: { finishedAt: now },
    })
  }

  return { acquire, finish }
}
