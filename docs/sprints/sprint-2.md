# Sprint 2

**Dates:** 1 to 7 December 2026
**Status:** In progress.
**Board:** [OwnYourCode project](https://github.com/users/Eileenyuan1/projects/2)
**Goal:** Ship the Project 3 tooling, GitHub sign-in, and the AI groundwork, so Sprint 3 can build the AI features on a saved repo.

## Planning

Sprint 1 could show kept files but did not know who imported them, had no CI, and no Claude Code setup. Project 3 needs all three before the AI features.

| Issue | Owner | Scope | PR |
|---|---|---|---|
| [#17](https://github.com/Eileenyuan1/OwnYourCode/issues/17) | Eileen | Hooks, skills, agent, MCP, CI/CD, security gates | [#18](https://github.com/Eileenyuan1/OwnYourCode/pull/18), merged |
| [#9](https://github.com/Eileenyuan1/OwnYourCode/issues/9) | Eileen | GitHub sign-in, stable user id, pages protected by default | [#19](https://github.com/Eileenyuan1/OwnYourCode/pull/19) |
| [#21](https://github.com/Eileenyuan1/OwnYourCode/issues/21) | Eileen | Home page | [#23](https://github.com/Eileenyuan1/OwnYourCode/pull/23) |
| [#20](https://github.com/Eileenyuan1/OwnYourCode/issues/20) | Eileen | Claude wrapper, read-only repo tools, citation rules | [#22](https://github.com/Eileenyuan1/OwnYourCode/pull/22) |
| [#11](https://github.com/Eileenyuan1/OwnYourCode/issues/11) | Eileen | Knowledge map rules and generator (saving it needs #10) | [#24](https://github.com/Eileenyuan1/OwnYourCode/pull/24) |
| [#10](https://github.com/Eileenyuan1/OwnYourCode/issues/10) | RipZou | Postgres and Prisma; save an import and reuse it | |
| [#12](https://github.com/Eileenyuan1/OwnYourCode/issues/12) | RipZou | Mastery score rules (§5.2) | |

Follow-ups opened during review: [#26](https://github.com/Eileenyuan1/OwnYourCode/issues/26) per-user rate limit, [#27](https://github.com/Eileenyuan1/OwnYourCode/issues/27) pin imports to one commit.

Out of scope: Learn mode (#13), AI mock (#14), and Peer mock (#15). They need #10.

## Branch plan

One issue, one branch, one pull request. Branches that need another branch's code are stacked on it and retarget to `main` once it merges:

- `feat/home-page` on `feat/github-sign-in`
- `feat/knowledge-map` on `feat/ai-foundation`

Merge order: #19, #23, #22, #24.

## Review

Every PR gets a C.L.E.A.R. review from the teammate (`/review-pr`) and from the Claude PR review workflow. The teammate review on #19 found that Auth.js gives users a new random id on every sign in without a database; the fix landed with a test before merge.

## Retrospective

Write it when the sprint's PRs are merged.

## Standups

Paste real messages here. Three per person.

### Eileen

- 
- 
- 

### RipZou

- 
- 
- 
