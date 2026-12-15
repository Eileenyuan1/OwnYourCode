# Sprint 3

**Dates:** 8 to 15 December 2026
**Board:** [OwnYourCode project](https://github.com/users/Eileenyuan1/projects/2)
**Goal:** Learn mode, AI mock, Peer mock, and mastery on screen.

## Planning

| Issue | Owner | Scope | PR |
|---|---|---|---|
| [#13](https://github.com/Eileenyuan1/OwnYourCode/issues/13) | Peixin | Learn mode: cited explanation, 2 to 3 question quiz | [#43](https://github.com/Eileenyuan1/OwnYourCode/pull/43) |
| [#14](https://github.com/Eileenyuan1/OwnYourCode/issues/14) | Xiaoman | AI mock: about 5 questions, verdicts with citations, report | [#47](https://github.com/Eileenyuan1/OwnYourCode/pull/47) |
| [#15](https://github.com/Eileenyuan1/OwnYourCode/issues/15) | Xiaoman | Peer mock pages on the §5.4 rules | [#46](https://github.com/Eileenyuan1/OwnYourCode/pull/46) |
| [#12](https://github.com/Eileenyuan1/OwnYourCode/issues/12) | Xiaoman | Save mastery, recommend weak topics | [#44](https://github.com/Eileenyuan1/OwnYourCode/pull/44) |
| [#26](https://github.com/Eileenyuan1/OwnYourCode/issues/26) | Peixin | Per-user rate limit | [#42](https://github.com/Eileenyuan1/OwnYourCode/pull/42) |
| [#27](https://github.com/Eileenyuan1/OwnYourCode/issues/27) | Xiaoman | Pin imports to one commit | [#45](https://github.com/Eileenyuan1/OwnYourCode/pull/45) |
| #46, #47 reviews | Xiaoman | Atomic mastery write, topic cascade, shared question checks, pinned citation links, Peer and AI Mock E2E | [#49](https://github.com/Eileenyuan1/OwnYourCode/pull/49) |
| main repair | Peixin | Fix tests broken by #45's new repo store argument | [#48](https://github.com/Eileenyuan1/OwnYourCode/pull/48) |

#27 moved from Peixin to Xiaoman to balance the work ([#41](https://github.com/Eileenyuan1/OwnYourCode/pull/41)). The #13 quiz saves scores through the #12 mastery store.

## Branch plan

- `feat/learn-mode` on `feat/rate-limit`
- `feat/mastery-store` on `feat/learn-mode`
- `feat/ai-mock` on `feat/peer-mock`, then rebased onto `main`
- `fix/mock-follow-ups` on `feat/ai-mock`

Merge order: #41, #42, #44, #43, #45, #48, #46, #47, #49. #46 dropped its copy of the Mastery migration and uses the one from #44.

## What shipped

- Per user rate limit for imports and AI actions ([#42](https://github.com/Eileenyuan1/OwnYourCode/pull/42)).
- Learn mode: cited lessons, follow-ups, quiz ([#43](https://github.com/Eileenyuan1/OwnYourCode/pull/43)).
- Mastery saved per topic, weak topics recommended ([#44](https://github.com/Eileenyuan1/OwnYourCode/pull/44)).
- Imports pinned to one commit SHA ([#45](https://github.com/Eileenyuan1/OwnYourCode/pull/45)).
- Peer Mock with invite links, ratings and reference answers ([#46](https://github.com/Eileenyuan1/OwnYourCode/pull/46)).
- AI mock interview with verdicts and a report ([#47](https://github.com/Eileenyuan1/OwnYourCode/pull/47)).
- Shared atomic mastery writes, question checks, pinned citation links, and Peer and AI Mock E2E ([#49](https://github.com/Eileenyuan1/OwnYourCode/pull/49)).
- Main repair ([#48](https://github.com/Eileenyuan1/OwnYourCode/pull/48)); sprint docs, standups and reflections ([#50](https://github.com/Eileenyuan1/OwnYourCode/pull/50), [#51](https://github.com/Eileenyuan1/OwnYourCode/pull/51), [#52](https://github.com/Eileenyuan1/OwnYourCode/pull/52)).

All seven PRD features are live at https://own-your-code.vercel.app.

## Review

Every PR gets a C.L.E.A.R. review from the teammate (`/review-pr`) and from the Claude PR review workflow. The `security-reviewer` agent found that a quiz could be resubmitted to farm mastery points; the fix landed with a test before merge.

## Retrospective

**Went well**
- The `security-reviewer` agent and teammate reviews caught real bugs before merge: quiz resubmission to farm mastery (#43), a lost first attempt when saving mastery failed (#43), and a follow-up answer scored twice (#47).
- Review asked for PGlite store tests on #46 and #47, so the version checks, rollbacks and per user filters are tested in real SQL, not only on in memory fakes.
- Moving #27 to Xiaoman (#41) kept the work balanced.
- Review nits from #46 and #47 went into one follow-up PR (#49) instead of blocking the feature PRs.
- Teammate review of #49 found that E2E setup migrated and truncated whatever `DATABASE_URL` pointed to, which could have been production. E2E now reads only a local `E2E_DATABASE_URL` whose name ends in `_e2e`.

**Did not go well**
- #45 changed the repo store's arguments while #43 and #44 were stacked on the old shape. Each PR was green on its own, but main went red after the merges until #48.
- #44 and #46 both added the Mastery migration, and three modes each wrote their own mastery update until #49 shared one.
- Peer and AI Mock E2E tests came after the feature PRs, in #49.

**Change next time**
- Rebase a stacked PR onto `main` and rerun CI before merging it.
- One store owns each table; other features call it instead of writing their own queries.
- Ship E2E for a user flow in the same PR as the flow.

## Standups

### Peixin

- **10 Dec** Done: moved #27 to Xiaoman (#41). Next: rate limit (#26), then Learn mode (#13). Blockers: #13 needs the #12 mastery store.
- **10 Dec** Done: #42 and #43 opened; fixed the security-reviewer findings. Next: address reviews. Blockers: none.
- **10 Dec** Done: merged #41 and #42; approved #44. Next: merge #44 and #43, test on production. Blockers: none.

### Xiaoman

- **10 Dec** Done: C.L.E.A.R. review of the sprint plan (#41), rate limit (#42), and Learn mode (#43). Opened the mastery store (#44). Next: pin imports (#27). Blockers: none.
- **11 Dec** Done: pin repo imports to one commit SHA (#45); Peer Mock (#46); AI mock (#47), stacked on Peer Mock. Next: teammate review. Blockers: #44 and #46 both add the Mastery table.
- **11 Dec** Done: #44, #43, and #45 are merged. Peixin requested PGlite tests on #46 and #47. Next: add those tests and drop #46's duplicate Mastery migration. Blockers: none.
- **14 Dec** Done: merged #46 (closes #15) and moved #47 onto main. Handled Peixin's #47 review: only the final verdict scores, the report shows §5.2 points, A04 retries and a 240 s turn deadline, and `findByIdForCandidate`. Opened the follow-up #49: atomic mastery write, the topic cascade, shared question checks, pinned citation links, and Peer and AI Mock E2E. Next: Peixin's review of #47 and #49. Blockers: #49 is stacked on #47.
