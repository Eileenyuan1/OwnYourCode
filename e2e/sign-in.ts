import type { BrowserContext } from '@playwright/test'
import { encode } from 'next-auth/jwt'
import { e2eAuthSecret } from '../playwright.config'

const cookieName = 'authjs.session-token'

/** Signs the browser in as a test user without going through GitHub. */
export async function signInAsTestUser(context: BrowserContext, baseURL: string) {
  const value = await encode({
    token: { sub: 'e2e-user', name: 'E2E' },
    secret: e2eAuthSecret,
    salt: cookieName,
  })
  await context.addCookies([{ name: cookieName, value, url: baseURL }])
}
