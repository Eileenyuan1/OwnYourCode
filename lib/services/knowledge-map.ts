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
    paths: readonly string[],
  ) => Promise<FetchFileContentsResult>
  generate: (repo: RepoSnapshot) => Promise<GenerateKnowledgeMapResult>
}

export type KnowledgeMapView =
  { ok: true; repo: SavedRepo; topics: KnowledgeTopic[] | null } | { ok: false; error: string }

export type CreateKnowledgeMapResult =
  { ok: true; topics: KnowledgeTopic[] } | { ok: false; error: string }

/** The repo and its saved map, if the repo belongs to this user (A01). Never calls Claude. */
export async function getKnowledgeMap(
  _userId: string,
  _repoId: string,
  _deps: Pick<KnowledgeMapDeps, 'repos' | 'maps'>,
): Promise<KnowledgeMapView> {
  throw new Error('not implemented')
}

/** PRD F3: generates the map once per repo and reuses the saved one afterwards. */
export async function createKnowledgeMap(
  _userId: string,
  _repoId: string,
  _deps: KnowledgeMapDeps,
): Promise<CreateKnowledgeMapResult> {
  throw new Error('not implemented')
}
