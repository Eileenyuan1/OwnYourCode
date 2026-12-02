import type { NextAuthConfig } from 'next-auth'

/** Auth.js callbacks, kept apart from auth.ts so they can be unit tested. */
export const authCallbacks = {
  jwt({ token }) {
    return token
  },
  session({ session, token }) {
    if (token.sub) session.user.id = token.sub
    return session
  },
} satisfies NextAuthConfig['callbacks']
