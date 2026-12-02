import { defineConfig } from 'prisma/config'

// Prisma requires a default export for its config file.
// Reads DATABASE_URL directly instead of env(), which throws when it is unset,
// so `prisma generate` runs in CI and on install without a database.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
})
