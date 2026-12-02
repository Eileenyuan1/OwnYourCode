import type { RepoFile } from '@/lib/rules/repo-import'

// Lives outside actions.ts because a 'use server' file may only export async functions.
export type ImportState =
  | { status: 'idle' }
  | { status: 'error'; error: string }
  | {
      status: 'success'
      repoId: string
      /** True when this user had already imported the repo and the saved record was reused. */
      reused: boolean
      owner: string
      repo: string
      files: RepoFile[]
    }

export const initialImportState: ImportState = { status: 'idle' }
