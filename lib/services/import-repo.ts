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
  if (existing) return { ok: true, reused: true, repo: existing }

  const tree = await deps.fetchRepoTree(owner, name)
  if (!tree.ok) return { ok: false, error: tree.error }

  const filtered = filterRepoFiles(tree.files)
  if (!filtered.ok) return { ok: false, error: filtered.error }

  const repo = await deps.repos.create(userId, owner, name, filtered.files)
  return { ok: true, reused: false, repo }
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
