export type CurrentUser = { id: string; name: string | null }

/** The signed in user, or null. Use in every server action and route (OWASP A01). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  throw new Error('not implemented')
}
