# HW5 Retrospective: Peixin

## How did the custom skill change your workflow? What tasks became easier?

Before developing `/tdd-feature`, I had to restate my test-driven development process at the start of each feature. When I omitted an instruction, the failing tests and their implementation sometimes appeared in the same commit. This made it difficult to verify during review that the tests had exposed the intended failure. With the skill, I can begin with an issue number and review the tests before implementation begins. My teammate also used the same skill on three issues without additional guidance.

The first run, on issue #11, revealed two gaps in my instructions. The first was about commits. Version 1 said "Never commit" and asked the user to commit each phase, but in that session I had already allowed Claude to commit on the feature branch. The skill and my instruction disagreed, and Claude followed my instruction and committed each phase anyway. That outcome was what I wanted, but it showed me that a rule which gets overridden whenever it conflicts with the session is not a reliable rule. In version 2, commit permission follows what the user has said, and Claude stops at each phase when no permission was given.

The second gap was about test changes. A test intended to report three validation errors produced only one because its fixture contained three topics instead of four, so it only reached the topic count rule. Correcting the fixture was appropriate, but the original skill did not specify how to justify a test change during implementation. I revised the skill to require an explanation in the commit message and to preserve the original assertion. I also required an explicit `not implemented` stub so I could verify that each new test reached the behavior it was intended to exercise, rather than failing on a missing import or a syntax error.

On issue #26, the skill began by asking two scope questions before writing any tests: what limits to use per user, and whether to cap concurrent AI requests. I chose 10 imports and 20 AI requests per hour, with one AI request in flight at a time. All 23 new behavior tests then failed at the stub, and all 25 rate limit tests passed after implementation without any changes to the tests. Claude also judged that the code was short enough that no refactor was needed, so there was no empty refactor commit. One ambiguity remained. Claude attempted to commit based on a permission saved from an earlier session. After I said not to commit, it stopped after every phase and waited for me. In a future revision, I would make clear whether saved permissions apply to the current task.

The main lesson was that a skill should be revised from real runs rather than written once. Both changes in version 2 came from problems that actually occurred on #11, and the session logs made those problems easy to identify.

## What did MCP integration enable that wasn’t possible before?

Playwright MCP allowed me to investigate questions about the running application as they arose. In the first session, I asked Claude to describe the home page. It read the header, the hero text, the four feature cards that are still marked Coming soon, and the three steps under "How it works", and it confirmed that the browser console had no errors. That gave me a quick check of what a new visitor actually sees, which is different from what the source code suggests.

In the second session, I asked what a signed-out user would see when visiting `/import`. Claude located the development server on port 3001, followed the redirect, and confirmed from the browser’s accessibility snapshot that the page displayed a “Sign in with GitHub” button and no import form. The final URL kept `/import` as the callback, so a user returns to the import page after signing in.

Our end-to-end suite already verified that redirect against a production build. MCP added the ability to inspect the current development version through a prompt, without first writing a test. I could use the existing suite to catch regressions and use MCP to investigate a specific question while making a change.

The setup had two surprises. `claude mcp add` rewrote `.mcp.json` with an extra `-y` flag, so I had to restore the committed version with `git checkout`. In the second session, nothing was listening on port 3000; Claude found the existing server on port 3001 only after its attempt to start a second one failed. Both sessions stayed on signed-out pages, and in the second I told Claude not to sign in, so MCP has not yet checked any signed-in page.

## What would you build next?

I would first add an evidence check to `/review-pr`. PR #37 went through several rounds of review because `docs/evidence.md` referenced files that were missing from the branch. The skill could check each cited path against the commit under review and report missing files before issuing a verdict.

I would also build an `/export-log` skill. Preparing each session log required repairing paths split across lines, replacing local directories with placeholders, scanning for secrets, and assigning the next log number. Automating these steps would reduce repetitive work and lower the risk of publishing local paths or credentials.
