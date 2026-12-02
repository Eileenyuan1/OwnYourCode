import NextAuth from 'next-auth'
import GitHub from 'next-auth/providers/github'
import { authCallbacks } from '@/lib/auth/callbacks'

// Reads AUTH_SECRET, AUTH_GITHUB_ID, and AUTH_GITHUB_SECRET from env.
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [GitHub],
  // Explicit so adding a database adapter later doesn't silently switch strategies.
  session: { strategy: 'jwt' },
  callbacks: authCallbacks,
})
