import { expect, test } from '@playwright/test'
import { REPOS, USERS, hasDatabase } from './seed'
import { signInAsTestUser } from './sign-in'

test('signed out home page explains the product and offers GitHub sign in', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Explain the code you shipped.')
  for (const feature of ['Learn mode', 'AI mock interview', 'Peer mock', 'Mastery tracking']) {
    await expect(page.getByRole('heading', { name: feature })).toBeVisible()
  }
  await expect(page.getByRole('button', { name: 'Get started with GitHub' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Import a repo' })).toHaveCount(0)
})

test.describe('signed in home page', () => {
  // The signed in home page lists the user's repos, so it reads the database.
  test.skip(!hasDatabase && !process.env.CI, 'needs E2E_DATABASE_URL (CI provides a Postgres)')

  test('links to import a repo and says when there are no repos yet', async ({
    context,
    page,
    baseURL,
  }) => {
    await signInAsTestUser(context, baseURL!)
    await page.goto('/')

    await expect(page.getByText('No repos yet.')).toBeVisible()
    await page.getByRole('link', { name: 'Import a repo' }).click()

    await expect(page).toHaveURL(/\/import$/)
  })

  test("lists only this user's repos above the features, each row opening its repo", async ({
    context,
    page,
    baseURL,
  }) => {
    await signInAsTestUser(context, baseURL!, USERS.aiCandidate)
    await page.goto('/')

    const repos = page.getByRole('region', { name: 'Your repos' }).getByRole('link')
    await expect(repos).toHaveCount(1)
    await expect(repos).toHaveText(`e2e-owner/${REPOS.ai.id}2 files`)
    await expect(page.getByText(REPOS.peer.id)).toHaveCount(0)
    await expect(page.getByText('No repos yet.')).toHaveCount(0)

    // Order: the button, then the repos, then "What you can do", then "How it works".
    const order = await page
      .locator('main')
      .evaluate((main) =>
        ['Import a repo', 'Your repos', 'What you can do', 'How it works'].map((text) =>
          (main.textContent ?? '').indexOf(text),
        ),
      )
    expect(order.every((index) => index >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)

    await repos.first().click()
    await expect(page).toHaveURL(new RegExp(`/repos/${REPOS.ai.id}$`))
  })
})
