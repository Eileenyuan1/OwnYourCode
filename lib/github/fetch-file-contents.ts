import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import { isRepoRelative } from '@/lib/rules/citations'
import { isCommitSha, MAX_FILE_SIZE } from '@/lib/rules/repo-import'

export type FetchFileContentsResult =
  { ok: true; repo: RepoSnapshot } | { ok: false; error: string }

export type FetchFileContentsOptions = {
  fetch?: typeof fetch
  /** Parallel downloads. */
  concurrency?: number
}

const RAW_GITHUB = 'https://raw.githubusercontent.com'
const TIMEOUT_MS = 10_000

function rawUrl(owner: string, repo: string, commitSha: string, path: string): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  return `${RAW_GITHUB}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${commitSha}/${encodedPath}`
}

/**
 * Downloads the kept files of a public repo as text, at the commit the import read (#27),
 * so a push after the import cannot change what is downloaded.
 * Binary files (with a NUL byte) and files over the §5.1 size limit are left out.
 */
export async function fetchFileContents(
  owner: string,
  repo: string,
  commitSha: string,
  paths: readonly string[],
  options: FetchFileContentsOptions = {},
): Promise<FetchFileContentsResult> {
  // Defense in depth for A10: `.` and `..` survive encodeURIComponent and would change the URL.
  if (![owner, repo].every((s) => isRepoRelative(s) && !s.includes('/'))) {
    return { ok: false, error: 'Invalid repository name.' }
  }
  if (!paths.every(isRepoRelative)) return { ok: false, error: 'Invalid file path.' }
  // Never fall back to HEAD: that would read a different snapshot than the import did.
  if (!isCommitSha(commitSha)) return { ok: false, error: 'Invalid commit.' }

  const fetchImpl = options.fetch ?? fetch
  const concurrency = options.concurrency ?? 8
  const contents = new Map<string, string>()
  const queue = [...paths]
  let error: string | null = null

  async function download(path: string): Promise<string | null> {
    try {
      const response = await fetchImpl(rawUrl(owner, repo, commitSha, path), {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok) {
        error = `Could not download ${path} from GitHub (status ${response.status}).`
        return null
      }
      return await response.text()
    } catch {
      error = `Could not reach GitHub for ${path}. Check your connection and try again.`
      return null
    }
  }

  async function worker() {
    while (queue.length > 0 && error === null) {
      const path = queue.shift()!
      const text = await download(path)
      if (text === null) return
      const tooBig = new TextEncoder().encode(text).length > MAX_FILE_SIZE
      if (!text.includes('\u0000') && !tooBig) contents.set(path, text)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, paths.length) }, worker))
  if (error !== null) return { ok: false, error }
  if (contents.size === 0) return { ok: false, error: 'This repository has no text files to read.' }

  // Keep the original file order (PRD §5.1).
  const ordered = new Map(paths.filter((p) => contents.has(p)).map((p) => [p, contents.get(p)!]))
  return { ok: true, repo: ordered }
}
