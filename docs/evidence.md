# Project 3 evidence

Where to find each rubric item. Session logs are in [`docs/session-logs/`](session-logs/).

## Claude Code mastery

| Requirement | Evidence |
|---|---|
| CLAUDE.md with @imports | [CLAUDE.md](../CLAUDE.md) imports `@docs/PRD.md`, `@docs/security.md`, `@AGENTS.md` |
| CLAUDE.md evolution | `git log -- CLAUDE.md`: created (`33a4255`), @imports (`70acbc2`), Claude Code setup (`58e5eb7`), review fixes (`fd20dba`), AI layer (`8f0777c`), Prisma (`47ebd16`) |
| Auto-memory | TODO: screenshot of `/memory` showing saved team rules (PR workflow, commit policy, no dashes) |
| Skills (3), used by both partners | [.claude/skills/](../.claude/skills/): `/tdd-feature` (logs [14](docs/session-logs/14-worktree-tdd-mastery.txt), [15](docs/session-logs/15-worktree-tdd-peer-mock.txt), [17](docs/session-logs/17-worktree-prisma-save-repo.txt)), `/create-pr` (logs [13](docs/session-logs/13-security-review-and-create-pr.txt), 14, 15, 17), `/review-pr` (logs [16](docs/session-logs/16-review-mastery-and-peer-mock.txt), [19](docs/session-logs/19-review-save-repo.txt)) |
| Skill iterated v1 to v2 | `/tdd-feature` v2 in `a2b8541` ([#24](https://github.com/Eileenyuan1/OwnYourCode/pull/24)), changelog in the skill file |
| Hooks (PreToolUse, PostToolUse, Stop) | [.claude/settings.json](../.claude/settings.json), [.claude/hooks/](../.claude/hooks/); demo log [18](docs/session-logs/18-hooks-demo.txt) |
| MCP via .mcp.json | [.mcp.json](../.mcp.json) (Playwright). TODO: usage log |
| Agents | [.claude/agents/security-reviewer.md](../.claude/agents/security-reviewer.md); runs in logs 13, 15, 16, 17 and on [#35](https://github.com/Eileenyuan1/OwnYourCode/pull/35) |
| Worktrees, parallel features | Logs 14, 15, 17 (`claude --worktree`); mastery [#25](https://github.com/Eileenyuan1/OwnYourCode/pull/25), Peer Mock [#30](https://github.com/Eileenyuan1/OwnYourCode/pull/30) and Prisma [#32](https://github.com/Eileenyuan1/OwnYourCode/pull/32) built in parallel |
| Writer/reviewer + C.L.E.A.R. | Teammate reviews on [#18](https://github.com/Eileenyuan1/OwnYourCode/pull/18), [#19](https://github.com/Eileenyuan1/OwnYourCode/pull/19), [#22](https://github.com/Eileenyuan1/OwnYourCode/pull/22), [#24](https://github.com/Eileenyuan1/OwnYourCode/pull/24), [#25](https://github.com/Eileenyuan1/OwnYourCode/pull/25), [#30](https://github.com/Eileenyuan1/OwnYourCode/pull/30), [#32](https://github.com/Eileenyuan1/OwnYourCode/pull/32); Claude review bot on every PR since [#19](https://github.com/Eileenyuan1/OwnYourCode/pull/19) |
| AI disclosure in PRs | [PR template](../.github/pull_request_template.md); filled on every PR since [#18](https://github.com/Eileenyuan1/OwnYourCode/pull/18) |

## Testing and TDD

| Requirement | Evidence |
|---|---|
| Red then green commits, 3+ features | `git log --grep='^test:'`: URL rules (`3ffb7fb`), sign-in (`993c3a1`), citations (`bd6c2a5`), repo tools (`e81c288`), knowledge map (`48a021d`), mastery (`bc30697`), Peer Mock (`a338318`), saved repos (`88a7f7c`) |
| Unit and integration | Vitest, colocated `*.test.ts`; real SQL on PGlite in `lib/db/*.test.ts` |
| E2E | [e2e/](../e2e/) (Playwright, production build) |
| Coverage 70%+ | Enforced in [vitest.config.mts](../vitest.config.mts); about 94% lines |

## CI/CD and security

| Requirement | Evidence |
|---|---|
| Lint, Prettier, typecheck, tests, E2E, npm audit | [ci.yml](../.github/workflows/ci.yml) |
| AI PR review | [claude-review.yml](../.github/workflows/claude-review.yml) |
| SAST | [codeql.yml](../.github/workflows/codeql.yml) |
| Preview and production deploys | Vercel Git integration; `main` protected by required checks |
| Security gates, OWASP, Definition of Done | [docs/security.md](security.md) (imported by CLAUDE.md) |

## Pair process

| Requirement | Evidence |
|---|---|
| Sprints with planning and retrospective | [Sprint 1](sprints/sprint-1.md), [Sprint 2](sprints/sprint-2.md), [Sprint 3](sprints/sprint-3.md), [roadmap](sprints/roadmap.md) |
| Issues with acceptance criteria | [Issues](https://github.com/Eileenyuan1/OwnYourCode/issues?q=is%3Aissue) |
| Branch per issue, PR reviews | [Pull requests](https://github.com/Eileenyuan1/OwnYourCode/pulls?q=is%3Apr) |
| Async standups | In each sprint doc |

## Not done yet

- Bonus: the in-app agent uses the Anthropic SDK tool runner with an evaluator-optimizer loop (generate, check citations, regenerate), not the Claude Agent SDK
- Blog post, demo video, reflections, showcase form
