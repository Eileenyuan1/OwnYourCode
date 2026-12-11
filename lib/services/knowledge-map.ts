import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { FetchFileContentsResult } from '@/lib/github/fetch-file-contents'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import type { GenerateKnowledgeMapResult } from './generate-knowledge-map'
import type { SavedRepo } from './import-repo'

/** Saved knowledge maps and the file text they are generated from. */
export type KnowledgeMapStore = {
  /** The saved topics in order, or null if this repo has no map yet. */
  findTopics: (repoId: string) => Promise<KnowledgeTopic[] | null>
  /** Saves the map; if another request saved one first, returns that one. */
  saveTopics: (repoId: string, topics: KnowledgeTopic[]) => Promise<KnowledgeTopic[]>
  /** Saved file text (files without text are left out). */
  getFileContents: (repoId: string) => Promise<RepoSnapshot>
  saveFileContents: (repoId: string, contents: RepoSnapshot) => Promise<void>
}

export type KnowledgeMapDeps = {
  repos: { getByIdForUser: (userId: string, repoId: string) => Promise<SavedRepo | null> }
  maps: KnowledgeMapStore
  fetchFileContents: (
    owner: string,
    name: string,
    commitSha: string,
    paths: readonly string[],
  ) => Promise<FetchFileContentsResult>
  generate: (repo: RepoSnapshot) => Promise<GenerateKnowledgeMapResult>
}

/** `notFound` marks an unknown or another user's repo, so callers can log the denial (A09). */
export type KnowledgeMapFailure = { ok: false; error: string; notFound?: true }

export type KnowledgeMapView =
  { ok: true; repo: SavedRepo; topics: KnowledgeTopic[] | null } | KnowledgeMapFailure

export type CreateKnowledgeMapResult = { ok: true; topics: KnowledgeTopic[] } | KnowledgeMapFailure

const NOT_FOUND: KnowledgeMapFailure = { ok: false, error: 'Repo not found.', notFound: true }

const NOT_PINNED: KnowledgeMapFailure = {
  ok: false,
  error: 'This repo was imported before imports were pinned to a commit. Please import it again.',
}

/** The repo and its saved map, if the repo belongs to this user (A01). Never calls Claude. */
export async function getKnowledgeMap(
  userId: string,
  repoId: string,
  deps: Pick<KnowledgeMapDeps, 'repos' | 'maps'>,
): Promise<KnowledgeMapView> {
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return NOT_FOUND
  return { ok: true, repo, topics: await deps.maps.findTopics(repo.id) }
}

/** PRD F3: generates the map once per repo and reuses the saved one afterwards. */
export async function createKnowledgeMap(
  userId: string,
  repoId: string,
  deps: KnowledgeMapDeps,
): Promise<CreateKnowledgeMapResult> {
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return NOT_FOUND

  const saved = await deps.maps.findTopics(repo.id)
  if (saved) return { ok: true, topics: saved }

  let contents = await deps.maps.getFileContents(repo.id)
  if (contents.size === 0) {
    // #27: download only the commit the import read; never fall back to HEAD.
    if (!repo.commitSha) return NOT_PINNED
    const paths = repo.files.map((file) => file.path)
    const download = await deps.fetchFileContents(repo.owner, repo.name, repo.commitSha, paths)
    if (!download.ok) return download
    contents = download.repo
    await deps.maps.saveFileContents(repo.id, contents)
  }

  const generated = await deps.generate(contents)
  if (!generated.ok) return generated
  return { ok: true, topics: await deps.maps.saveTopics(repo.id, generated.topics) }
}
