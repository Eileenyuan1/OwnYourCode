---
name: create-pr
description: Prepare a PR title and description with the AI Disclosure block.
---

# Create PR (v1)

1. Stop if on `main`. Run `npm run lint`, `npm run typecheck`, `npm test`; stop if any fail.
2. Read `git log origin/main..HEAD` and `git diff origin/main...HEAD --stat`.
3. Fill `.github/pull_request_template.md`. Ask the user for the reviewer and AI percentage; don't guess.
4. Show the title (Conventional Commits) and body. The user pushes and opens the PR.
