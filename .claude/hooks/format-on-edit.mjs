// PostToolUse hook: formats and lints each file Claude edits.
// Exit code 2 reports remaining lint errors back to Claude.
import { readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const input = JSON.parse(readFileSync(0, 'utf8'))
const filePath = input.tool_input?.file_path ?? ''
if (!filePath || !existsSync(filePath)) process.exit(0)

const run = (cmd, args) =>
  spawnSync(cmd, args, { cwd: process.env.CLAUDE_PROJECT_DIR, encoding: 'utf8' })

if (/\.(ts|tsx|js|mjs|mts|json|css)$/.test(filePath)) {
  run('npx', ['prettier', '--write', '--ignore-unknown', filePath])
}

if (/\.(ts|tsx|js|mjs|mts)$/.test(filePath)) {
  const lint = run('npx', ['eslint', '--fix', filePath])
  if (lint.status !== 0) {
    process.stderr.write(`ESLint errors in ${filePath}:\n${lint.stdout}${lint.stderr}`)
    process.exit(2)
  }
}
