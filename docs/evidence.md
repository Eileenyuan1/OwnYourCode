# Project 3 evidence

| Rubric item | Where |
|---|---|
| CLAUDE.md, @imports, evolution | [CLAUDE.md](../CLAUDE.md); `git log -- CLAUDE.md` |
| Auto-memory | [memory.png](evidence/memory.png), [memory-folder.png](evidence/memory-folder.png) |
| Skills, v1 to v2 | [.claude/skills/](../.claude/skills/); `/tdd-feature` [v1](../.claude/skills/tdd-feature/SKILL.v1.md) and [v2](../.claude/skills/tdd-feature/SKILL.md); v1 run on #11 log [25](session-logs/25-tdd-feature-v1-peixin.txt), v2 run on #26 log [26](session-logs/26-tdd-feature-v2-peixin.txt); `/post-review` [v1](../.claude/skills/post-review/SKILL.v1.md) and [v2](../.claude/skills/post-review/SKILL.md); v1 run on #38, log [23](session-logs/23-post-review-v1-ripzou.txt), v2 run on #40, log [24](session-logs/24-post-review-v2-ripzou.txt) |
| Skill use | logs [13](session-logs/13-security-review-and-create-pr.txt), [14](session-logs/14-worktree-tdd-mastery.txt), [15](session-logs/15-worktree-tdd-peer-mock.txt), [16](session-logs/16-review-mastery-and-peer-mock.txt), [17](session-logs/17-worktree-prisma-save-repo.txt), [19](session-logs/19-review-save-repo.txt), [28](session-logs/28-review-pr-mastery-store.txt) (`/review-pr` and `/post-review` on [#44](https://github.com/Eileenyuan1/OwnYourCode/pull/44)), [29](session-logs/29-review-pr-45-46-47.txt) (`/review-pr` on [#45](https://github.com/Eileenyuan1/OwnYourCode/pull/45), [#46](https://github.com/Eileenyuan1/OwnYourCode/pull/46), [#47](https://github.com/Eileenyuan1/OwnYourCode/pull/47)) |
| Hooks | [.claude/settings.json](../.claude/settings.json); log [18](session-logs/18-hooks-demo.txt) |
| MCP | [.mcp.json](../.mcp.json); [setup](hw5/mcp-setup.md); logs [20](session-logs/20-playwright-mcp.txt), [22](session-logs/22-playwright-mcp-peixin.txt); RipZou signed-out `/repos` log [21](session-logs/21-playwright-mcp-ripzou.txt) |
| HW5 retrospective | [Peixin](hw5/retrospective-peixin.md), [RipZou](hw5/retrospective-ripzou.md) |
| Reflections | [Peixin](reflections/peixin.md), [RipZou](reflections/ripzou.md) |
| Agent | [security-reviewer](../.claude/agents/security-reviewer.md); logs 13, 15, 16, 17, 28, 29, [27](session-logs/27-security-review-rate-limit-learn.txt) (#26 and #13; findings fixed in [#42](https://github.com/Eileenyuan1/OwnYourCode/pull/42), [#43](https://github.com/Eileenyuan1/OwnYourCode/pull/43)) |
| Worktrees, parallel work | logs 14, 15, 17; [#25](https://github.com/Eileenyuan1/OwnYourCode/pull/25), [#30](https://github.com/Eileenyuan1/OwnYourCode/pull/30), [#32](https://github.com/Eileenyuan1/OwnYourCode/pull/32) |
| Writer/reviewer, C.L.E.A.R., AI disclosure | teammate reviews on [#18](https://github.com/Eileenyuan1/OwnYourCode/pull/18), [#19](https://github.com/Eileenyuan1/OwnYourCode/pull/19), [#22](https://github.com/Eileenyuan1/OwnYourCode/pull/22), [#24](https://github.com/Eileenyuan1/OwnYourCode/pull/24), [#25](https://github.com/Eileenyuan1/OwnYourCode/pull/25), [#30](https://github.com/Eileenyuan1/OwnYourCode/pull/30), [#32](https://github.com/Eileenyuan1/OwnYourCode/pull/32), [#43](https://github.com/Eileenyuan1/OwnYourCode/pull/43), [#44](https://github.com/Eileenyuan1/OwnYourCode/pull/44), [#45](https://github.com/Eileenyuan1/OwnYourCode/pull/45), [#46](https://github.com/Eileenyuan1/OwnYourCode/pull/46), [#47](https://github.com/Eileenyuan1/OwnYourCode/pull/47); Claude review bot on every PR |
| TDD, red then green | `git log --grep='^test:'`: #1 to #3, #9 to #15, #20, #26, #27 |
| Unit, integration, E2E, coverage | `*.test.ts`, `lib/db/*.test.ts` (PGlite), [e2e/](../e2e/), 70% gate in [vitest.config.mts](../vitest.config.mts) |
| CI/CD | [.github/workflows/](../.github/workflows/); Vercel preview and production |
| Security gates, OWASP | [security.md](security.md) |
| Sprints, standups, retros | [sprints/](sprints/) |
| Issues, PRs | [issues](https://github.com/Eileenyuan1/OwnYourCode/issues?q=is%3Aissue), [PRs](https://github.com/Eileenyuan1/OwnYourCode/pulls?q=is%3Apr) |

Not done: blog, video, showcase form. Bonus: the app agent uses the Anthropic SDK tool runner, not the Claude Agent SDK.
