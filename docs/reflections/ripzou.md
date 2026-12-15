# Individual Reflection: Xiaoman

## Plan

At the start we wrote a plan and saved it before any code. There are two of those files. One is docs/plans/repo-import-page.md. The other is docs/plans/save-imported-repo.md. I stopped doing that for the later work. The mastery store, Peer Mock, and AI Mock started from the issue text. Claude then picked the files and wrote them. There was no plan file to read first.

The /review-pr skill has its own plan. It always runs git diff against origin/main. That plan is wrong for a stacked PR. I stacked #44 on feat/learn-mode. A diff against main would include the Learn mode work. That work was not part of #44. The review prompt had to name origin/feat/learn-mode. The session is docs/session-logs/28-review-pr-mastery-store.txt. Claude followed that sentence. It did not notice the stack on its own.

Next time I will write the base branch in a plan file before the session starts. I will also list the tasks that more than one feature needs. The skill still diffs against main unless the prompt says otherwise.

## How I split the work

I split the sprint by what the user sees. #12 was the mastery store. #15 was Peer Mock. #14 was AI Mock. Each issue looked small enough for one Claude session. I put them in different worktrees so the sessions could run side by side.

The same smaller jobs sat inside each issue. Save a score. Check that a question cites a real file. Call Claude again if the citation is bad. I did not make those jobs their own issues. Each session wrote them again. The copies were not the same. Learn, Peer Mock, and AI Mock each read a score and then wrote it back. Two updates at the same time could keep only one.

#49 was the cleanup. It added applyOutcomesAtomically, checkDraftQuestions, and runChecked. That PR was not in the original issue list. It existed because the split was wrong. Next time the shared behavior is a task first. The screens come after it.

## Prompts

I wrote /post-review to turn a finished review into a GitHub review. Version 1 said to show the gh pr review command. It also said never to post the review. On PR #38 Claude printed two commands. One was a plain gh command. The file path wrapped onto the next line. The other command started with !. I ran the one with !. The log is docs/session-logs/23-post-review-v1-ripzou.txt. Claude then said the review was posted. I asked again. I told it only to check, and not to post anything else. GitHub showed the review from RipZou, with state APPROVED.

Version 2 fixes that wording. It says to print one line only. The line starts with !. There is no second command. The path stays on the same line. A chat message that says posted is not proof. Claude must run gh pr view and report what GitHub shows. The file is .claude/skills/post-review/SKILL.md. The changelog points at log 23.

/review-pr is a table. The rows are Context, Logic, Evidence, Architecture, and Risk. The Claude review on #49 said Approve. It went down those rows. It checked sign-in, raw SQL, and the fake API key. Peixin asked a different question. The E2E setup read DATABASE_URL. It could wipe that database. No row in the skill asks that. Claude did not bring it up. I added the check after her review. A prompt only runs the checks that are written down.

## Context

/review-pr says to use a fresh session. The session that wrote the code already believes the code is right. A new session does not have that chat. That part helped. The new session also does not have the other branch.

I saw that on PR #40. My checkout was still on another branch. Claude said the local checkout was the wrong one. It read origin instead. The log is docs/session-logs/24-post-review-v2-ripzou.txt. If it had stayed on the checkout, the review would have been about the wrong files.

The same gap showed up across worktrees. Peer Mock was in one worktree. AI Mock was in another. The AI Mock session could not see the Peer Mock score code. It wrote a new copy. I merged those copies later in #49. A rule in CLAUDE.md helps only if this session loads it. A fact that lives in another worktree is not in the prompt.

## Eval

The check has to sit outside the chat. Version 1 of /post-review waited for me to say the review was posted. The chat can say posted before GitHub has the review. Version 2 always runs gh pr view. The pass mark is the review on the PR. My own posted message does not count.

The same limit showed up in a unit test. On #49 I wanted a test where two score updates both stay. The test ran on PGlite. PGlite has one connection. The two updates ran one after the other. Both stayed. The old code would have passed that test too. The old code read the score and then wrote it back. A lost update needs two connections at the same time. This test cannot open two. I renamed the test. The new name says the two writers run one after another. The comment says the test cannot catch a lost update.

A green test means the case in the test passed. It does not mean the rule is right. Claude wrote many of the tests and the code in the same session. The tests match the code. When the rule was wrong, the tests were wrong in the same way. The miss showed up when a person asked a question the test did not ask.
