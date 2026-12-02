import { expect, test } from '@playwright/test'

const urlError = 'Expected a URL like https://github.com/{owner}/{repo}'

test.describe('import page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/import')
  })

  test('shows the import form', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Import a GitHub repo' })).toBeVisible()
    await expect(page.getByLabel('GitHub repository URL')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Import' })).toBeEnabled()
  })

  for (const badUrl of ['http://github.com/a/b', 'https://gitlab.com/a/b']) {
    test(`rejects ${badUrl} before calling GitHub`, async ({ page }) => {
      await page.getByLabel('GitHub repository URL').fill(badUrl)
      await page.getByRole('button', { name: 'Import' }).click()

      await expect(page.getByText(urlError)).toBeVisible()
      await expect(page.getByText(/files? kept/)).toHaveCount(0)
    })
  }
})
