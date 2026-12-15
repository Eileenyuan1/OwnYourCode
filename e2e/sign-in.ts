import type { BrowserContext } from '@playwright/test'
import { encode } from 'next-auth/jwt'
import { e2eAuthSecret } from '../playwright.config'

const cookieName = 'authjs.session-token'

export type TestUser = { sub: string; name: string }

const DEFAULT_USER: TestUser = { sub: 'e2e-user', name: 'E2E' }

/** Signs the browser in as a test user without going through GitHub. */
export async function signInAsTestUser(
  context: BrowserContext,
  baseURL: string,
  user: TestUser = DEFAULT_USER,
) {
  const value = await encode({
    token: { sub: user.sub, name: user.name },
    secret: e2eAuthSecret,
    salt: cookieName,
  })
  await context.addCookies([{ name: cookieName, value, url: baseURL }])
}
