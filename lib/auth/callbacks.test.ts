import { describe, expect, it } from 'vitest'
import { authCallbacks } from './callbacks'

type JwtParams = Parameters<typeof authCallbacks.jwt>[0]
type SessionParams = Parameters<typeof authCallbacks.session>[0]

describe('authCallbacks.jwt', () => {
  it('uses the GitHub account id as the stable user id on sign in', () => {
    // Without a database adapter Auth.js gives the user a new random id on every sign in.
    const token = authCallbacks.jwt({
      token: { sub: 'random-uuid-1' },
      account: { provider: 'github', providerAccountId: '12345', type: 'oauth' },
    } as JwtParams)

    expect(token.sub).toBe('12345')
  })

  it('keeps the id on later requests, which have no account', () => {
    const token = authCallbacks.jwt({ token: { sub: '12345' }, account: null } as JwtParams)

    expect(token.sub).toBe('12345')
  })
})

describe('authCallbacks.session', () => {
  it('copies the stable id onto session.user', () => {
    const session = authCallbacks.session({
      session: { user: { name: 'Student' }, expires: '2099-01-01' },
      token: { sub: '12345' },
    } as unknown as SessionParams)

    expect(session.user.id).toBe('12345')
  })
})
