# OwnYourCode

OwnYourCode helps students learn and explain their own GitHub projects through AI-guided lessons and mock interviews grounded in the real code.

**Team:** [Eileenyuan1](https://github.com/Eileenyuan1) · [RipZou](https://github.com/RipZou)

**Live:** https://own-your-code.vercel.app

## Local setup

```bash
npm ci                    # also runs `prisma generate` into lib/generated/prisma
npx prisma migrate deploy # apply migrations to the database in DATABASE_URL
npm run dev
```

Also: `brew install gitleaks` (pre-commit secrets scan) and `npx playwright install chromium`.

### Database

PostgreSQL through Prisma 7 (`prisma/schema.prisma`, config in `prisma.config.ts`). Production uses Neon; locally any Postgres works, for example a free Neon branch or `docker run -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres`. The Prisma CLI does not read `.env.local`, so export `DATABASE_URL` in your shell before running `prisma` commands.

- Change the schema: edit `prisma/schema.prisma`, then `npx prisma migrate dev --name <change>` and commit the new folder in `prisma/migrations/`.
- Tests never need a database: `lib/db/repos.test.ts` runs the committed migrations on PGlite, an in process Postgres.
- Vercel runs `npm run vercel-build`. Only production deploys (`VERCEL_ENV=production`, i.e. `main`) apply migrations with `prisma migrate deploy` before `next build`, and a failed migration stops the deploy. Preview deploys only build, so an unmerged PR never migrates the production database, and previews build even without `DATABASE_URL`. This gates migrations only: in Vercel, scope `DATABASE_URL` and `DIRECT_URL` to Production, and give Preview its own Neon branch (or no database), so preview code never reads or writes production data at runtime.

## Checks

```bash
npm run lint
npm run format:check
npm run typecheck
npm run test:coverage
npm run test:e2e
```

## Architecture

```mermaid
flowchart LR
  user[Student browser] --> app[Next.js App Router on Vercel]
  app --> rules[lib/rules: pure business rules]
  app --> services[lib/services]
  services --> github[lib/github: GitHub REST API]
  services --> ai[lib/ai: Claude wrapper + read-only repo tools]
  services --> db[(lib/db: PostgreSQL on Neon via Prisma)]
  app --> auth[Auth.js GitHub OAuth]
```

## CI/CD

- PRs: lint, format, typecheck, tests with coverage, E2E, `npm audit`, Gitleaks, CodeQL, Claude review, Vercel preview.
- `main`: protected, requires CI; Vercel deploys to production.
- Secret: `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `AUTH_SECRET` | Yes | Encrypts the session cookie (`openssl rand -base64 32`) |
| `AUTH_GITHUB_ID` | Yes | GitHub OAuth App client ID |
| `AUTH_GITHUB_SECRET` | Yes | GitHub OAuth App client secret |
| `DATABASE_URL` | Yes | PostgreSQL connection string (Neon pooled URL in production); server only, never `NEXT_PUBLIC_*` |
| `DIRECT_URL` | No | Unpooled Neon URL for `prisma migrate`; falls back to `DATABASE_URL` |
| `GITHUB_TOKEN` | No | Raises the GitHub API rate limit for repo imports |
| `ANTHROPIC_API_KEY` | For AI features | Claude API key; only `lib/ai/claude.ts` reads it |

Local: put them in `.env.local` (callback `http://localhost:3000/api/auth/callback/github`). Production: Vercel environment variables, with a separate OAuth App. E2E sets its own test secret in `playwright.config.ts` and runs without a database: the pages it tests and the URL errors it checks never open a connection, because `lib/db/client.ts` connects on first use. The Peer and AI Mock specs need `E2E_DATABASE_URL`, which global setup migrates and truncates, so it must point at `localhost` or `127.0.0.1` and a database whose name ends in `_e2e` (for example `postgresql://postgres:postgres@localhost:5432/ownyourcode_e2e`). E2E never reads `DATABASE_URL`; Playwright passes `E2E_DATABASE_URL` to the app server in its place.

## Documentation

- [PRD](docs/PRD.md)
- [Agent instructions](CLAUDE.md)
- [Security and Definition of Done](docs/security.md)
- [Project 3 evidence](docs/evidence.md)
- [Plan: repo import page](docs/plans/repo-import-page.md)
- [Plan: save imported repos](docs/plans/save-imported-repo.md)
- [Session log](docs/session-log.md)
- [HW4 reflection](docs/hw4-reflection.md)
- [Sprint 1](docs/sprints/sprint-1.md)
- [Sprint 2](docs/sprints/sprint-2.md)
- [Sprint 3](docs/sprints/sprint-3.md)
- [Sprint roadmap](docs/sprints/roadmap.md)
- [Reflection: Peixin](docs/reflections/peixin.md)
- [Reflection: RipZou](docs/reflections/ripzou.md)
