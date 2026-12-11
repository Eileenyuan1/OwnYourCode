import { describe, expect, it, vi } from 'vitest'
import { fetchFileContents } from './fetch-file-contents'

const SHA = '0123456789abcdef0123456789abcdef01234567'

function fakeFetch(files: Record<string, string | number>, delays: Record<string, number> = {}) {
  return vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(
    async (url) => {
      const path = decodeURIComponent(String(url).split(`/${SHA}/`)[1])
      if (delays[path]) await new Promise((resolve) => setTimeout(resolve, delays[path]))
      const body = files[path]
      if (typeof body === 'number') return new Response('', { status: body })
      if (body === undefined) return new Response('', { status: 404 })
      return new Response(body)
    },
  )
}

describe('fetchFileContents', () => {
  it('downloads each file at the imported commit, in the original order (#27)', async () => {
    // The first file finishes last, so the order must be restored.
    const fetch = fakeFetch({ 'b.ts': 'B', 'src/a b.ts': 'A' }, { 'src/a b.ts': 10 })

    const result = await fetchFileContents('own', 'repo', SHA, ['src/a b.ts', 'b.ts'], { fetch })

    expect(result).toEqual({
      ok: true,
      repo: new Map([
        ['src/a b.ts', 'A'],
        ['b.ts', 'B'],
      ]),
    })
    expect(fetch).toHaveBeenCalledWith(
      `https://raw.githubusercontent.com/own/repo/${SHA}/src/a%20b.ts`,
      expect.anything(),
    )
  })

  it('leaves out files that are binary', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok', 'data.bin': 'x\u0000y' })

    const result = await fetchFileContents('o', 'r', SHA, ['a.ts', 'data.bin'], { fetch })

    expect(result).toEqual({ ok: true, repo: new Map([['a.ts', 'ok']]) })
  })

  it('fails when GitHub returns an error for a file', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok', 'b.ts': 500 })

    const result = await fetchFileContents('o', 'r', SHA, ['a.ts', 'b.ts'], { fetch })

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/b\.ts.*500/) })
  })

  it('fails when GitHub cannot be reached', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('network'))

    const result = await fetchFileContents('o', 'r', SHA, ['a.ts'], { fetch })

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/reach GitHub/) })
  })

  it('fails when no text files are left after dropping binary ones', async () => {
    const fetch = fakeFetch({ 'a.bin': 'x\u0000y' })

    expect(await fetchFileContents('o', 'r', SHA, ['a.bin'], { fetch })).toEqual({
      ok: false,
      error: expect.stringMatching(/no text files/i),
    })
  })

  it('refuses redirects and sets a timeout on each download (A10)', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok' })

    await fetchFileContents('o', 'r', SHA, ['a.ts'], { fetch })

    const init = fetch.mock.calls[0][1]
    expect(init?.redirect).toBe('error')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it.each([
    ['owner', '..', 'r', 'a.ts'],
    ['repo', 'o', '.', 'a.ts'],
    ['path', 'o', 'r', '../other/a.ts'],
  ])(
    'rejects a %s that is not a plain segment, without fetching',
    async (_label, owner, repo, path) => {
      const fetch = fakeFetch({})

      expect((await fetchFileContents(owner, repo, SHA, [path], { fetch })).ok).toBe(false)
      expect(fetch).not.toHaveBeenCalled()
    },
  )

  it('never downloads from HEAD (#27)', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok' })

    await fetchFileContents('o', 'r', SHA, ['a.ts'], { fetch })

    expect(String(fetch.mock.calls[0][0])).not.toContain('/HEAD/')
  })

  it.each([
    ['empty', ''],
    ['HEAD', 'HEAD'],
    ['a branch name', 'main'],
    ['a path', `${SHA}/../x`],
  ])('rejects a commit SHA that is %s, without fetching (#27)', async (_label, sha) => {
    const fetch = fakeFetch({ 'a.ts': 'ok' })

    expect(await fetchFileContents('o', 'r', sha, ['a.ts'], { fetch })).toEqual({
      ok: false,
      error: expect.any(String),
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('fails cleanly when a response body cannot be read', async () => {
    const broken = new Response('x')
    vi.spyOn(broken, 'text').mockRejectedValue(new TypeError('stream broke'))
    const fetch = vi.fn().mockResolvedValue(broken)

    expect(await fetchFileContents('o', 'r', SHA, ['a.ts'], { fetch })).toEqual({
      ok: false,
      error: expect.stringMatching(/a\.ts/),
    })
  })

  it('stops starting new downloads after the first error', async () => {
    const fetch = fakeFetch({ 'a.ts': 500, 'b.ts': 'B', 'c.ts': 'C' })

    await fetchFileContents('o', 'r', SHA, ['a.ts', 'b.ts', 'c.ts'], { fetch, concurrency: 1 })

    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('skips a file larger than 100 KB (PRD §5.1), even if it grew after the tree fetch', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok', 'big.ts': 'x'.repeat(102_401) })

    expect(await fetchFileContents('o', 'r', SHA, ['a.ts', 'big.ts'], { fetch })).toEqual({
      ok: true,
      repo: new Map([['a.ts', 'ok']]),
    })
  })
})
