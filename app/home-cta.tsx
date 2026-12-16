import Link from 'next/link'
import { connection } from 'next/server'
import { signIn } from '@/lib/auth/auth'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createRepoStore } from '@/lib/db/repos'
import { HomeRepos } from './home-repos'

const primary =
  'inline-flex items-center rounded-md bg-foreground px-5 py-2.5 font-medium text-background hover:opacity-90'

/** Shown while the session is read, so the rest of the page can prerender. */
export function HomeCtaFallback() {
  return <div className="h-11" aria-hidden />
}

/** Signed in: go import a repo, then the saved repos. Signed out: start GitHub sign in. */
export async function HomeCta() {
  await connection()
  const user = await getCurrentUser()

  if (user) {
    // A01: listForUser filters by the signed in user's id and never selects file content.
    const repos = await createRepoStore(getDb()).listForUser(user.id)
    return (
      <>
        <Link href="/import" className={primary}>
          Import a repo
        </Link>
        <HomeRepos repos={repos} />
      </>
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
