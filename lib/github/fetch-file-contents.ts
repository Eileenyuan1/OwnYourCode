import type { RepoSnapshot } from '@/lib/ai/repo-tools'

export type FetchFileContentsResult =
  { ok: true; repo: RepoSnapshot } | { ok: false; error: string }

export type FetchFileContentsOptions = {
  fetch?: typeof fetch
  /** Parallel downloads. */
  concurrency?: number
}

const RAW_GITHUB = 'https://raw.githubusercontent.com'

function rawUrl(owner: string, repo: string, path: string): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  return `${RAW_GITHUB}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/HEAD/${encodedPath}`
}

/**
 * Downloads the kept files of a public repo (default branch) as text.
 * Files that turn out to be binary (contain a NUL byte) are left out.
 */
export async function fetchFileContents(
  owner: string,
  repo: string,
  paths: readonly string[],
  options: FetchFileContentsOptions = {},
): Promise<FetchFileContentsResult> {
  const fetchImpl = options.fetch ?? fetch
  const concurrency = options.concurrency ?? 8
  const contents = new Map<string, string>()
  const queue = [...paths]
  let error: string | null = null

  async function worker() {
    while (queue.length > 0 && error === null) {
      const path = queue.shift()!
      let response: Response
      try {
        response = await fetchImpl(rawUrl(owner, repo, path), { cache: 'no-store' })
      } catch {
        error = 'Could not reach GitHub. Check your connection and try again.'
        return
      }
      if (!response.ok) {
        error = `Could not download ${path} from GitHub (status ${response.status}).`
        return
      }
      const text = await response.text()
      if (!text.includes('\u0000')) contents.set(path, text)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, paths.length) }, worker))
  if (error !== null) return { ok: false, error }

  // Keep the original file order (PRD §5.1).
  const ordered = new Map(paths.filter((p) => contents.has(p)).map((p) => [p, contents.get(p)!]))
  return { ok: true, repo: ordered }
}
