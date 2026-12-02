import { describe, expect, it } from 'vitest'
import {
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

  it('errors for a range outside the file', () => {
    expect(readFile(repo, 'src/auth.ts', 5, 6).ok).toBe(false)
    expect(readFile(repo, 'src/auth.ts', 3, 2).ok).toBe(false)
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

  it(`caps results at ${MAX_SEARCH_RESULTS}`, () => {
    const many = new Map([['a.ts', Array.from({ length: 80 }, () => 'hit').join('\n')]])
    const lines = output(searchCode(many, 'hit')).split('\n')

    expect(lines).toHaveLength(MAX_SEARCH_RESULTS + 1)
    expect(lines.at(-1)).toMatch(/more matches/)
  })
})
