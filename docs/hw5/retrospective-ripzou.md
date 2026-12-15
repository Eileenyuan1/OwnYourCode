# HW5 Retrospective: Xiaoman

Xiaoman Zou. OwnYourCode.

## How did the custom skill change your workflow? What tasks became easier?

Before /post-review, finishing a C.L.E.A.R. review still left a manual step. The scratchpad already held the verdict, and I still had to build a gh pr review command, pick --approve or --request-changes, and paste the scratchpad path myself.

On PR #38 I ran /review-pr docs/hw5-peixin and then /post-review 38. That pull request is Peixin's HW5 evidence, and I am not the author. The first version of the skill read the scratchpad, found the Approve line, and printed the post command. It printed two forms at once. One was a plain gh command whose file path wrapped onto a second line. The other started with !. I ran the one with !. The pull request then showed my review as APPROVED. That session is docs/session-logs/23-post-review-v1-ripzou.txt.

Version 2 is in SKILL.md, next to the saved SKILL.v1.md. The changelog says what changed and why: print exactly one line that starts with ! gh pr review, and do not treat a chat message that says "posted" as proof. The skill has to run gh pr view and report whether that review is on the pull request. No second pull request was open that I had not already reviewed, so version 2 has not had its own run. The writeup records that instead of inventing a second session.

Separately, /tdd-feature is Peixin's skill. I used it on #12, #15, and #10. It removed most of the switching between the failing test and the implementation. The skill I am submitting is /post-review.

## What did MCP integration enable that wasn't possible before?

claude mcp list already showed playwright connected as npx @playwright/mcp@0.0.86, so I did not run claude mcp add again. The server is the one in the committed .mcp.json.

I asked it to open http://localhost:3000/repos/does-not-exist while signed out, to follow every redirect, and not to sign in. It called browser_navigate, browser_snapshot, and browser_network_requests twice. GET /repos/does-not-exist returned 307. The final URL was http://localhost:3000/api/auth/signin?callbackUrl=%2Frepos%2Fdoes-not-exist. That page showed neither a repository file list nor a knowledge map. The sign-in page itself returned 500. Its title was Error, and the body said there is a problem with the server configuration. I got the redirect, the status codes, and the page text without writing a Playwright script and without reading .env. The session is docs/session-logs/21-playwright-mcp-ripzou.txt.

## What would you build next (hooks, sub-agents, more skills)?

Every git commit on this machine prints a warning that gitleaks is not installed, then says CI will still scan. The local scan never actually ran. In the #15 session log a test token was flagged as a secret even though it was not a real key. Next I want a pre-commit hook that runs gitleaks against docs/session-logs/ and stops the commit when there is a hit, so the check happens here instead of only later in CI.
