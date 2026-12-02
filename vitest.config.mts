import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Vitest requires a default export for its config file.
export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolve the "@/*" alias from tsconfig.json natively.
    tsconfigPaths: true,
    // `server-only` throws outside a React Server build; tests run server code directly.
    alias: {
      'server-only': fileURLToPath(new URL('./node_modules/server-only/empty.js', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    passWithNoTests: true,
    // Playwright owns e2e; Claude Code worktrees are other checkouts of this repo.
    exclude: ['**/node_modules/**', '**/.next/**', 'e2e/**', '.claude/worktrees/**'],
    coverage: {
      provider: 'v8',
      include: ['app/**/*.{ts,tsx}', 'lib/**/*.ts'],
      // Pages and the layout only compose components; Playwright E2E covers them.
      // The Prisma client in lib/generated is generated code.
      exclude: ['**/*.test.{ts,tsx}', 'app/**/page.tsx', 'app/layout.tsx', 'lib/generated/**'],
      reporter: ['text', 'html', 'json-summary'],
      // Project 3 requires at least 70% coverage.
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
})
