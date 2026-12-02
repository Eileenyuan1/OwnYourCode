import { auth } from '@/lib/auth/auth'

export type CurrentUser = { id: string; name: string | null }

/** The signed in user, or null. Use in every server action and route (OWASP A01). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth()
  const id = session?.user?.id
  if (!id) return null
  return { id, name: session.user?.name ?? null }
}
