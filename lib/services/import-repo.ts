import type { FetchRepoTreeResult } from '@/lib/github/fetch-repo-tree'
import { filterRepoFiles, parseGitHubUrl, type RepoFile } from '@/lib/rules/repo-import'

export type ImportRepoDeps = {
  fetchRepoTree: (owner: string, repo: string) => Promise<FetchRepoTreeResult>
}

export type ImportRepoResult =
  { ok: true; owner: string; repo: string; files: RepoFile[] } | { ok: false; error: string }

/** A repo saved for one user. `owner` and `name` are lowercased. */
export type SavedRepo = { id: string; owner: string; name: string; files: RepoFile[] }

/** Persistence for imported repos. Callers pass `owner` and `name` already lowercased. */
export type RepoStore = {
  findForUser: (userId: string, owner: string, name: string) => Promise<SavedRepo | null>
  create: (userId: string, owner: string, name: string, files: RepoFile[]) => Promise<SavedRepo>
}

export type ImportRepoForUserDeps = ImportRepoDeps & { repos: RepoStore }

export type ImportRepoForUserResult =
  { ok: true; reused: boolean; repo: SavedRepo } | { ok: false; error: string }

/** Imports a repo for one user, or reuses the one they already saved (#10). */
export async function importRepoForUser(
  _userId: string,
  _url: string,
  _deps: ImportRepoForUserDeps,
): Promise<ImportRepoForUserResult> {
  throw new Error('not implemented')
}

export async function importRepo(url: string, deps: ImportRepoDeps): Promise<ImportRepoResult> {
  const parsed = parseGitHubUrl(url)
  if (!parsed.ok) return { ok: false, error: parsed.error }

  const tree = await deps.fetchRepoTree(parsed.owner, parsed.repo)
  if (!tree.ok) return { ok: false, error: tree.error }

  const filtered = filterRepoFiles(tree.files)
  if (!filtered.ok) return { ok: false, error: filtered.error }

  return { ok: true, owner: parsed.owner, repo: parsed.repo, files: filtered.files }
}
