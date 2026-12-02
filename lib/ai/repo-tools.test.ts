import { describe, expect, it } from 'vitest'
import {
  MAX_LINE_CHARS,
  MAX_OUTPUT_CHARS,
  MAX_READ_LINES,
  MAX_SEARCH_RESULTS,
  listFiles,
  readFile,
  searchCode,
  type RepoSnapshot,
} from './repo-tools'

const repo: RepoSnapshot = new Map([
  ['README.md', '# Demo\nUses JWT auth.'],
  ['src/auth.ts', 'import jwt from "jwt"\nexport function login() {\n  return jwt.sign()\n}'],
  ['src/db/client.ts', 'export const db = {}'],
  ['src/database.ts', 'export {}'],
])

function output(result: ReturnType<typeof listFiles>): string {
  if (!result.ok) throw new Error(result.error)
  return result.output
}

describe('listFiles', () => {
  it.each(['', '.', '/'])('lists every file from the root for %j', (path) => {
    expect(output(listFiles(repo, path)).split('\n')).toEqual([
      'README.md',
      'src/auth.ts',
      'src/database.ts',
      'src/db/client.ts',
    ])
  })

  it('lists files under a folder, matching whole folder names', () => {
    expect(output(listFiles(repo, 'src/db')).split('\n')).toEqual(['src/db/client.ts'])
    expect(output(listFiles(repo, 'src/db/')).split('\n')).toEqual(['src/db/client.ts'])
  })

  it('errors for a folder with no files', () => {
    expect(listFiles(repo, 'lib')).toEqual({ ok: false, error: expect.stringMatching(/no files/) })
  })

  it('accepts a ./ prefixed folder', () => {
    expect(output(listFiles(repo, './src/db')).split('\n')).toEqual(['src/db/client.ts'])
  })

  it('rejects paths that leave the repo', () => {
    expect(listFiles(repo, '../').ok).toBe(false)
  })
})

describe('readFile', () => {
  it('returns numbered lines', () => {
    expect(output(readFile(repo, 'src/auth.ts'))).toBe(
      [
        '1| import jwt from "jwt"',
        '2| export function login() {',
        '3|   return jwt.sign()',
        '4| }',
      ].join('\n'),
    )
  })

  it('returns a line range', () => {
    expect(output(readFile(repo, 'src/auth.ts', 2, 3))).toBe(
      ['2| export function login() {', '3|   return jwt.sign()'].join('\n'),
    )
  })

  it('errors for a missing file', () => {
    expect(readFile(repo, 'src/nope.ts')).toEqual({
      ok: false,
      error: expect.stringMatching(/not found/),
    })
  })

  it('errors for a range that starts outside the file or is reversed', () => {
    expect(readFile(repo, 'src/auth.ts', 5, 6).ok).toBe(false)
    expect(readFile(repo, 'src/auth.ts', 3, 2).ok).toBe(false)
  })

  it('clamps an end line past the end of the file (review: saves an iteration)', () => {
    expect(output(readFile(repo, 'src/auth.ts', 3, 99))).toBe(
      ['3|   return jwt.sign()', '4| }'].join('\n'),
    )
  })

  it(`cuts lines longer than ${MAX_LINE_CHARS} characters (minified files)`, () => {
    const minified = new Map([['app.min.js', 'x'.repeat(100_000)]])
    const text = output(readFile(minified, 'app.min.js'))

    expect(text.length).toBeLessThan(MAX_LINE_CHARS + 100)
    expect(text).toMatch(/line cut/)
  })

  it(`caps the whole result at ${MAX_OUTPUT_CHARS} characters`, () => {
    const wide = new Map([
      ['wide.ts', Array.from({ length: 400 }, () => 'y'.repeat(250)).join('\n')],
    ])
    const text = output(readFile(wide, 'wide.ts'))

    expect(text.length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS + 200)
    expect(text).toMatch(/truncated/)
  })

  it(`caps output at ${MAX_READ_LINES} lines and says so`, () => {
    const big = new Map([
      ['big.ts', Array.from({ length: 1000 }, (_, i) => `line ${i + 1}`).join('\n')],
    ])
    const lines = output(readFile(big, 'big.ts')).split('\n')

    expect(lines).toHaveLength(MAX_READ_LINES + 1)
    expect(lines.at(-1)).toMatch(/truncated.*read_file.*401/)
  })
})

describe('searchCode', () => {
  it('finds case-insensitive matches with path and line', () => {
    expect(output(searchCode(repo, 'jwt')).split('\n')).toEqual([
      'README.md:2: Uses JWT auth.',
      'src/auth.ts:1: import jwt from "jwt"',
      'src/auth.ts:3:   return jwt.sign()',
    ])
  })

  it('says when nothing matches', () => {
    expect(output(searchCode(repo, 'session'))).toMatch(/no matches/i)
  })

  it('rejects an empty query', () => {
    expect(searchCode(repo, '  ').ok).toBe(false)
  })

  it('cuts long matching lines and caps the whole result', () => {
    const minified = new Map(
      Array.from({ length: 50 }, (_, i) => [`f${i}.js`, `hit${'z'.repeat(10_000)}`] as const),
    )
    const text = output(searchCode(minified, 'hit'))

    expect(text.length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS + 200)
    expect(text).toMatch(/line cut/)
  })

  it(`caps results at ${MAX_SEARCH_RESULTS}`, () => {
    const many = new Map([['a.ts', Array.from({ length: 80 }, () => 'hit').join('\n')]])
    const lines = output(searchCode(many, 'hit')).split('\n')

    expect(lines).toHaveLength(MAX_SEARCH_RESULTS + 1)
    expect(lines.at(-1)).toMatch(/more matches/)
  })
})
