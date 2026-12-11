import { isCommitSha, type RepoFile } from '@/lib/rules/repo-import'

/** `commitSha` is the commit HEAD pointed at; `files` is that commit's tree (#27). */
export type FetchRepoTreeResult =
  { ok: true; commitSha: string; files: RepoFile[] } | { ok: false; error: string }

export type FetchRepoTreeOptions = {
  token?: string
  fetch?: typeof fetch
}

const GITHUB_API = 'https://api.github.com'

const ERRORS = {
  notFound: 'Repository not found or is private. Only public repos can be imported.',
  rateLimited: 'GitHub rate limit reached. Please try again later.',
  tooLarge: 'This repository is too large to import.',
  network: 'Could not reach GitHub. Check your connection and try again.',
  unexpected: 'GitHub returned an unexpected response. Please try again.',
} as const

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// Turns the GitHub tree response into kept files, or null if the shape is wrong.
function parseTree(body: unknown): { truncated: boolean; files: RepoFile[] } | null {
  if (!isRecord(body) || !Array.isArray(body.tree)) return null

  const files: RepoFile[] = []
  for (const entry of body.tree) {
    if (!isRecord(entry)) return null
    if (entry.type !== 'blob') continue
    if (typeof entry.path !== 'string' || typeof entry.size !== 'number') return null
    files.push({ path: entry.path, size: entry.size })
  }

  return { truncated: body.truncated === true, files }
}

/** Reads a commit response's SHA, or null if it is missing or not a full SHA. */
function parseCommitSha(body: unknown): string | null {
  if (!isRecord(body) || typeof body.sha !== 'string') return null
  return isCommitSha(body.sha) ? body.sha : null
}

type GetJsonResult = { ok: true; body: unknown } | { ok: false; error: string }

/** One GitHub API GET, with its status codes mapped to the user facing errors. */
async function getJson(
  url: string,
  headers: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<GetJsonResult> {
  let response: Response
  try {
    response = await fetchImpl(url, { headers, cache: 'no-store' })
  } catch {
    return fail(ERRORS.network)
  }

  if (response.status === 404) return fail(ERRORS.notFound)
  if (response.status === 403 || response.status === 429) return fail(ERRORS.rateLimited)
  if (!response.ok) return fail(ERRORS.unexpected)

  try {
    return { ok: true, body: await response.json() }
  } catch {
    return fail(ERRORS.unexpected)
  }
}

/**
 * Lists the files of a public repo's default branch. HEAD is resolved to one commit
 * first and the tree is read at that SHA, so callers can download the same snapshot
 * later even if someone pushes in between (#27).
 */
export async function fetchRepoTree(
  owner: string,
  repo: string,
  options: FetchRepoTreeOptions = {},
): Promise<FetchRepoTreeResult> {
  const fetchImpl = options.fetch ?? fetch
  const base = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ownyourcode',
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const commit = await getJson(`${base}/commits/HEAD`, headers, fetchImpl)
  if (!commit.ok) return commit
  const commitSha = parseCommitSha(commit.body)
  if (!commitSha) return fail(ERRORS.unexpected)

  const treeResponse = await getJson(
    `${base}/git/trees/${commitSha}?recursive=1`,
    headers,
    fetchImpl,
  )
  if (!treeResponse.ok) return treeResponse

  const tree = parseTree(treeResponse.body)
  if (!tree) return fail(ERRORS.unexpected)
  if (tree.truncated) return fail(ERRORS.tooLarge)

  return { ok: true, commitSha, files: tree.files }
}
