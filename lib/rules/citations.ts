/** A citation to a repo file, optionally a 1-based inclusive line range (PRD §2). */
export type Citation = { path: string; startLine?: number; endLine?: number }

/** Path and line count of each kept file in the imported repo. */
export type RepoFileIndex = ReadonlyMap<string, number>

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

/**
 * Why a citation cannot be used, or null if it points at a real file and lines (PRD §6).
 * Never repeats the citation text, which may be model output steered by repo content.
 */
export function citationProblem(text: string, files: RepoFileIndex): string | null {
  const citation = parseCitation(text)
  if (!citation) return 'malformed citation'
  const lineCount = files.get(citation.path)
  if (lineCount === undefined) return 'file is not in the repo'
  if ((citation.endLine ?? 0) > lineCount) return 'line range is past the end of the file'
  return null
}
