import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HomeRepos } from './home-repos'

describe('HomeRepos', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows one line when the user has no repos', () => {
    render(<HomeRepos repos={[]} />)

    expect(screen.getByText('No repos yet.')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('links each whole row to its repo page, in the order given, with the file count', () => {
    render(
      <HomeRepos
        repos={[
          { id: 'r2', owner: 'octo', name: 'new', fileCount: 1 },
          { id: 'r1', owner: 'octo', name: 'old', fileCount: 42 },
        ]}
      />,
    )

    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/repos/r2', '/repos/r1'])
    expect(links.map((link) => link.textContent)).toEqual(['octo/new1 file', 'octo/old42 files'])
  })
})
