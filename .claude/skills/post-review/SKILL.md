---
name: post-review
description: Turn a finished C.L.E.A.R. review into a GitHub review on a PR you did not write. Use after /review-pr, when a scratchpad review is ready to post.
---

# Post review (v2)

Target: `$ARGUMENTS` (PR number). You are the reviewer, not the author.

1. Read the scratchpad review. If it has no Approve or Request changes line, stop and say so.
2. Print the post command as exactly one line that starts with `!`, then `gh pr review <n>`, then `--approve` or `--request-changes` to match the verdict, then `--body-file <path>`. Print only this one form; never offer a second variant without `!`. Never wrap the path onto a second line. Never post it yourself.
3. A user message that says "posted" is not proof. Run `gh pr view <n> --json reviewDecision,reviews` and report the state of the user's latest review. If that review is missing, print the same one-line `!` command again.
4. Do not change product code. Do not edit the review text except to remove a home directory path, an email, or a token.

Never approve your own PR.

## Changelog
- v2: the post command is one line and starts with ! so it runs when pasted. v1 printed a plain gh command wrapped onto two lines and a separate ! variant, so the user had to pick one and join the lines. A user saying "posted" does not count until gh pr view shows the review; in log 23 the check happened to pass, and v2 makes it required. From docs/session-logs/23-post-review-v1-ripzou.txt.
