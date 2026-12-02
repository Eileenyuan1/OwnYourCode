import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/lib/generated/prisma/client'

// One client per server instance, kept on globalThis so dev hot reload does not open new pools.
const cache = globalThis as typeof globalThis & { ownYourCodeDb?: PrismaClient }

/** The Prisma client, created on first use so builds and E2E never need DATABASE_URL. */
export function getDb(): PrismaClient {
  if (cache.ownYourCodeDb) return cache.ownYourCodeDb

  const connectionString = process.env.DATABASE_URL
  // A05: name the missing variable, never echo a connection string.
  if (!connectionString) throw new Error('DATABASE_URL is not set.')

  cache.ownYourCodeDb = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  return cache.ownYourCodeDb
}
