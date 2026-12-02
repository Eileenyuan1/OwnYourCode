/** A citation to a repo file, optionally a 1-based inclusive line range (PRD §2). */
export type Citation = { path: string; startLine?: number; endLine?: number }

/** Path and line count of each kept file in the imported repo. */
export type RepoFileIndex = ReadonlyMap<string, number>

export type CitationCheck = { valid: Citation[]; invalid: { citation: string; reason: string }[] }

const CITATION = /^([^:]+?)(?::(\d+)(?:-(\d+))?)?$/

/**
 * True for a clean repo-relative path: forward slashes only, no empty, `.` or `..` segments,
 * no drive letter, no NUL. Used for lookups in an in-memory snapshot, not as a filesystem sanitizer.
 */
export function isRepoRelative(path: string): boolean {
  if (/[\\\0]/.test(path) || /^[A-Za-z]:/.test(path)) return false
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

/** Formats a citation back to `path`, `path:7` or `path:20-35`. */
export function formatCitation({ path, startLine, endLine }: Citation): string {
  if (startLine === undefined) return path
  return startLine === endLine || endLine === undefined
    ? `${path}:${startLine}`
    : `${path}:${startLine}-${endLine}`
}

/** Parses `src/a.ts` or `src/a.ts:20-35` (or `src/a.ts:20`). Returns null when malformed. */
export function parseCitation(text: string): Citation | null {
  const match = CITATION.exec(text.trim())
  if (!match) return null

  const [, path, start, end] = match
  if (!isRepoRelative(path)) return null
  if (start === undefined) return { path }

  const startLine = Number(start)
  const endLine = end === undefined ? startLine : Number(end)
  if (startLine < 1 || endLine < startLine) return null
  return { path, startLine, endLine }
}

/** Splits citations into ones that point at real files and lines, and ones that do not (PRD §6). */
export function checkCitations(texts: readonly string[], files: RepoFileIndex): CitationCheck {
  const result: CitationCheck = { valid: [], invalid: [] }

  for (const text of texts) {
    const citation = parseCitation(text)
    const lineCount = citation ? files.get(citation.path) : undefined

    if (!citation) {
      result.invalid.push({ citation: text, reason: 'malformed citation' })
    } else if (lineCount === undefined) {
      result.invalid.push({ citation: text, reason: `${citation.path} is not in the repo` })
    } else if ((citation.endLine ?? 0) > lineCount) {
      result.invalid.push({ citation: text, reason: `${citation.path} has ${lineCount} lines` })
    } else {
      result.valid.push(citation)
    }
  }

  return result
}
