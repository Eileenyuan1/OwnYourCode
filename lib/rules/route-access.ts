// Every page needs a signed in user except these (PRD F1). New pages are protected by default.
const PUBLIC_PATHS = ['/']
const PUBLIC_PREFIXES = ['/api/auth']

function isPublic(pathname: string): boolean {
  return (
    PUBLIC_PATHS.includes(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  )
}

/**
 * Where to send a request for `pathname` (with `search`, e.g. "?a=1"), or null to let it through.
 */
export function getSignInRedirect(
  pathname: string,
  search: string,
  signedIn: boolean,
): string | null {
  if (signedIn || isPublic(pathname)) return null
  return `/api/auth/signin?callbackUrl=${encodeURIComponent(pathname + search)}`
}
