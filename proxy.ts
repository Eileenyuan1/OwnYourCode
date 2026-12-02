import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/auth'
import { getSignInRedirect } from '@/lib/rules/route-access'

// Optimistic check from the session cookie. Server actions and routes still call getCurrentUser.
export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl
  const redirectTo = getSignInRedirect(pathname, search, !!req.auth)
  if (redirectTo) return NextResponse.redirect(new URL(redirectTo, req.nextUrl))
})

export const config = {
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico).*)'],
}
