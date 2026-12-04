---
name: tdd-feature
description: Implement a PRD rule or issue with red, green, refactor TDD, one commit per phase.
---

# TDD feature (v1)

Target: `$ARGUMENTS` (issue number or PRD section).

1. **Plan:** list each acceptance criterion and edge case. Ask if anything is ambiguous. Rules go in `lib/rules/<name>.ts`, tests in `<name>.test.ts`.
2. **Red:** write tests only. `npm test` must fail for the right reason. Ask the user to commit `test: ...`.
3. **Green:** minimal code until `npm test` passes. Ask the user to commit `feat: ...`.
4. **Refactor:** clean up; `npm test`, `npm run lint`, `npm run typecheck` pass. Ask the user to commit `refactor: ...`.

Never call the real Claude API in tests. Never edit a test to make it pass without asking. Never commit.
