import { describe, expect, it } from 'vitest'
import { getSignInRedirect } from './route-access'

describe('getSignInRedirect', () => {
  describe('sends signed out users on every non-public page to sign in (protected by default)', () => {
    it.each([
      ['/importer', '', '/api/auth/signin?callbackUrl=%2Fimporter'],
      ['/mastery', '', '/api/auth/signin?callbackUrl=%2Fmastery'],
      ['/import', '', '/api/auth/signin?callbackUrl=%2Fimport'],
      ['/import/', '', '/api/auth/signin?callbackUrl=%2Fimport%2F'],
      ['/repos/abc', '', '/api/auth/signin?callbackUrl=%2Frepos%2Fabc'],
      ['/sessions/123', '', '/api/auth/signin?callbackUrl=%2Fsessions%2F123'],
      ['/import', '?url=x', '/api/auth/signin?callbackUrl=%2Fimport%3Furl%3Dx'],
    ])('%s%s', (pathname, search, expected) => {
      expect(getSignInRedirect(pathname, search, false)).toBe(expected)
    })
  })

  describe('lets signed out users open public pages', () => {
    it.each(['/', '/api/auth/signin', '/api/auth/callback/github'])('%s', (pathname) => {
      expect(getSignInRedirect(pathname, '', false)).toBeNull()
    })
  })

  describe('lets signed in users open every page', () => {
    it.each(['/', '/import', '/repos/abc', '/sessions/123'])('%s', (pathname) => {
      expect(getSignInRedirect(pathname, '', true)).toBeNull()
    })
  })
})
