import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CitationLinks } from './citation-links'

const SHA = '0123456789abcdef0123456789abcdef01234567'

describe('CitationLinks', () => {
  afterEach(cleanup)

  it('links to the pinned commit, so the lines match the code the agent read', () => {
    render(
      <CitationLinks
        owner="own"
        name="app"
        commitSha={SHA}
        citations={[{ path: 'src/auth.ts', startLine: 2, endLine: 4 }]}
      />,
    )

    expect(screen.getByRole('link').getAttribute('href')).toBe(
      `https://github.com/own/app/blob/${SHA}/src/auth.ts#L2-L4`,
    )
  })

  it.each(['', 'main', '../../x'])('falls back to HEAD for an unpinned value %j', (commitSha) => {
    render(
      <CitationLinks owner="own" name="app" commitSha={commitSha} citations={[{ path: 'a.ts' }]} />,
    )

    expect(screen.getByRole('link').getAttribute('href')).toBe(
      'https://github.com/own/app/blob/HEAD/a.ts',
    )
  })
})
