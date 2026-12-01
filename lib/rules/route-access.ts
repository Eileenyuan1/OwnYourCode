/**
 * Where to send a request for `pathname` (with `search`, e.g. "?a=1"), or null to let it through.
 * Repo and session pages need a signed in user (PRD F1).
 */
export function getSignInRedirect(
  _pathname: string,
  _search: string,
  _signedIn: boolean,
): string | null {
  throw new Error('not implemented')
}
