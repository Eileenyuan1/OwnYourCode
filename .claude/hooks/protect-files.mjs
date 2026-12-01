// PreToolUse hook: blocks edits to files Claude must not change.
// Exit code 2 blocks the tool call and shows stderr to Claude.
import { readFileSync } from 'node:fs'
import path from 'node:path'

const input = JSON.parse(readFileSync(0, 'utf8'))
const filePath = input.tool_input?.file_path ?? ''
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const relative = path
  .relative(projectDir, path.resolve(projectDir, filePath))
  .split(path.sep)
  .join('/')
const name = path.basename(relative)

const reasons = [
  [/^\.env/.test(name), 'env files hold secrets and must be edited by a human'],
  [
    name === 'package-lock.json',
    'change dependencies with npm install, not by editing the lock file',
  ],
  [relative.startsWith('.git/'), 'the .git folder is managed by git'],
  [
    relative.startsWith('docs/session-logs/') || relative === 'docs/session-log.md',
    'session logs are evidence and must stay as recorded',
  ],
]

const blocked = reasons.find(([matches]) => matches)
if (blocked) {
  process.stderr.write(`Blocked edit to ${relative}: ${blocked[1]}.\n`)
  process.exit(2)
}
