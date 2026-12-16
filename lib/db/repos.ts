import 'server-only'
import { Prisma, type PrismaClient } from '@/lib/generated/prisma/client'
import type { RepoFile } from '@/lib/rules/repo-import'
import type { RepoStore, SavedRepo } from '@/lib/services/import-repo'

/** The Prisma RepoStore, plus the A01 lookup that future repo routes use. */
export type DbRepoStore = RepoStore & {
  /** The repo if it belongs to this user, otherwise null, so another user's repo looks missing. */
  getByIdForUser: (userId: string, repoId: string) => Promise<SavedRepo | null>
  /** This user's repos for the home page, newest import first. */
  listForUser: (userId: string) => Promise<RepoSummary[]>
}

export type RepoSummary = { id: string; owner: string; name: string; fileCount: number }

// Never selects file content: it can be large and the import page does not need it.
const savedRepoSelect = {
  id: true,
  owner: true,
  name: true,
  commitSha: true,
  files: { orderBy: { position: 'asc' }, select: { path: true, size: true } },
} satisfies Prisma.RepoSelect

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

export function createRepoStore(db: PrismaClient): DbRepoStore {
  async function findForUser(userId: string, owner: string, name: string) {
    return db.repo.findUnique({
      where: { userId_owner_name: { userId, owner, name } },
      select: savedRepoSelect,
    })
  }

  async function create(
    userId: string,
    owner: string,
    name: string,
    commitSha: string,
    files: RepoFile[],
  ) {
    try {
      // One nested write, so the repo and its files are saved together or not at all.
      return await db.repo.create({
        data: {
          userId,
          owner,
          name,
          commitSha,
          files: {
            createMany: {
              data: files.map(({ path, size }, position) => ({ path, size, position })),
            },
          },
        },
        select: savedRepoSelect,
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      // Another request saved the same repo first (double submit); reuse that record.
      const existing = await findForUser(userId, owner, name)
      if (!existing) throw error
      return existing
    }
  }

  async function getByIdForUser(userId: string, repoId: string) {
    return db.repo.findFirst({ where: { id: repoId, userId }, select: savedRepoSelect })
  }

  async function refresh(
    userId: string,
    repoId: string,
    commitSha: string,
    files: RepoFile[],
  ): Promise<SavedRepo> {
    return db.$transaction(async (tx) => {
      // A01: only this user's row, and only while unpinned, so a concurrent refresh is a no-op.
      const pinned = await tx.repo.updateMany({
        where: { id: repoId, userId, commitSha: '' },
        data: { commitSha },
      })
      if (pinned.count === 1) {
        // The old files, their text, and the map came from an unpinned snapshot.
        await tx.knowledgeTopic.deleteMany({ where: { repoId } })
        await tx.repoFile.deleteMany({ where: { repoId } })
        await tx.repoFile.createMany({
          data: files.map(({ path, size }, position) => ({ repoId, path, size, position })),
        })
      }
      const repo = await tx.repo.findFirst({
        where: { id: repoId, userId },
        select: savedRepoSelect,
      })
      if (!repo) throw new Error('Repo not found.')
      return repo
    })
  }

  async function listForUser(userId: string): Promise<RepoSummary[]> {
    // A01: only this user's rows. Counts files in SQL, so no paths or content are loaded.
    const rows = await db.repo.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: { id: true, owner: true, name: true, _count: { select: { files: true } } },
    })
    return rows.map(({ _count, ...repo }) => ({ ...repo, fileCount: _count.files }))
  }

  return { findForUser, create, refresh, getByIdForUser, listForUser }
}

/**
 * A store that asks for its client on first use, so a request that fails
 * validation (a bad URL, a signed out user) never needs the database.
 */
export function lazyRepoStore(getClient: () => PrismaClient): DbRepoStore {
  let store: DbRepoStore | undefined
  const get = () => (store ??= createRepoStore(getClient()))
  return {
    findForUser: (...args) => get().findForUser(...args),
    create: (...args) => get().create(...args),
    refresh: (...args) => get().refresh(...args),
    getByIdForUser: (...args) => get().getByIdForUser(...args),
    listForUser: (...args) => get().listForUser(...args),
  }
}
