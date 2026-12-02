import { defineConfig } from 'prisma/config'

// Prisma requires a default export for its config file.
// Reads env vars directly instead of env(), which throws when one is unset,
// so `prisma generate` runs in CI and on install without a database.
// Migrations prefer DIRECT_URL: Neon's pooled DATABASE_URL does not support
// the session features Prisma Migrate needs. The app always uses DATABASE_URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL },
})
