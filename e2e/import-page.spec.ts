import { expect, test } from '@playwright/test'
import { signInAsTestUser } from './sign-in'

const urlError = 'Expected a URL like https://github.com/{owner}/{repo}'

test('signed out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/import')

  await expect(page).toHaveURL(/\/api\/auth\/signin\?callbackUrl=%2Fimport/)
})

test('signed out visitors see the sign in button', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible()
})

test.describe('import page when signed in', () => {
  test.beforeEach(async ({ context, page, baseURL }) => {
    await signInAsTestUser(context, baseURL!)
    await page.goto('/import')
  })

  test('shows the import form and the signed in user', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Import a GitHub repo' })).toBeVisible()
    await expect(page.getByLabel('GitHub repository URL')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Import' })).toBeEnabled()
    await expect(page.getByText('E2E', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  })

  for (const badUrl of ['http://github.com/a/b', 'https://gitlab.com/a/b']) {
    test(`rejects ${badUrl} before calling GitHub`, async ({ page }) => {
      await page.getByLabel('GitHub repository URL').fill(badUrl)
      await page.getByRole('button', { name: 'Import' }).click()

      await expect(page.getByText(urlError)).toBeVisible()
      await expect(page.getByText(/files? kept/)).toHaveCount(0)
    })
  }

  test('signing out returns to the home page', async ({ page }) => {
    await page.getByRole('button', { name: 'Sign out' }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible()
  })
})
