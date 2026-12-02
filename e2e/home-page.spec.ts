import { expect, test } from '@playwright/test'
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

test('signed in home page links to import a repo', async ({ context, page, baseURL }) => {
  await signInAsTestUser(context, baseURL!)
  await page.goto('/')

  await page.getByRole('link', { name: 'Import a repo' }).click()

  await expect(page).toHaveURL(/\/import$/)
})
