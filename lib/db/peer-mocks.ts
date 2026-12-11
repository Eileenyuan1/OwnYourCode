import 'server-only'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { PeerMockStore } from '@/lib/services/peer-mock'

/** The Prisma PeerMockStore. Callers check access with lib/rules/peer-mock.ts before writing. */
export function createPeerMockStore(db: PrismaClient): PeerMockStore {
  void db
  throw new Error('not implemented')
}
