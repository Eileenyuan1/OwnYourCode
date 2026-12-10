// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { RateLimitPolicy } from '@/lib/rules/rate-limit'
import { createRateLimitStore } from './rate-limits'
import { createTestDb } from './test-db'

let pg: PGlite
let db: PrismaClient
let store: ReturnType<typeof createRateLimitStore>

const NOW = new Date('2026-12-10T12:00:00Z')
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const POLICY: RateLimitPolicy = { limit: 2, windowMs: HOUR }
const CAPPED: RateLimitPolicy = { limit: 5, windowMs: HOUR, maxConcurrent: 1 }

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs)

beforeAll(async () => {
  const testDb = await createTestDb()
  pg = testDb.pg
  db = testDb.db
  store = createRateLimitStore(() => db)
})

beforeEach(async () => {
  await pg.exec('TRUNCATE "RateLimitEvent"')
})

afterAll(async () => {
  await db.$disconnect()
  await pg.close()
})

describe('createRateLimitStore', () => {
  it('allows requests up to the limit, then refuses with the wait time', async () => {
    expect(await store.acquire('user-1', 'import', POLICY, NOW)).toEqual({
      allowed: true,
      eventId: expect.any(String),
    })
    expect((await store.acquire('user-1', 'import', POLICY, at(MINUTE))).allowed).toBe(true)

    expect(await store.acquire('user-1', 'import', POLICY, at(2 * MINUTE))).toEqual({
      allowed: false,
      reason: 'rate',
      retryAfterSeconds: 58 * 60,
    })
  })

  it('does not record a refused request', async () => {
    await store.acquire('user-1', 'import', POLICY, NOW)
    await store.acquire('user-1', 'import', POLICY, NOW)
    await store.acquire('user-1', 'import', POLICY, NOW)

    expect(await db.rateLimitEvent.count()).toBe(2)
  })

  it('counts each user and each bucket separately', async () => {
    await store.acquire('user-1', 'import', POLICY, NOW)
    await store.acquire('user-1', 'import', POLICY, NOW)

    expect((await store.acquire('user-2', 'import', POLICY, NOW)).allowed).toBe(true)
    expect((await store.acquire('user-1', 'ai', POLICY, NOW)).allowed).toBe(true)
  })

  it('allows again once the window has passed', async () => {
    await store.acquire('user-1', 'import', POLICY, NOW)
    await store.acquire('user-1', 'import', POLICY, NOW)

    expect((await store.acquire('user-1', 'import', POLICY, at(HOUR))).allowed).toBe(true)
  })

  it('refuses a second running request until the first finishes', async () => {
    const first = await store.acquire('user-1', 'ai', CAPPED, NOW)
    expect(await store.acquire('user-1', 'ai', CAPPED, at(1000))).toEqual({
      allowed: false,
      reason: 'concurrent',
    })

    if (!first.allowed) throw new Error('expected the first request to be allowed')
    await store.finish(first.eventId, at(2000))

    expect((await store.acquire('user-1', 'ai', CAPPED, at(3000))).allowed).toBe(true)
  })

  it("deletes the user's events that can no longer affect a decision", async () => {
    await store.acquire('user-1', 'import', POLICY, NOW)
    await store.acquire('user-2', 'import', POLICY, NOW)

    await store.acquire('user-1', 'import', POLICY, at(2 * HOUR))

    const rows = await db.rateLimitEvent.findMany({ select: { userId: true } })
    expect(rows.map((row) => row.userId).sort()).toEqual(['user-1', 'user-2'])
  })
})
