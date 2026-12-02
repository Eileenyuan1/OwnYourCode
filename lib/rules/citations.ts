/** A citation to a repo file, optionally a 1-based inclusive line range (PRD §2). */
export type Citation = { path: string; startLine?: number; endLine?: number }

/** Path and line count of each kept file in the imported repo. */
export type RepoFileIndex = ReadonlyMap<string, number>

export type CitationCheck = { valid: Citation[]; invalid: { citation: string; reason: string }[] }

/** Parses `src/a.ts` or `src/a.ts:20-35` (or `src/a.ts:20`). Returns null when malformed. */
export function parseCitation(_text: string): Citation | null {
  throw new Error('not implemented')
}

/** Splits citations into ones that point at real files and lines, and ones that do not (PRD §6). */
export function checkCitations(_texts: readonly string[], _files: RepoFileIndex): CitationCheck {
  throw new Error('not implemented')
}
