import { expect, test } from '@playwright/test'
import { REPOS, USERS, hasDatabase, resetRateLimits } from './seed'
import { signInAsTestUser } from './sign-in'

// PRD F5, end to end against a production build. Questions and verdicts come from the fake
// Anthropic API (e2e/fake-anthropic.mjs): an answer saying "not sure" is unclear and gets one
// follow-up, every other answer is consistent.
test.skip(!hasDatabase && !process.env.CI, 'needs E2E_DATABASE_URL (CI provides a Postgres)')

test.beforeEach(() => resetRateLimits(USERS.aiCandidate.sub))

test('candidate starts an AI mock, answers, gets one follow-up, and sees the report', async ({
  context,
  page,
  baseURL,
}) => {
  test.setTimeout(120_000)
  await signInAsTestUser(context, baseURL!, USERS.aiCandidate)

  await page.goto(`/repos/${REPOS.ai.id}`)
  await page.getByRole('button', { name: 'Start AI mock interview' }).click()
  await expect(page).toHaveURL(/\/ai-mocks\/[a-z0-9]+$/)

  const answerBox = page.getByRole('textbox', { name: 'Your answer' })
  const submit = async (text: string) => {
    await answerBox.fill(text)
    await page.getByRole('button', { name: 'Submit answer' }).click()
  }

  const back = page.getByRole('navigation', { name: 'Back' })
  await expect(back.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
  await expect(back.getByRole('link', { name: `← e2e-owner/${REPOS.ai.id}` })).toHaveAttribute(
    'href',
    `/repos/${REPOS.ai.id}`,
  )
  const sessionPath = new URL(page.url()).pathname

  // Question 1: a vague answer opens exactly one follow-up.
  await expect(page.getByText('Question 1 of 5')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'AI question 1?' })).toBeVisible()
  await submit('I am not sure, something with tokens.')
  await expect(page.getByText('Follow-up on question 1 of 5')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Which file signs the token?' })).toBeVisible()
  await submit('src/auth.ts signs it with jwt.sign.')

  // Questions 2 to 5.
  for (let n = 2; n <= 5; n++) {
    await expect(page.getByText(`Question ${n} of 5`)).toBeVisible()
    await submit(`Answer ${n}: it is in src/auth.ts.`)
  }

  // The report: every question scored once by its final verdict (§5.2), with its points.
  await expect(page.getByRole('heading', { name: /AI mock report/ })).toBeVisible()
  const questions = page.getByRole('listitem', { name: /^Question \d$/ })
  await expect(questions).toHaveCount(5)
  await expect(page.getByText('Score: +10 (Consistent)')).toHaveCount(5)
  await expect(questions.first().getByText('Unclear')).toBeVisible()
  await expect(page.getByText('No answer contradicted the code.')).toBeVisible()
  await expect(questions.first().getByRole('link', { name: 'src/auth.ts:1' })).toHaveAttribute(
    'href',
    /\/blob\/0123456789abcdef0123456789abcdef01234567\/src\/auth\.ts#L1$/,
  )

  // From the report back to the repo page, where the completed session still opens its report.
  await back.getByRole('link', { name: `← e2e-owner/${REPOS.ai.id}` }).click()
  await expect(page).toHaveURL(new RegExp(`/repos/${REPOS.ai.id}$`))
  await page.locator(`a[href="${sessionPath}"]`).click()
  await expect(page.getByRole('heading', { name: /AI mock report/ })).toBeVisible()
  await back.getByRole('link', { name: 'Back to home' }).click()
  await expect(page).toHaveURL(/\/$/)
})
