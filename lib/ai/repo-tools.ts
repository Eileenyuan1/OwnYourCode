import { isRepoRelative } from '@/lib/rules/citations'

/** Imported repo files: path to text content. Read-only input for the agent tools. */
export type RepoSnapshot = ReadonlyMap<string, string>

export type ToolResult = { ok: true; output: string } | { ok: false; error: string }

export const MAX_READ_LINES = 400
export const MAX_SEARCH_RESULTS = 50
export const MAX_LINE_CHARS = 300
export const MAX_OUTPUT_CHARS = 20_000

const ok = (output: string): ToolResult => ({ ok: true, output })
const fail = (error: string): ToolResult => ({ ok: false, error })

function cutLine(line: string): string {
  return line.length > MAX_LINE_CHARS
    ? `${line.slice(0, MAX_LINE_CHARS)} [line cut: ${line.length} chars]`
    : line
}

/** Joins lines until the result would pass MAX_OUTPUT_CHARS, then adds `note`. */
function capOutput(lines: readonly string[], note: (shown: number) => string): string {
  let size = 0
  for (let i = 0; i < lines.length; i++) {
    size += lines[i].length + 1
    if (size > MAX_OUTPUT_CHARS) return [...lines.slice(0, i), note(i)].join('\n')
  }
  return lines.join('\n')
}

function normalizeFolder(path: string): string | null {
  const trimmed = path
    .trim()
    .replace(/^\.?\/+/, '')
    .replace(/\/+$/, '')
  if (trimmed === '.' || trimmed === '') return ''
  return isRepoRelative(trimmed) ? trimmed : null
}

/** `list_files(path)`: every file under a folder ('' or '.' for the repo root). */
export function listFiles(repo: RepoSnapshot, path: string): ToolResult {
  const folder = normalizeFolder(path)
  if (folder === null) return fail('Paths must stay inside the repo.')

  const files = [...repo.keys()]
    .filter((file) => folder === '' || file.startsWith(`${folder}/`))
    .sort()
  if (files.length === 0) return fail(`There are no files under "${path}".`)
  return ok(capOutput(files, (shown) => `[truncated: ${files.length - shown} more files]`))
}

/** `read_file(path)`: numbered lines, optionally a 1-based inclusive range, capped. */
export function readFile(
  repo: RepoSnapshot,
  path: string,
  startLine = 1,
  endLine?: number,
): ToolResult {
  const content = repo.get(path)
  if (content === undefined) return fail(`File not found: ${path}`)

  const lines = content.split('\n')
  const last = Math.min(endLine ?? lines.length, lines.length)
  if (startLine < 1 || startLine > lines.length || last < startLine) {
    return fail(
      `${path} has ${lines.length} lines; lines ${startLine}-${endLine ?? last} are out of range.`,
    )
  }

  const capped = Math.min(last, startLine + MAX_READ_LINES - 1)
  const numbered = lines
    .slice(startLine - 1, capped)
    .map((line, i) => `${startLine + i}| ${cutLine(line)}`)
  if (capped < last) {
    numbered.push(`[truncated: call read_file with startLine ${capped + 1} for more]`)
  }
  return ok(
    capOutput(
      numbered,
      (shown) => `[truncated: call read_file with startLine ${startLine + shown} for more]`,
    ),
  )
}

/** `search_code(query)`: case-insensitive substring matches as `path:line: text`. */
export function searchCode(repo: RepoSnapshot, query: string): ToolResult {
  const needle = query.trim().toLowerCase()
  if (needle === '') return fail('The search query is empty.')

  const matches: string[] = []
  let total = 0
  for (const path of [...repo.keys()].sort()) {
    repo
      .get(path)!
      .split('\n')
      .forEach((line, i) => {
        if (!line.toLowerCase().includes(needle)) return
        total += 1
        if (matches.length < MAX_SEARCH_RESULTS) matches.push(`${path}:${i + 1}: ${cutLine(line)}`)
      })
  }

  if (total === 0) return ok(`No matches for "${query.trim()}".`)
  const shownCount = matches.length
  if (total > shownCount) matches.push(`[${total - shownCount} more matches not shown]`)
  return ok(capOutput(matches, (shown) => `[${total - shown} more matches not shown]`))
}
