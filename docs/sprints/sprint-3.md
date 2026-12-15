# Sprint 3

**Dates:** 8 to 13 December 2026
**Board:** [OwnYourCode project](https://github.com/users/Eileenyuan1/projects/2)
**Goal:** Learn mode, AI mock, Peer mock, and mastery on screen.

## Planning

| Issue | Owner | Scope | PR |
|---|---|---|---|
| [#13](https://github.com/Eileenyuan1/OwnYourCode/issues/13) | Eileen | Learn mode: cited explanation, 2 to 3 question quiz | [#43](https://github.com/Eileenyuan1/OwnYourCode/pull/43) |
| [#14](https://github.com/Eileenyuan1/OwnYourCode/issues/14) | RipZou | AI mock: about 5 questions, verdicts with citations, report | [#47](https://github.com/Eileenyuan1/OwnYourCode/pull/47) |
| [#15](https://github.com/Eileenyuan1/OwnYourCode/issues/15) | RipZou | Peer mock pages on the §5.4 rules | [#46](https://github.com/Eileenyuan1/OwnYourCode/pull/46) |
| [#12](https://github.com/Eileenyuan1/OwnYourCode/issues/12) | RipZou | Save mastery, recommend weak topics | [#44](https://github.com/Eileenyuan1/OwnYourCode/pull/44) |
| [#26](https://github.com/Eileenyuan1/OwnYourCode/issues/26) | Eileen | Per-user rate limit | [#42](https://github.com/Eileenyuan1/OwnYourCode/pull/42) |
| [#27](https://github.com/Eileenyuan1/OwnYourCode/issues/27) | RipZou | Pin imports to one commit | [#45](https://github.com/Eileenyuan1/OwnYourCode/pull/45) |

#27 moved from Eileen to RipZou to balance the work ([#41](https://github.com/Eileenyuan1/OwnYourCode/pull/41)). The #13 quiz saves scores through the #12 mastery store.

## Branch plan

- `feat/learn-mode` on `feat/rate-limit`
- `feat/mastery-store` on `feat/learn-mode`
- `feat/ai-mock` on `feat/peer-mock`

Merge order: #41, #42, #44, #43, #45, #46, #47. #44 and #46 add the same Mastery migration.

## Review

Every PR gets a C.L.E.A.R. review from the teammate (`/review-pr`) and from the Claude PR review workflow. The `security-reviewer` agent found that a quiz could be resubmitted to farm mastery points; the fix landed with a test before merge.

## Retrospective

Write it when the sprint's PRs are merged.

## Standups

Paste real messages here. Three per person.

### Eileen

- **10 Dec** Done: moved #27 to RipZou (#41). Next: rate limit (#26), then Learn mode (#13). Blockers: #13 needs the #12 mastery store.
- **10 Dec** Done: #42 and #43 opened; fixed the security-reviewer findings. Next: address reviews. Blockers: none.
- **10 Dec** Done: merged #41 and #42; approved #44. Next: merge #44 and #43, test on production. Blockers: none.

### RipZou

- **10 Dec** Done: C.L.E.A.R. review of the sprint plan (#41), rate limit (#42), and Learn mode (#43). Opened the mastery store (#44). Next: pin imports (#27). Blockers: none.
- **11 Dec** Done: pin repo imports to one commit SHA (#45); Peer Mock (#46); AI mock (#47), stacked on Peer Mock. Next: teammate review. Blockers: #44 and #46 both add the Mastery table.
- **11 Dec** Done: #44, #43, and #45 are merged. Eileen requested PGlite tests on #46 and #47. Next: add those tests and drop #46's duplicate Mastery migration. Blockers: none.
- **14 Dec** Done: merged #46 (closes #15) and moved #47 onto main. Handled Eileen's #47 review: only the final verdict scores, the report shows §5.2 points, A04 retries and a 240 s turn deadline, and `findByIdForCandidate`. Opened the follow-up #49: atomic mastery write, the topic cascade, shared question checks, pinned citation links, and Peer and AI Mock E2E. Next: Eileen's review of #47 and #49. Blockers: #49 is stacked on #47.
