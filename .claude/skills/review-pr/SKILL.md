---
name: review-pr
description: Review a PR you did not write, using C.L.E.A.R. (writer/reviewer pattern).
---

# Review PR (v1)

Run in a fresh session, never the one that wrote the code. Target: `$ARGUMENTS` (branch).

1. `git fetch origin && git diff origin/main...origin/<branch>`. Read the linked issue.
2. If it touches auth, API routes, or AI endpoints, also run the `security-reviewer` agent.
3. Write one section per letter. Each finding: `blocking`, `nit`, or `question`, plus `file:line`. Write "No findings" if none.

| | Check | AI risk |
|---|---|---|
| **C**ontext | Fits CLAUDE.md conventions? | Invents its own conventions |
| **L**ogic | Correct per PRD? Edge cases, errors? | Happy path only |
| **E**vidence | Tests verify the behavior? | Tests pass but check nothing |
| **A**rchitecture | Existing patterns? New deps needed? | Unneeded libraries |
| **R**isk | Injection, XSS, access checks, data exposure | ~1.57x more security issues |

4. End with **Approve** or **Request changes**. Save to the scratchpad for the user to post.

Source: W11 lecture, "The C.L.E.A.R. Framework".
