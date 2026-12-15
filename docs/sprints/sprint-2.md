# Sprint 2

**Dates:** 1 to 7 December 2026
**Board:** [OwnYourCode project](https://github.com/users/Eileenyuan1/projects/2)
**Goal:** Ship the Project 3 tooling, GitHub sign-in, and the AI groundwork, so Sprint 3 can build the AI features on a saved repo.

## Planning

Sprint 1 could show kept files but did not know who imported them, had no CI, and no Claude Code setup. Project 3 needs all three before the AI features.

| Issue | Owner | Scope | PR |
|---|---|---|---|
| [#17](https://github.com/Eileenyuan1/OwnYourCode/issues/17) | Peixin | Hooks, skills, agent, MCP, CI/CD, security gates | [#18](https://github.com/Eileenyuan1/OwnYourCode/pull/18) |
| [#9](https://github.com/Eileenyuan1/OwnYourCode/issues/9) | Peixin | GitHub sign-in, stable user id, pages protected by default | [#19](https://github.com/Eileenyuan1/OwnYourCode/pull/19) |
| [#21](https://github.com/Eileenyuan1/OwnYourCode/issues/21) | Peixin | Home page | [#23](https://github.com/Eileenyuan1/OwnYourCode/pull/23) |
| [#20](https://github.com/Eileenyuan1/OwnYourCode/issues/20) | Peixin | Claude wrapper, read-only repo tools, citation rules | [#22](https://github.com/Eileenyuan1/OwnYourCode/pull/22) |
| [#11](https://github.com/Eileenyuan1/OwnYourCode/issues/11) | Peixin | Knowledge map rules, generator, and repo page | [#24](https://github.com/Eileenyuan1/OwnYourCode/pull/24), [#35](https://github.com/Eileenyuan1/OwnYourCode/pull/35) |
| [#10](https://github.com/Eileenyuan1/OwnYourCode/issues/10) | Xiaoman | Postgres and Prisma; save an import and reuse it | [#32](https://github.com/Eileenyuan1/OwnYourCode/pull/32) |
| [#12](https://github.com/Eileenyuan1/OwnYourCode/issues/12) | Xiaoman | Mastery score rules (§5.2) | [#25](https://github.com/Eileenyuan1/OwnYourCode/pull/25) |
| [#15](https://github.com/Eileenyuan1/OwnYourCode/issues/15) | Xiaoman | Peer Mock access rules (§5.4) | [#30](https://github.com/Eileenyuan1/OwnYourCode/pull/30) |

Follow-ups opened during review: [#26](https://github.com/Eileenyuan1/OwnYourCode/issues/26) per-user rate limit, [#27](https://github.com/Eileenyuan1/OwnYourCode/issues/27) pin imports to one commit.

Out of scope: Learn mode (#13), AI mock (#14), and the Peer mock pages (#15). They need #10.

## Branch plan

One issue, one branch, one pull request. Branches that need another branch's code are stacked on it and retarget to `main` once it merges:

- `feat/home-page` on `feat/github-sign-in`
- `feat/knowledge-map` on `feat/ai-foundation`

Merge order: #19, #23, #22, #24.

Worktrees ran three branches in parallel: `feat/mastery-rules` (#25), `feat/peer-mock-rules` (#30), and `feat/save-imported-repo` (#32).

## What shipped

- Claude Code tooling and CI/CD: hooks, skills, `security-reviewer`, Playwright MCP, Gitleaks, CodeQL, Claude review ([#18](https://github.com/Eileenyuan1/OwnYourCode/pull/18)).
- GitHub sign-in with protected pages ([#19](https://github.com/Eileenyuan1/OwnYourCode/pull/19)) and the home page ([#23](https://github.com/Eileenyuan1/OwnYourCode/pull/23)).
- Claude wrapper, read-only repo tools, citation rules ([#22](https://github.com/Eileenyuan1/OwnYourCode/pull/22)).
- Mastery rules ([#25](https://github.com/Eileenyuan1/OwnYourCode/pull/25)) and Peer Mock access rules ([#30](https://github.com/Eileenyuan1/OwnYourCode/pull/30)), red then green.
- Saved imports per user with Prisma ([#32](https://github.com/Eileenyuan1/OwnYourCode/pull/32)).
- Knowledge map generator and repo page ([#24](https://github.com/Eileenyuan1/OwnYourCode/pull/24), [#35](https://github.com/Eileenyuan1/OwnYourCode/pull/35)).
- HW5 evidence: skills v1 to v2, MCP logs, retrospectives ([#37](https://github.com/Eileenyuan1/OwnYourCode/pull/37), [#38](https://github.com/Eileenyuan1/OwnYourCode/pull/38), [#39](https://github.com/Eileenyuan1/OwnYourCode/pull/39), [#40](https://github.com/Eileenyuan1/OwnYourCode/pull/40)).

## Review

Every PR gets a C.L.E.A.R. review from the teammate (`/review-pr`) and from the Claude PR review workflow. The teammate review on #19 found that Auth.js gives users a new random id on every sign in without a database; the fix landed with a test before merge.

## Retrospective

**Went well**
- Teammate C.L.E.A.R. reviews caught real bugs: a user id that changed on every sign in (#19), unbounded tool output (#22), model text echoed into a trusted prompt (#24).
- Red then green commits kept each PR easy to review.
- Worktrees let us build mastery, Peer Mock and Prisma in parallel.

**Did not go well**
- iCloud Desktop sync created duplicate files, and worktree tests leaked into the main checkout's Stop hook.
- The Claude review workflow took several tries (GitHub App, token).

**Change for Sprint 3**
- Move the repo out of iCloud.
- Rate limit (#26) lands before new AI features.

## Standups

### Peixin

- **1 Dec** Done: tooling and CI (#18), sign-in red and green (#19). Next: AI foundation, home page. Blockers: Claude review needed the GitHub App and a token.
- **2 Dec** Done: fixed review findings on #19, #22, #24; merged #19, #22 to #24. Next: review #25, #30; knowledge map page. Blockers: map page waits for the database (#10).
- **2 Dec** Done: reviewed #25, #30, #32; opened the map page (#35). Next: Learn mode (#13). Blockers: none.

### Xiaoman

- **1 Dec** Done: C.L.E.A.R. review of #18; mastery rules with TDD in a worktree (#25). Next: Peer Mock rules. Blockers: none.
- **2 Dec** Done: reviewed #19, #22 to #24 (found the unstable user id); Peer Mock rules (#30). Next: Prisma (#10). Blockers: Gitleaks flagged a test token.
- **2 Dec** Done: Prisma save and reuse (#32); reviewed #28, #29, #31. Next: Peer Mock pages (#15), AI mock (#14). Blockers: none.
