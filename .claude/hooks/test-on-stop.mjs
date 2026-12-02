// Stop hook: runs the unit tests before Claude finishes a turn that changed code.
// Exit code 2 keeps Claude working and shows the failures.
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const input = JSON.parse(readFileSync(0, 'utf8'))
// Avoid a loop: if this hook already sent Claude back once, let it stop.
if (input.stop_hook_active) process.exit(0)

const cwd = process.env.CLAUDE_PROJECT_DIR
const status = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
  cwd,
  encoding: 'utf8',
}).stdout
const codeChanged = status.split('\n').some((line) => /\.(ts|tsx|mts)$/.test(line.trim()))
if (!codeChanged) process.exit(0)

const tests = spawnSync('npm', ['test', '--silent'], { cwd, encoding: 'utf8' })
if (tests.status !== 0) {
  const output = `${tests.stdout}${tests.stderr}`.split('\n').slice(-40).join('\n')
  process.stderr.write(`Unit tests fail. Fix them before finishing:\n${output}\n`)
  process.exit(2)
}
