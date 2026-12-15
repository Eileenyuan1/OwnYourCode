import { defineConfig, devices } from '@playwright/test'
import { e2eDatabaseUrl } from './e2e/database'

const port = 3100
// The fake Anthropic API (e2e/fake-anthropic.mjs). E2E never calls the real Claude API.
const fakeAnthropicPort = 3101
const fakeAnthropicUrl = `http://127.0.0.1:${fakeAnthropicPort}`

// The app server's only database: E2E_DATABASE_URL, checked to be a local `*_e2e` Postgres.
// An empty string overrides any DATABASE_URL in the shell, so without it the app has no database.
const databaseUrl = e2eDatabaseUrl() ?? ''

// Test-only secret, shared with e2e/sign-in.ts to build session cookies.
// CI passes a random one per run, so the fallback string never signs anything outside a laptop.
export const e2eAuthSecret = process.env.E2E_AUTH_SECRET ?? 'e2e-only-secret-not-for-production'

// Playwright requires a default export for its config file.
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Test a production build, like the deployed app. Skipped when E2E_BASE_URL points at a deploy.
  // Neither server is reused: one already on these ports could hold the real ANTHROPIC_API_KEY
  // or another DATABASE_URL, and E2E must never call the real Claude API.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'node e2e/fake-anthropic.mjs',
          url: `${fakeAnthropicUrl}/health`,
          reuseExistingServer: false,
          env: { FAKE_ANTHROPIC_PORT: String(fakeAnthropicPort) },
        },
        {
          command: `npm run build && npm run start -- --port ${port}`,
          url: `http://localhost:${port}/import`,
          reuseExistingServer: false,
          timeout: 180_000,
          env: {
            AUTH_SECRET: e2eAuthSecret,
            AUTH_TRUST_HOST: 'true',
            ANTHROPIC_BASE_URL: fakeAnthropicUrl,
            ANTHROPIC_API_KEY: 'e2e-fake-key',
            DATABASE_URL: databaseUrl,
            DIRECT_URL: databaseUrl,
          },
        },
      ],
})
