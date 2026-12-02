import { describe, expect, it, vi } from 'vitest'
import { fetchFileContents } from './fetch-file-contents'

function fakeFetch(files: Record<string, string | number>) {
  return vi.fn(async (url: string | URL | Request) => {
    const path = decodeURIComponent(String(url).split('/HEAD/')[1])
    const body = files[path]
    if (typeof body === 'number') return new Response('', { status: body })
    if (body === undefined) return new Response('', { status: 404 })
    return new Response(body)
  })
}

describe('fetchFileContents', () => {
  it('downloads each file from raw.githubusercontent.com in the original order', async () => {
    const fetch = fakeFetch({ 'b.ts': 'B', 'src/a b.ts': 'A' })

    const result = await fetchFileContents('own', 'repo', ['src/a b.ts', 'b.ts'], { fetch })

    expect(result).toEqual({
      ok: true,
      repo: new Map([
        ['src/a b.ts', 'A'],
        ['b.ts', 'B'],
      ]),
    })
    expect(fetch).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/own/repo/HEAD/src/a%20b.ts',
      expect.anything(),
    )
  })

  it('leaves out files that are binary', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok', 'data.bin': 'x\u0000y' })

    const result = await fetchFileContents('o', 'r', ['a.ts', 'data.bin'], { fetch })

    expect(result).toEqual({ ok: true, repo: new Map([['a.ts', 'ok']]) })
  })

  it('fails when GitHub returns an error for a file', async () => {
    const fetch = fakeFetch({ 'a.ts': 'ok', 'b.ts': 500 })

    const result = await fetchFileContents('o', 'r', ['a.ts', 'b.ts'], { fetch })

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/b\.ts.*500/) })
  })

  it('fails when GitHub cannot be reached', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('network'))

    const result = await fetchFileContents('o', 'r', ['a.ts'], { fetch })

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/reach GitHub/) })
  })

  it('returns an empty snapshot for no files', async () => {
    expect(await fetchFileContents('o', 'r', [], { fetch: fakeFetch({}) })).toEqual({
      ok: true,
      repo: new Map(),
    })
  })
})
