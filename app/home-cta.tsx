import Link from 'next/link'
import { connection } from 'next/server'
import { auth, signIn } from '@/lib/auth/auth'

const primary =
  'inline-flex items-center rounded-md bg-foreground px-5 py-2.5 font-medium text-background hover:opacity-90'

/** Shown while the session is read, so the rest of the page can prerender. */
export function HomeCtaFallback() {
  return <div className="h-11" aria-hidden />
}

/** Signed in: go import a repo. Signed out: start GitHub sign in. */
export async function HomeCta() {
  await connection()
  const session = await auth()

  if (session?.user) {
    return (
      <Link href="/import" className={primary}>
        Import a repo
      </Link>
    )
  }

  return (
    <form
      action={async () => {
        'use server'
        await signIn('github', { redirectTo: '/import' })
      }}
    >
      <button type="submit" className={primary}>
        Get started with GitHub
      </button>
    </form>
  )
}
