import { connection } from 'next/server'
import { auth, signIn, signOut } from '@/lib/auth/auth'

const buttonClass = 'rounded border border-current px-3 py-1 text-sm'

const headerClass = 'flex items-center justify-between border-b px-6 py-3'
const brand = <span className="font-semibold">OwnYourCode</span>

/** Shown while the session is read, so pages can still prerender. */
export function SiteHeaderFallback() {
  return <header className={headerClass}>{brand}</header>
}

// Sign in and sign out are the only account actions (PRD F1).
export async function SiteHeader() {
  // The session is per request; Auth.js uses crypto, which must not run during prerender.
  await connection()
  const session = await auth()
  const user = session?.user

  return (
    <header className={headerClass}>
      {brand}
      {user ? (
        <form
          className="flex items-center gap-3"
          action={async () => {
            'use server'
            await signOut({ redirectTo: '/' })
          }}
        >
          <span className="text-sm">{user.name}</span>
          <button type="submit" className={buttonClass}>
            Sign out
          </button>
        </form>
      ) : (
        <form
          action={async () => {
            'use server'
            await signIn('github')
          }}
        >
          <button type="submit" className={buttonClass}>
            Sign in with GitHub
          </button>
        </form>
      )}
    </header>
  )
}
