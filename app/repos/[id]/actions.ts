'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/current-user'
import { getDb } from '@/lib/db/client'
import { createKnowledgeMapStore } from '@/lib/db/knowledge-maps'
import { createRepoStore } from '@/lib/db/repos'
import { fetchFileContents } from '@/lib/github/fetch-file-contents'
import { generateKnowledgeMap } from '@/lib/services/generate-knowledge-map'
import { createKnowledgeMap } from '@/lib/services/knowledge-map'
import type { MapState } from './map-state'

const FAILED = 'Could not build the knowledge map. Please try again.'

/** Generates (once) and saves the knowledge map for one of the user's repos (F3). */
export async function generateKnowledgeMapAction(repoId: string): Promise<MapState> {
  const user = await getCurrentUser()
  if (!user) {
    // A09: log the denial without user data or tokens.
    console.warn('access denied: generateKnowledgeMapAction without a session')
    return { status: 'error', error: 'Please sign in first.' }
  }
  // The argument comes from the client: accept only a plain id string (A01 hardening).
  if (typeof repoId !== 'string' || !/^[a-z0-9]{1,64}$/.test(repoId)) {
    return { status: 'error', error: 'Repo not found.' }
  }
  // TODO(#26): apply a per user rate limit before calling GitHub or Claude.

  try {
    const db = getDb()
    // A01: the service loads the repo only under the signed in user's id.
    const result = await createKnowledgeMap(user.id, repoId, {
      repos: createRepoStore(db),
      maps: createKnowledgeMapStore(db),
      fetchFileContents: (owner, name, paths) => fetchFileContents(owner, name, paths),
      generate: (repo) => generateKnowledgeMap(repo),
    })
    if (!result.ok) {
      if (result.notFound)
        console.warn('access denied: knowledge map for a repo the user does not own')
      return { status: 'error', error: result.error }
    }
  } catch (error) {
    // A05 and A09: log only the error type; messages can hold query details.
    console.error(
      `generateKnowledgeMapAction failed (${error instanceof Error ? error.name : 'unknown'})`,
    )
    return { status: 'error', error: FAILED }
  }

  // Re-render the page so it shows the saved map.
  refresh()
  return { status: 'idle' }
}
