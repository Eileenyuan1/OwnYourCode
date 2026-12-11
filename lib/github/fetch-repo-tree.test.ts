// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { fetchRepoTree } from './fetch-repo-tree'

const SHA = '0123456789abcdef0123456789abcdef01234567'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Answers the commit lookup with `commit` and every other request with `tree`. */
function githubFetch(
  tree: Response | (() => Response),
  commit: Response | (() => Response) = () => jsonResponse({ sha: SHA }),
) {
  const respond = (r: Response | (() => Response)) => (typeof r === 'function' ? r() : r)
  return vi.fn<typeof fetch>(async (url) =>
    String(url).includes('/commits/') ? respond(commit) : respond(tree),
  )
}

/** The fake for tests that only care about the tree response. */
function fakeFetch(response: Response) {
  return githubFetch(response)
}

function requestOf(fetchMock: ReturnType<typeof fakeFetch>, index = 0) {
  const [url, init] = fetchMock.mock.calls[index]
  return { url: String(url), headers: new Headers(init?.headers), init }
}

describe('fetchRepoTree', () => {
  describe('request', () => {
    it('resolves HEAD to one commit, then reads the tree at that SHA (#27)', async () => {
      const fetchMock = fakeFetch(jsonResponse({ tree: [], truncated: false }))
      await fetchRepoTree('vercel', 'next.js', { fetch: fetchMock })

      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(requestOf(fetchMock, 0).url).toBe(
        'https://api.github.com/repos/vercel/next.js/commits/HEAD',
      )
      expect(requestOf(fetchMock, 1).url).toBe(
        `https://api.github.com/repos/vercel/next.js/git/trees/${SHA}?recursive=1`,
      )
    })

    it('URL encodes the owner and repo in both requests', async () => {
      const fetchMock = fakeFetch(jsonResponse({ tree: [], truncated: false }))
      await fetchRepoTree('a b', 'c/d', { fetch: fetchMock })

      expect(requestOf(fetchMock, 0).url).toBe(
        'https://api.github.com/repos/a%20b/c%2Fd/commits/HEAD',
      )
      expect(requestOf(fetchMock, 1).url).toBe(
        `https://api.github.com/repos/a%20b/c%2Fd/git/trees/${SHA}?recursive=1`,
      )
    })

    it.each([0, 1])(
      'sends the GitHub API headers and disables caching on request %i',
      async (index) => {
        const fetchMock = fakeFetch(jsonResponse({ tree: [], truncated: false }))
        await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

        const { headers, init } = requestOf(fetchMock, index)
        expect(headers.get('Accept')).toBe('application/vnd.github+json')
        expect(headers.get('X-GitHub-Api-Version')).toBe('2022-11-28')
        expect(headers.get('User-Agent')).toBe('ownyourcode')
        expect(init?.cache).toBe('no-store')
      },
    )

    it('sends a bearer token on both requests when one is given', async () => {
      const fetchMock = fakeFetch(jsonResponse({ tree: [], truncated: false }))
      await fetchRepoTree('owner', 'repo', { fetch: fetchMock, token: 'abc123' })

      expect(requestOf(fetchMock, 0).headers.get('Authorization')).toBe('Bearer abc123')
      expect(requestOf(fetchMock, 1).headers.get('Authorization')).toBe('Bearer abc123')
    })

    it('sends no Authorization header without a token', async () => {
      const fetchMock = fakeFetch(jsonResponse({ tree: [], truncated: false }))
      await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(requestOf(fetchMock, 0).headers.has('Authorization')).toBe(false)
      expect(requestOf(fetchMock, 1).headers.has('Authorization')).toBe(false)
    })
  })

  describe('success', () => {
    it('maps blobs to files in GitHub order and drops folders and submodules', async () => {
      const fetchMock = fakeFetch(
        jsonResponse({
          truncated: false,
          tree: [
            { path: 'README.md', type: 'blob', size: 120, sha: 'a', mode: '100644' },
            { path: 'src', type: 'tree', sha: 'b', mode: '040000' },
            { path: 'src/index.ts', type: 'blob', size: 2048, sha: 'c', mode: '100644' },
            { path: 'vendor/lib', type: 'commit', sha: 'd', mode: '160000' },
            { path: 'src/app.ts', type: 'blob', size: 0, sha: 'e', mode: '100644' },
          ],
        }),
      )

      expect(await fetchRepoTree('owner', 'repo', { fetch: fetchMock })).toEqual({
        ok: true,
        commitSha: SHA,
        files: [
          { path: 'README.md', size: 120 },
          { path: 'src/index.ts', size: 2048 },
          { path: 'src/app.ts', size: 0 },
        ],
      })
    })

    it('returns an empty list for an empty tree', async () => {
      const fetchMock = fakeFetch(jsonResponse({ tree: [], truncated: false }))

      expect(await fetchRepoTree('owner', 'repo', { fetch: fetchMock })).toEqual({
        ok: true,
        commitSha: SHA,
        files: [],
      })
    })
  })

  describe('errors', () => {
    it('rejects a truncated tree as too large', async () => {
      const fetchMock = fakeFetch(
        jsonResponse({ truncated: true, tree: [{ path: 'a.ts', type: 'blob', size: 1 }] }),
      )
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/too large/i)
    })

    it('explains a 404 as not found or private', async () => {
      const fetchMock = fakeFetch(jsonResponse({ message: 'Not Found' }, 404))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/not found or (is )?private/i)
    })

    it.each([403, 429])('explains a %i as the rate limit', async (status) => {
      const fetchMock = fakeFetch(jsonResponse({ message: 'rate limit' }, status))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/rate limit/i)
    })

    it.each([409, 500, 502])('returns a generic GitHub error for a %i', async (status) => {
      const fetchMock = fakeFetch(jsonResponse({ message: 'nope' }, status))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/GitHub/)
    })

    it('returns a network error when the tree fetch throws', async () => {
      const fetchMock = githubFetch(() => {
        throw new TypeError('fetch failed')
      })
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/could not reach GitHub/i)
    })

    it('returns a generic GitHub error for a body that is not JSON', async () => {
      const fetchMock = fakeFetch(new Response('<html>oops</html>', { status: 200 }))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/GitHub/)
    })

    it.each([
      ['no tree field', { truncated: false }],
      ['tree is not an array', { tree: 'x', truncated: false }],
      ['blob without a size', { tree: [{ path: 'a.ts', type: 'blob' }] }],
      ['blob without a path', { tree: [{ type: 'blob', size: 1 }] }],
    ])('returns a generic GitHub error when the body has %s', async (_label, body) => {
      const fetchMock = fakeFetch(jsonResponse(body))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/GitHub/)
    })
  })

  describe('commit lookup errors (#27)', () => {
    it('explains a 404 as not found or private and never reads a tree', async () => {
      const fetchMock = githubFetch(jsonResponse({ tree: [] }), jsonResponse({}, 404))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/not found or (is )?private/i)
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    it.each([403, 429])('explains a %i as the rate limit', async (status) => {
      const fetchMock = githubFetch(jsonResponse({ tree: [] }), jsonResponse({}, status))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/rate limit/i)
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    it('returns a generic GitHub error for an empty repo (409)', async () => {
      const fetchMock = githubFetch(jsonResponse({ tree: [] }), jsonResponse({}, 409))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/GitHub/)
    })

    it('returns a network error when the commit lookup throws', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/could not reach GitHub/i)
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    it.each([
      ['no sha', {}],
      ['a sha that is not a string', { sha: 42 }],
      ['a short sha', { sha: 'abc123' }],
      ['a sha with a path in it', { sha: `${SHA}/../x` }],
    ])('rejects a commit body with %s and never reads a tree', async (_label, body) => {
      const fetchMock = githubFetch(jsonResponse({ tree: [] }), jsonResponse(body))
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/GitHub/)
      expect(fetchMock).toHaveBeenCalledOnce()
    })

    it('returns a generic GitHub error for a commit body that is not JSON', async () => {
      const fetchMock = githubFetch(
        jsonResponse({ tree: [] }),
        new Response('<html>oops</html>', { status: 200 }),
      )
      const result = await fetchRepoTree('owner', 'repo', { fetch: fetchMock })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/GitHub/)
    })
  })
})
