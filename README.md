# OwnYourCode

OwnYourCode helps students learn and explain their own GitHub projects through AI-guided lessons and mock interviews grounded in the real code.

**Team:** [Eileenyuan1](https://github.com/Eileenyuan1) · [RipZou](https://github.com/RipZou)

## Local setup

```bash
npm ci
npm run dev
```

Also: `brew install gitleaks` (pre-commit secrets scan) and `npx playwright install chromium`.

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
  services --> db[(PostgreSQL via Prisma, planned)]
  app --> auth[Auth.js GitHub OAuth, planned]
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
| `GITHUB_TOKEN` | No | Raises the GitHub API rate limit for repo imports |
| `ANTHROPIC_API_KEY` | For AI features | Claude API key; only `lib/ai/claude.ts` reads it |

Local: put them in `.env.local` (callback `http://localhost:3000/api/auth/callback/github`). Production: Vercel environment variables, with a separate OAuth App. E2E sets its own test secret in `playwright.config.ts`.

## Documentation

- [PRD](docs/PRD.md)
- [Agent instructions](CLAUDE.md)
- [Security and Definition of Done](docs/security.md)
- [Plan](docs/plans/repo-import-page.md)
- [Session log](docs/session-log.md)
- [HW4 reflection](docs/hw4-reflection.md)
- [Sprint 1](docs/sprints/sprint-1.md)
- [Sprint 2](docs/sprints/sprint-2.md)
- [Sprint roadmap](docs/sprints/roadmap.md)
