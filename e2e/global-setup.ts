import { execFileSync } from 'node:child_process'
import { seedDatabase } from './seed'

/**
 * With DATABASE_URL set (CI does, with a throwaway Postgres), applies the committed migrations
 * and seeds the repos the Peer Mock and AI Mock specs use. Without it those specs are skipped
 * locally, and the other specs need no database.
 */
// Playwright requires a default export for its global setup file.
export default async function globalSetup() {
  const url = process.env.DATABASE_URL
  if (!url) return
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit', env: process.env })
  await seedDatabase(url)
}
