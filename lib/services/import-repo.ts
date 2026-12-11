import type { FetchRepoTreeResult } from '@/lib/github/fetch-repo-tree'
import { filterRepoFiles, parseGitHubUrl, type RepoFile } from '@/lib/rules/repo-import'

export type ImportRepoDeps = {
  fetchRepoTree: (owner: string, repo: string) => Promise<FetchRepoTreeResult>
}

/** A repo saved for one user. `owner` and `name` are lowercased. */
export type SavedRepo = {
  id: string
  owner: string
  name: string
  /** The commit the files were read at (#27); empty for repos imported before #27. */
  commitSha: string
  files: RepoFile[]
}

/** Persistence for imported repos. Callers pass `owner` and `name` already lowercased. */
export type RepoStore = {
  findForUser: (userId: string, owner: string, name: string) => Promise<SavedRepo | null>
  create: (
    userId: string,
    owner: string,
    name: string,
    commitSha: string,
    files: RepoFile[],
  ) => Promise<SavedRepo>
  /**
   * Pins a repo saved before #27 (empty SHA) to `commitSha` with a new file list.
   * A repo that already has a SHA is returned unchanged.
   */
  refresh: (
    userId: string,
    repoId: string,
    commitSha: string,
    files: RepoFile[],
  ) => Promise<SavedRepo>
}

export type ImportRepoForUserDeps = ImportRepoDeps & { repos: RepoStore }

export type ImportRepoForUserResult =
  { ok: true; reused: boolean; repo: SavedRepo } | { ok: false; error: string }

/** Imports a repo for one user, or reuses the one they already saved (#10). */
export async function importRepoForUser(
  userId: string,
  url: string,
  deps: ImportRepoForUserDeps,
): Promise<ImportRepoForUserResult> {
  const parsed = parseGitHubUrl(url)
  if (!parsed.ok) return { ok: false, error: parsed.error }

  // GitHub owner and repo names are case insensitive, so the saved key is lowercased.
  const owner = parsed.owner.toLowerCase()
  const name = parsed.repo.toLowerCase()

  const existing = await deps.repos.findForUser(userId, owner, name)
  if (existing?.commitSha) return { ok: true, reused: true, repo: existing }

  const snapshot = await fetchSnapshot(owner, name, deps)
  if (!snapshot.ok) return snapshot

  if (existing) {
    // #27: saved before imports were pinned; pin this record instead of making a new one.
    const repo = await deps.repos.refresh(userId, existing.id, snapshot.commitSha, snapshot.files)
    return { ok: true, reused: true, repo }
  }

  const repo = await deps.repos.create(userId, owner, name, snapshot.commitSha, snapshot.files)
  return { ok: true, reused: false, repo }
}

type SnapshotResult =
  { ok: true; commitSha: string; files: RepoFile[] } | { ok: false; error: string }

/** Fetches the tree at one commit and applies the §5.1 filter and size rules. */
async function fetchSnapshot(
  owner: string,
  repo: string,
  deps: ImportRepoDeps,
): Promise<SnapshotResult> {
  const tree = await deps.fetchRepoTree(owner, repo)
  if (!tree.ok) return { ok: false, error: tree.error }

  const kept = filterRepoFiles(tree.files)
  if (!kept.ok) return kept
  return { ok: true, commitSha: tree.commitSha, files: kept.files }
}
