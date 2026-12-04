---
name: tdd-feature
description: Implement a PRD rule or issue with red, green, refactor TDD, one commit per phase.
---

# TDD feature (v2)

Target: `$ARGUMENTS` (issue number or PRD section).

1. **Plan:** list each acceptance criterion and edge case. Ask if anything is ambiguous; if you decide something yourself, say so in the test name (e.g. "(team decision)"). Rules go in `lib/rules/<name>.ts`, tests in `<name>.test.ts`.
2. **Red:** write tests and a stub that throws `not implemented`. `npm test` must fail with that error, not a syntax or import error. Commit `test: ... (#issue)`.
3. **Green:** minimal code until `npm test` passes. Commit `feat: ... (#issue)`.
4. **Refactor:** only if something is worth cleaning; `npm test`, `npm run lint`, `npm run typecheck` pass. Commit `refactor: ... (#issue)`.

Commits: make them yourself only if the user has said you may commit; otherwise stop at each phase and ask the user to commit.

A test that fails in green is the code's problem by default. If the test itself is wrong (bad fixture, wrong count), fix it in the green commit and explain it in the commit message; never weaken an assertion to make code pass.

Never call the real Claude API in tests. Mock `lib/ai/`.

## Changelog

- v2: commit permission follows the user's instruction (v1 always refused, which blocked an authorized session); stub must throw `not implemented` so red fails for the right reason; rule for fixing a wrong test, from the #11 run where a fixture built 3 topics instead of 4.

Evidence of the two runs:
- v1 on #11: docs/session-logs/25-tdd-feature-v1-peixin.txt
- v2 on #26: docs/session-logs/26-tdd-feature-v2-peixin.txt
