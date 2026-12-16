import { expect, test } from '@playwright/test'
import { REPOS, USERS, hasDatabase, resetRateLimits } from './seed'
import { signInAsTestUser } from './sign-in'

// PRD F7 and §5.4, end to end against a production build. The AI that writes the questions is
// the fake Anthropic API (e2e/fake-anthropic.mjs).
test.skip(!hasDatabase && !process.env.CI, 'needs E2E_DATABASE_URL (CI provides a Postgres)')

test.beforeEach(() => resetRateLimits(USERS.peerCandidate.sub))

test('candidate creates a peer mock, the interviewer joins, rates, and completes, and the candidate sees the result', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)

  // Candidate: create the session and copy the invite link.
  const candidateContext = await browser.newContext()
  await signInAsTestUser(candidateContext, baseURL!, USERS.peerCandidate)
  const candidate = await candidateContext.newPage()
  await candidate.goto(`/repos/${REPOS.peer.id}`)
  await candidate.getByRole('button', { name: 'Create peer mock' }).click()
  const inviteUrl = await candidate.getByLabel('Invite link').inputValue()
  expect(inviteUrl).toMatch(/\/peer\/[0-9a-f]{64}$/)
  await candidate.getByRole('link', { name: 'Open the session' }).click()
  await expect(candidate).toHaveURL(/\/peer-mocks\/[a-z0-9]+$/)
  const sessionPath = new URL(candidate.url()).pathname

  // Before completion the candidate sees the questions but no reference answers (§5.4).
  await expect(candidate.getByRole('heading', { name: '1. Peer question 1?' })).toBeVisible()
  await expect(candidate.getByText('Reference answer:')).toHaveCount(0)

  // Interviewer: join through the invite link in a separate signed in browser.
  const interviewerContext = await browser.newContext()
  await signInAsTestUser(interviewerContext, baseURL!, USERS.interviewer)
  const interviewer = await interviewerContext.newPage()
  await interviewer.goto(new URL(inviteUrl).pathname)
  await interviewer.getByRole('button', { name: 'Join as interviewer' }).click()
  await expect(interviewer).toHaveURL(new RegExp(`${sessionPath}$`))
  await expect(interviewer.getByText('Reference answer:')).toHaveCount(5)
  // §5.4: the interviewer gets the home link only, never a link to the candidate's repo.
  const interviewerBack = interviewer.getByRole('navigation', { name: 'Back' })
  await expect(interviewerBack.getByRole('link')).toHaveText(['Back to home'])

  // Rate each question: two correct, one partial, two incorrect, with a note on the first.
  const ratings = ['correct', 'partial', 'incorrect', 'correct', 'incorrect'] as const
  for (const [i, rating] of ratings.entries()) {
    const item = interviewer.getByRole('listitem').filter({
      has: interviewer.getByRole('heading', { name: `${i + 1}. Peer question ${i + 1}?` }),
    })
    await item.getByLabel(rating, { exact: true }).check()
    if (i === 0) await item.getByLabel('Note').fill('Clear and specific.')
    await item.getByRole('button', { name: 'Save rating' }).click()
    await expect(item.getByRole('button', { name: 'Update rating' })).toBeVisible()
  }
  await interviewer.getByRole('button', { name: 'Complete peer mock' }).click()
  await expect(interviewer.getByRole('button', { name: 'Complete peer mock' })).toHaveCount(0)

  // Candidate: after completion, the ratings, the note, and the reference answers.
  await candidate.reload()
  await expect(candidate.getByText('Reference answer:')).toHaveCount(5)
  await expect(candidate.getByText('Reference answer 1.')).toBeVisible()
  await expect(candidate.getByText(/Clear and specific\./)).toBeVisible()
  await expect(candidate.getByText('partial', { exact: true })).toBeVisible()
  await expect(candidate.getByText('incorrect', { exact: true })).toHaveCount(2)

  // The candidate can go back to the repo page from the finished session.
  const candidateBack = candidate.getByRole('navigation', { name: 'Back' })
  await expect(candidateBack.getByRole('link', { name: 'Back to home' })).toHaveAttribute(
    'href',
    '/',
  )
  await candidateBack.getByRole('link', { name: `← e2e-owner/${REPOS.peer.id}` }).click()
  await expect(candidate).toHaveURL(new RegExp(`/repos/${REPOS.peer.id}$`))

  await candidateContext.close()
  await interviewerContext.close()
})
