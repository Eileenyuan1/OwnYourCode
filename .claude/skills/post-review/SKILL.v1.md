---
name: post-review
description: Turn a finished C.L.E.A.R. review into a GitHub review on a PR you did not write. Use after /review-pr, when a scratchpad review is ready to post.
---

# Post review (v1)

Target: `$ARGUMENTS` (PR number). You are the reviewer, not the author.

1. Read the scratchpad review. If it has no Approve or Request changes line, stop and say so.
2. Show the exact `gh pr review` command. Use `--approve` or `--request-changes` to match the verdict. Never post it yourself.
3. After the user posts it, run `gh pr view <n> --json reviewDecision,reviews` and report whether their review is on the PR.
4. Do not change product code. Do not edit the review text except to remove a home directory path, an email, or a token.

Never approve your own PR.
