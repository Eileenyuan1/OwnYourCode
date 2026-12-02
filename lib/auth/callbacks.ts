import type { NextAuthConfig } from 'next-auth'

/** Auth.js callbacks, kept apart from auth.ts so they can be unit tested. */
export const authCallbacks = {
  jwt({ token, account }) {
    // Without a database adapter Auth.js makes a new random user id on every sign in.
    // The GitHub account id is stable, so data and access checks can key on it.
    if (account?.provider === 'github') token.sub = account.providerAccountId
    return token
  },
  session({ session, token }) {
    if (token.sub) session.user.id = token.sub
    return session
  },
} satisfies NextAuthConfig['callbacks']
