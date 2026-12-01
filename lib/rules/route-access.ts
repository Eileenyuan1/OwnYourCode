const PROTECTED_PREFIXES = ['/import', '/repos', '/sessions']

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

/**
 * Where to send a request for `pathname` (with `search`, e.g. "?a=1"), or null to let it through.
 * Repo and session pages need a signed in user (PRD F1).
 */
export function getSignInRedirect(
  pathname: string,
  search: string,
  signedIn: boolean,
): string | null {
  if (signedIn || !isProtected(pathname)) return null
  return `/api/auth/signin?callbackUrl=${encodeURIComponent(pathname + search)}`
}
