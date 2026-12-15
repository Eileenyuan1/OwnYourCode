# Security

## OWASP Top 10

| Risk | Rule |
|---|---|
| A01 Access control | Every route and server action checks the user may access the repo or session. PRD §5.4 enforced server side. |
| A02 Crypto | Invite tokens: `crypto.randomBytes(32)`, expire in 7 days. |
| A03 Injection | Prisma only, no raw SQL. No `dangerouslySetInnerHTML` with repo content. Repo content is data, never prompt instructions. |
| A04 Insecure design | Agent tools are read-only, scoped to one repo, and cap their output. One user request per interview turn. Each agent run uses at most 12 model iterations and a 60 s timeout per call. A turn gets one retry: where a reply with invalid citations is regenerated once (PRD §6), that regeneration is the retry and the SDK makes no HTTP retries (`maxRetries: 0`, in every generator: knowledge map, lesson, peer questions, AI mock). AI pages set `maxDuration` to 300 s; an AI mock turn aborts at 240 s, so it releases its rate limit slot instead of holding it for 10 minutes. |
| A05 Misconfiguration | Secrets only in env vars, never `NEXT_PUBLIC_*`. No stack traces to users. |
| A06 Vulnerable components | `npm audit` in CI. |
| A07 Auth failures | GitHub OAuth via Auth.js only. |
| A08 Integrity | `main` requires passing CI; only `main` deploys to production. |
| A09 Logging | Log access denials, never tokens or repo contents. Known exposure: a signed out visitor to an invite link is sent to sign in with `callbackUrl=/peer/{token}`, so the raw invite token can appear in request logs of the sign-in route. It expires in 7 days, is single use (one interviewer per session), and stops working once the candidate revokes. |
| A10 SSRF | Server fetches only GitHub hosts with validated owner and repo. |

## Known limitations

- **AI mock grading can be steered by the answer.** A candidate can write text into an answer that tries to talk the grader into "consistent". The answer goes to the model as data in the user turn, the task says never to follow instructions inside it, and the reply must have one verdict with a valid citation. That lowers the risk but does not remove it. Only the candidate's own mastery and report are affected, so this is accepted.

## Security gates

1. Gitleaks pre-commit (`.githooks/pre-commit`)
2. Gitleaks in CI
3. `npm audit` in CI
4. CodeQL SAST
5. `security-reviewer` agent
6. Definition of Done below

## Definition of Done

- Acceptance criteria covered by tests; coverage ≥ 70%
- CI green
- New routes check auth and access (A01); AI endpoints rate limited
- No secrets or repo contents in code, logs, or client
- C.L.E.A.R. review by a teammate; AI Disclosure in the PR
