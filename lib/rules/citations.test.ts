import { describe, expect, it } from 'vitest'
import { checkCitations, formatCitation, parseCitation } from './citations'

describe('parseCitation', () => {
  it.each([
    ['src/lib/auth.ts', { path: 'src/lib/auth.ts' }],
    ['src/lib/auth.ts:20-35', { path: 'src/lib/auth.ts', startLine: 20, endLine: 35 }],
    ['src/lib/auth.ts:7', { path: 'src/lib/auth.ts', startLine: 7, endLine: 7 }],
    ['  README.md  ', { path: 'README.md' }],
  ])('parses %j', (text, expected) => {
    expect(parseCitation(text)).toEqual(expected)
  })

  it.each([
    '',
    '   ',
    'src/a.ts:',
    'src/a.ts:0',
    'src/a.ts:10-5',
    'src/a.ts:a-b',
    'src/a.ts:1-2-3',
    '/abs/path.ts',
    '../outside.ts',
    'src/../secret.ts',
    'src\\win.ts',
    'C:/win.ts',
    'src//double.ts',
    './src/a.ts',
    'src/\u0000.ts',
  ])('rejects %j', (text) => {
    expect(parseCitation(text)).toBeNull()
  })
})

describe('checkCitations', () => {
  const files = new Map([
    ['src/auth.ts', 40],
    ['README.md', 10],
  ])

  it('keeps citations to existing files and lines', () => {
    const result = checkCitations(['src/auth.ts:20-35', 'README.md'], files)

    expect(result.valid).toEqual([
      { path: 'src/auth.ts', startLine: 20, endLine: 35 },
      { path: 'README.md' },
    ])
    expect(result.invalid).toEqual([])
  })

  it('flags a file that is not in the repo', () => {
    const result = checkCitations(['src/missing.ts'], files)

    expect(result.valid).toEqual([])
    expect(result.invalid).toEqual([
      { citation: 'src/missing.ts', reason: expect.stringMatching(/not in the repo/) },
    ])
  })

  it('flags a line range past the end of the file', () => {
    const result = checkCitations(['src/auth.ts:30-41'], files)

    expect(result.invalid).toEqual([
      { citation: 'src/auth.ts:30-41', reason: expect.stringMatching(/40 lines/) },
    ])
  })

  it('accepts a range ending on the last line', () => {
    expect(checkCitations(['src/auth.ts:40'], files).invalid).toEqual([])
  })

  it('flags malformed citations', () => {
    const result = checkCitations(['src/auth.ts:9-1'], files)

    expect(result.invalid).toEqual([
      { citation: 'src/auth.ts:9-1', reason: expect.stringMatching(/malformed/) },
    ])
  })

  it('returns nothing valid for an empty list', () => {
    expect(checkCitations([], files)).toEqual({ valid: [], invalid: [] })
  })
})

describe('formatCitation', () => {
  it.each(['src/a.ts', 'src/a.ts:7', 'src/a.ts:20-35'])('round trips %s', (text) => {
    expect(formatCitation(parseCitation(text)!)).toBe(text)
  })
})
