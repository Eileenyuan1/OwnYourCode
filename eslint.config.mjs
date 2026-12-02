import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettier from 'eslint-config-prettier/flat'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Turn off stylistic rules that Prettier owns.
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Generated test output:
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    // Prisma client, generated on install:
    'lib/generated/**',
    // Claude Code worktrees are other checkouts of this repo:
    '.claude/worktrees/**',
  ]),
])

// ESLint requires a default export for its config file.
export default eslintConfig
