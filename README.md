# OwnYourCode

OwnYourCode helps students learn and explain their own GitHub projects through AI-guided lessons and mock interviews grounded in the real code.

**Team:** Peixin ([Eileenyuan1](https://github.com/Eileenyuan1)) · Xiaoman ([RipZou](https://github.com/RipZou))

**Live:** https://own-your-code.vercel.app

## Features

- **Import:** paste a public GitHub URL; Claude maps the code into 4 to 8 cited topics.
- **Learn mode:** cited explanations of each topic, then a short quiz.
- **AI mock interview:** about 5 grounded questions; each answer is checked against the code.
- **Peer mock:** the candidate invites a classmate as interviewer, who rates answers against AI reference answers.
- **Mastery:** every answer moves a 0 to 100 score per topic; weak topics are recommended.

Roles per Peer Mock session: **candidate** (repo owner) and **interviewer** (invited classmate). See the [PRD](docs/PRD.md).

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

## Local setup

```bash
npm ci                    # also generates the Prisma client
npx prisma migrate deploy # needs DATABASE_URL exported in the shell
npm run dev
```

Also install `gitleaks` (pre-commit secrets scan) and `npx playwright install chromium`.

| Variable | Purpose |
|---|---|
| `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | Auth.js with a GitHub OAuth App (callback `/api/auth/callback/github`) |
| `DATABASE_URL`, `DIRECT_URL` (optional) | PostgreSQL; the direct URL is used for migrations |
| `ANTHROPIC_API_KEY` | Claude, read only by `lib/ai/claude.ts` |
| `GITHUB_TOKEN` (optional) | Higher GitHub API rate limit for imports |
| `E2E_DATABASE_URL` | Peer and AI Mock E2E only: a local Postgres whose name ends in `_e2e`; never `DATABASE_URL` |

Locally they go in `.env.local`; in production, in Vercel.

## Checks and CI/CD

```bash
npm run lint && npm run format:check && npm run typecheck
npm run test:coverage   # Vitest, 70% gate; lib/db tests run real SQL on PGlite
npm run test:e2e        # Playwright against a production build, with a fake Claude API
```

- PRs: the checks above, `npm audit`, Gitleaks, CodeQL, Claude review, Vercel preview.
- `main`: protected, requires CI; Vercel deploys to production and applies migrations there only.

## Documentation

- **Product:** [PRD](docs/PRD.md), [Security and Definition of Done](docs/security.md), [CLAUDE.md](CLAUDE.md)
- **Evidence:** [Project 3 evidence index](docs/evidence.md), [session logs](docs/session-logs/)
- **Sprints:** [roadmap](docs/sprints/roadmap.md), [Sprint 1](docs/sprints/sprint-1.md), [Sprint 2](docs/sprints/sprint-2.md), [Sprint 3](docs/sprints/sprint-3.md)
- **Reflections:** [Peixin](docs/reflections/peixin.md), [Xiaoman](docs/reflections/ripzou.md)
- **HW5:** [MCP setup](docs/hw5/mcp-setup.md), retrospectives [Peixin](docs/hw5/retrospective-peixin.md) and [Xiaoman](docs/hw5/retrospective-ripzou.md)
- **HW4:** [reflection](docs/hw4-reflection.md), [annotated session log](docs/session-log.md), plans [import page](docs/plans/repo-import-page.md) and [save repos](docs/plans/save-imported-repo.md)
