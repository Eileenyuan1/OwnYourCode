import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PrismaPGlite } from 'pglite-prisma-adapter'
import { PrismaClient } from '@/lib/generated/prisma/client'

/** For tests only: an in process Postgres with the committed migrations applied in order. */
export async function createTestDb(): Promise<{ pg: PGlite; db: PrismaClient }> {
  const dir = join(process.cwd(), 'prisma', 'migrations')
  const migrations = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  const pg = new PGlite()
  for (const name of migrations)
    await pg.exec(readFileSync(join(dir, name, 'migration.sql'), 'utf8'))
  return { pg, db: new PrismaClient({ adapter: new PrismaPGlite(pg) }) }
}
