/** Imported repo files: path to text content. Read-only input for the agent tools. */
export type RepoSnapshot = ReadonlyMap<string, string>

export type ToolResult = { ok: true; output: string } | { ok: false; error: string }

export const MAX_READ_LINES = 400
export const MAX_SEARCH_RESULTS = 50

/** `list_files(path)`: every file under a folder ('' or '.' for the repo root). */
export function listFiles(_repo: RepoSnapshot, _path: string): ToolResult {
  throw new Error('not implemented')
}

/** `read_file(path)`: numbered lines, optionally a 1-based inclusive range, capped. */
export function readFile(
  _repo: RepoSnapshot,
  _path: string,
  _startLine?: number,
  _endLine?: number,
): ToolResult {
  throw new Error('not implemented')
}

/** `search_code(query)`: case-insensitive substring matches as `path:line: text`. */
export function searchCode(_repo: RepoSnapshot, _query: string): ToolResult {
  throw new Error('not implemented')
}
