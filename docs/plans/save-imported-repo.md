# Plan: Save an imported repo and reuse it (#10)

PRD F2 and §5.1, the part that needs a database.

## Acceptance criteria (from #10)

- [ ] Importing a public repo stores the kept files for the signed in user
- [ ] Importing the same owner and repo again reuses the existing record
- [ ] An invalid URL shows the rule error and does not create a record
- [ ] A repo with no kept files, or more than 200 kept files, is rejected with the explanation from §5.1
- [ ] Every repo API and server action checks that the signed in user may access that repo (A01), keyed on the GitHub account id from #9

## Decisions

| Topic | Decision |
|---|---|
| Re-import | Reuse the saved record and skip GitHub. Refreshing files is a later feature. |
| Case | `owner` and `name` are lowercased for storage and lookup, so `Owner/Repo` and `owner/repo` are the same repo. |
| Hosting | Neon Postgres on Vercel through a standard `DATABASE_URL`. |
| DB tests | PGlite (in process Postgres) through `pglite-prisma-adapter`. Fall back to a CI `postgres` service container only if the adapter fails with Prisma 7. |
| File content | `RepoFile.content` is an optional column now, so the knowledge map work (#24) can store file text without a breaking migration. |
| Prisma version | Pin `prisma`, `@prisma/client`, and `@prisma/adapter-pg` to 7.10.1 exactly. The `latest` npm tag of `prisma` is an 8.0 release candidate. |
| User table | None yet. Auth uses JWT without an adapter, so `userId` is the GitHub account id as a string. |

## Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client"
  output   = "../lib/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model Repo {
  id        String     @id @default(cuid())
  userId    String     // GitHub account id from #9
  owner     String     // lowercased
  name      String     // lowercased
  createdAt DateTime   @default(now())
  files     RepoFile[]

  @@unique([userId, owner, name])
}

model RepoFile {
  id       String  @id @default(cuid())
  repoId   String
  repo     Repo    @relation(fields: [repoId], references: [id], onDelete: Cascade)
  path     String
  size     Int
  position Int     // §5.1: kept files keep their original order
  content  String? // filled later by #24

  @@unique([repoId, path])
  @@index([repoId, position])
}
```

`prisma.config.ts` reads `process.env.DATABASE_URL` directly (not the throwing `env()` helper), so `prisma generate` works in CI without a database URL. Migrations are committed under `prisma/migrations/`.

## Design

### Service (`lib/services/import-repo.ts`)

`importRepo(userId, url, deps)` with `deps = { fetchRepoTree, repos: RepoStore }`:

1. Parse the URL. Invalid: return the rule error. No GitHub call, no store call.
2. Lowercase owner and name, then `repos.findForUser`. Found: return `{ ok: true, reused: true, repo }` without calling GitHub.
3. Fetch the tree and run `filterRepoFiles`. No files or more than 200: return the §5.1 error. No write.
4. `repos.create`, then return `{ ok: true, reused: false, repo }`.

The `RepoStore` type lives beside the service, like `ImportRepoDeps` today. Lowercasing happens in the service so the reuse rule is covered by unit tests; the store receives values that are already lowercased.

### DB layer (`lib/db/`)

- `client.ts`: `getDb()` builds a `PrismaClient` with `PrismaPg` on first use and caches it on `globalThis` for dev HMR. Lazy, so `next build` and E2E never need `DATABASE_URL`. Starts with `import 'server-only'`.
- `repos.ts`: the Prisma `RepoStore`.
  - `findForUser(userId, owner, name)`: repo with files ordered by `position`, without `content`, or null.
  - `create(userId, owner, name, files)`: one nested create with `files.createMany` (atomic). On `P2002` (a double submit race) it reads and returns the existing repo.
  - `getByIdForUser(userId, repoId)`: always `where: { id, userId }`. Another user's repo looks like a missing one, so existence does not leak. This is the A01 helper for future repo routes.

### Action (`app/import/actions.ts`)

Keeps the session check, input guards, and A09 denial log. Passes `user.id` and the Prisma store. A store error is caught, logged without repo contents or tokens, and returned as a generic "Could not save this repo" message (A05). The state gains `repoId` and `reused`; the form shows "Already imported" when reused.

## Security checklist

- A01: every query is scoped by `userId`; only the signed in user's own repos are readable.
- A03: Prisma only, no `$queryRaw`. Repo paths are rendered as React text.
- A05: `DATABASE_URL` is a server env var, never `NEXT_PUBLIC_*`. No stack traces to users.
- A09: log denials and save failures without tokens or repo contents.
- A10: unchanged; GitHub is fetched only with a validated owner and repo, and not at all on reuse.

## Steps

Each TDD phase is its own commit (Conventional Commits, referencing #10).

0. `docs:` commit this plan.
1. **Red** `test:` service tests with an in memory fake store:
   saves kept files for the user in original order; reuse skips GitHub; `Owner/Repo` then `owner/repo` reuses; the same repo for two users gives two records; invalid URL, no kept files, and 201 files make no store call and return the §5.1 errors; exactly 200 files is saved; GitHub errors pass through without a write.
2. **Green** `feat:` `RepoStore` type and the new `importRepo` flow.
3. **Refactor** `refactor:` only if needed.
4. `build:` Prisma setup: pinned dependencies, `server-only`, `pglite-prisma-adapter`, `@electric-sql/pglite`, schema, `prisma.config.ts`, first migration, `postinstall: prisma generate`, ignore `lib/generated/**` in ESLint, Prettier, `.gitignore`, and coverage.
5. **Red** `test:` `lib/db/repos.test.ts` on PGlite with the committed migration SQL applied:
   create then find returns files in order; lowercased unique key; a second create for the same key returns the existing repo (P2002 path); `getByIdForUser` returns null for another user; deleting a repo cascades to its files; `content` defaults to null.
6. **Green** `feat:` `lib/db/client.ts` and `lib/db/repos.ts`.
7. **Red** `test:` `app/import/actions.test.ts` with `@/lib/db/repos` mocked: `user.id` reaches the store; a signed out user never reaches the store; a store error becomes the generic message; a reused result returns `reused: true`.
8. **Green** `feat:` action and form changes.
9. `ci:` add `npx prisma validate` to the quality job; add a `vercel-build` script (`prisma migrate deploy && next build`); keep `build` as `next build`; document `DATABASE_URL` in the README.
10. Verify: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage` (70% gate), `npm run test:e2e`. Run the `security-reviewer` agent, then `/create-pr`.

## CI without secrets

- `npm ci` runs `prisma generate` through `postinstall` in every job.
- Unit and DB integration tests use mocks and PGlite, so no service and no secrets.
- E2E builds without `DATABASE_URL`. The existing specs only render the page and submit invalid URLs, which fail at parse before any DB call.
- Only Vercel holds `DATABASE_URL` (Neon), used by `prisma migrate deploy` and at runtime.

## Out of scope

- E2E for a successful import (needs live GitHub and a database).
- Refreshing files on re-import.
- Downloading file contents (#24).
- Rate limiting (#26).
