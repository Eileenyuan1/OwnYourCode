import 'server-only'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { RepoStore, SavedRepo } from '@/lib/services/import-repo'

/** The Prisma RepoStore, plus the A01 lookup that future repo routes use. */
export type DbRepoStore = RepoStore & {
  /** The repo if it belongs to this user, otherwise null, so another user's repo looks missing. */
  getByIdForUser: (userId: string, repoId: string) => Promise<SavedRepo | null>
}

export function createRepoStore(_db: PrismaClient): DbRepoStore {
  const notImplemented = async (): Promise<never> => {
    throw new Error('not implemented')
  }
  return { findForUser: notImplemented, create: notImplemented, getByIdForUser: notImplemented }
}
