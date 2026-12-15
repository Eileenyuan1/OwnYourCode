import { defineConfig, devices } from '@playwright/test'

const port = 3100
// The fake Anthropic API (e2e/fake-anthropic.mjs). E2E never calls the real Claude API.
const fakeAnthropicPort = 3101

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
  // DATABASE_URL passes through from the environment; the Peer and AI Mock specs need it.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'node e2e/fake-anthropic.mjs',
          url: `http://localhost:${fakeAnthropicPort}/health`,
          reuseExistingServer: !process.env.CI,
          env: { FAKE_ANTHROPIC_PORT: String(fakeAnthropicPort) },
        },
        {
          command: `npm run build && npm run start -- --port ${port}`,
          url: `http://localhost:${port}/import`,
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
          env: {
            AUTH_SECRET: e2eAuthSecret,
            AUTH_TRUST_HOST: 'true',
            ANTHROPIC_BASE_URL: `http://localhost:${fakeAnthropicPort}`,
            ANTHROPIC_API_KEY: 'e2e-fake-key',
          },
        },
      ],
})
