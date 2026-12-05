# HW5 retrospective

## How did the custom skill change your workflow? What tasks became easier?

Before /post-review, finishing a C.L.E.A.R. review still meant manually assembling a gh pr review command and pasting it into GitHub myself. On PR #38 the first version of the skill printed two commands at once: one gh command that wrapped across two lines, and another that started with !. I ran the one with the ! and only then did the review status flip to APPROVED. Version 2 is already written into SKILL.md, though it has not had a second real run yet. It is supposed to print only a single line that begins with ! gh pr review and then use gh pr view to confirm the result. Separately, /tdd-feature is Eileen’s skill. I used it on #12, #15 and #10; it removed most of the back-and-forth of switching files and scaffolding the tests myself. The log for the review skill run is docs/session-logs/23-post-review-v1-ripzou.txt.

## What did MCP integration enable that wasn't possible before?

claude mcp list already showed playwright: npx @playwright/mcp@0.0.86 as Connected, so I did not need to run claude mcp add again. I asked it to open /repos/does-not-exist while signed out. It called browser_navigate, browser_snapshot, and browser_network_requests twice. The final URL was http://localhost:3000/api/auth/signin?callbackUrl=%2Frepos%2Fdoes-not-exist. The page contained neither a repository file list nor a knowledge map. The login page itself returned 500, with the title "Error" and the body text "There is a problem with the server configuration." I got all of that without writing a Playwright script and without reading .env. The log is docs/session-logs/21-playwright-mcp-ripzou.txt.

## What would you build next (hooks, sub-agents, more skills)?

Every git commit currently prints a warning that gitleaks is not installed and then notes that CI will still scan. On this machine the scan never actually ran. In the #15 session log a test token was flagged by Gitleaks as a secret even though it was not a real key. The next thing I want is a pre-commit hook that runs gitleaks against docs/session-logs/ before the commit is allowed to finish, so any hit blocks locally instead of only failing later in CI.
