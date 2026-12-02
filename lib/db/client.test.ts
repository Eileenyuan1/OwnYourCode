// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import { getDb } from './client'

const cache = globalThis as typeof globalThis & { ownYourCodeDb?: PrismaClient }

describe('getDb', () => {
  beforeEach(() => {
    delete cache.ownYourCodeDb
  })

  afterEach(async () => {
    await cache.ownYourCodeDb?.$disconnect()
    delete cache.ownYourCodeDb
    vi.unstubAllEnvs()
  })

  it('throws a clear error when DATABASE_URL is not set', () => {
    vi.stubEnv('DATABASE_URL', '')

    expect(() => getDb()).toThrow('DATABASE_URL is not set.')
  })

  it('creates one client and reuses it, without connecting yet', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://test@localhost:5432/unused')

    const first = getDb()

    // Compare as booleans: Vitest cannot format Prisma's client proxy in a failure message,
    // and the proxy is not an `instanceof PrismaClient`.
    expect(typeof first.$disconnect).toBe('function')
    expect(getDb() === first).toBe(true)
  })
})
