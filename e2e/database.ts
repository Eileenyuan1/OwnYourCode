/**
 * The E2E database. Global setup migrates it and truncates its tables, so it is read only from
 * E2E_DATABASE_URL, never from DATABASE_URL, which a developer may have exported for Prisma
 * commands against a real database. Playwright passes it to the app server as DATABASE_URL.
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/**
 * E2E_DATABASE_URL, or null when unset. Throws unless it names a local Postgres whose database
 * name ends in `_e2e`, so a seed can never reach Neon or any other shared database.
 * The error never echoes the URL (A05: it can hold a password).
 */
export function e2eDatabaseUrl(): string | null {
  const raw = process.env.E2E_DATABASE_URL
  if (!raw) return null

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('E2E_DATABASE_URL is not a valid URL.')
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''))
  const safe =
    (url.protocol === 'postgresql:' || url.protocol === 'postgres:') &&
    LOCAL_HOSTS.has(url.hostname) &&
    // pg lets `host` or `hostaddr` in the query string override the host above.
    !url.searchParams.has('host') &&
    !url.searchParams.has('hostaddr') &&
    /^[A-Za-z0-9_]+_e2e$/.test(database)
  if (!safe) {
    throw new Error(
      'Refusing to seed: E2E_DATABASE_URL must point at localhost or 127.0.0.1 and a database whose name ends in _e2e.',
    )
  }
  return raw
}
