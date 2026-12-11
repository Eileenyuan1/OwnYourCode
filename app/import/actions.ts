'use server'

import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createRateLimitStore } from '@/lib/db/rate-limits'
import { lazyRepoStore } from '@/lib/db/repos'
import { fetchRepoTree } from '@/lib/github/fetch-repo-tree'
import { parseGitHubUrl } from '@/lib/rules/repo-import'
import { importRepoForUser, type ImportRepoForUserResult } from '@/lib/services/import-repo'
import { withRateLimit, type RateLimitedResult } from '@/lib/services/rate-limit'
import type { ImportState } from './import-state'

const MAX_URL_LENGTH = 500
const SAVE_FAILED = 'Could not save this repo. Please try again.'

export async function importRepoAction(
  _prevState: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const user = await getCurrentUser()
  if (!user) {
    // A09: log the denial without user data or tokens.
    console.warn('access denied: importRepoAction without a session')
    return { status: 'error', error: 'Please sign in to import a repo.' }
  }
  const url = formData.get('url')
  if (typeof url !== 'string' || url.trim() === '') {
    return { status: 'error', error: 'Please paste a GitHub repository URL.' }
  }
  if (url.length > MAX_URL_LENGTH) {
    return { status: 'error', error: 'That URL is too long.' }
  }

  // Checked before the rate limit, so a bad URL spends no quota and needs no database.
  const parsed = parseGitHubUrl(url.trim())
  if (!parsed.ok) return { status: 'error', error: parsed.error }

  const token = process.env.GITHUB_TOKEN || undefined
  let limited: RateLimitedResult<ImportRepoForUserResult>
  try {
    // #26: imports spend the shared GITHUB_TOKEN quota, so each user is limited first.
    limited = await withRateLimit(user.id, 'import', createRateLimitStore(getDb), () =>
      // A01: the repo is saved and looked up only under the signed in user's id.
      importRepoForUser(user.id, url.trim(), {
        fetchRepoTree: (owner, repo) => fetchRepoTree(owner, repo, { token }),
        repos: lazyRepoStore(getDb),
      }),
    )
  } catch (error) {
    // A05 and A09: no stack trace to the user; log only the error type, never the
    // message, which can carry query details or the connection string.
    console.error(
      `importRepoAction: save failed (${error instanceof Error ? error.name : 'unknown'})`,
    )
    return { status: 'error', error: SAVE_FAILED }
  }
  if (!limited.ok) return { status: 'error', error: limited.error }
  const result = limited.value
  if (!result.ok) return { status: 'error', error: result.error }

  // Return only what the page renders.
  const { repo, reused } = result
  return {
    status: 'success',
    repoId: repo.id,
    reused,
    owner: repo.owner,
    repo: repo.name,
    files: repo.files.map(({ path, size }) => ({ path, size })),
  }
}
