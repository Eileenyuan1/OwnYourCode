import { execFileSync } from 'node:child_process'
import { e2eDatabaseUrl } from './database'
import { seedDatabase } from './seed'

/**
 * With E2E_DATABASE_URL set (CI does, with a throwaway Postgres), applies the committed
 * migrations and seeds the repos the Peer Mock and AI Mock specs use. Without it those specs are
 * skipped locally, and the other specs need no database. e2eDatabaseUrl() refuses any database
 * that is not a local `*_e2e` one, before anything is migrated or truncated.
 */
// Playwright requires a default export for its global setup file.
export default async function globalSetup() {
  const url = e2eDatabaseUrl()
  if (!url) return
  // prisma.config.ts prefers DIRECT_URL, so pin both to the E2E database: the migration and the
  // seed must hit the same database, and never one exported for other Prisma work.
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  })
  await seedDatabase(url)
}
