import NextAuth from 'next-auth'
import GitHub from 'next-auth/providers/github'

// Reads AUTH_SECRET, AUTH_GITHUB_ID, and AUTH_GITHUB_SECRET from env.
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [GitHub],
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub
      return session
    },
  },
})
