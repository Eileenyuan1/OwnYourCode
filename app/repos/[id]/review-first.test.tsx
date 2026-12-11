import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ReviewFirst } from './review-first'

describe('ReviewFirst (PRD F6, #12)', () => {
  afterEach(cleanup)

  it('lists each weak topic with its score, linked to its lesson', () => {
    render(
      <ReviewFirst
        repoId="repo1"
        topics={[
          { id: 't2', title: 'Database', position: 1, score: 0, attempts: 1 },
          { id: 't3', title: 'API', position: 2, score: 23, attempts: 3 },
        ]}
      />,
    )

    const section = screen.getByRole('region', { name: 'Review these first' })
    const items = within(section).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/Database.*0/),
      expect.stringMatching(/API.*23/),
    ])
    expect(within(items[0]).getByRole('link', { name: 'Database' }).getAttribute('href')).toBe(
      '/repos/repo1/learn/1',
    )
    expect(within(items[1]).getByRole('link', { name: 'API' }).getAttribute('href')).toBe(
      '/repos/repo1/learn/2',
    )
  })

  it('shows nothing when no topic is weak', () => {
    const { container } = render(<ReviewFirst repoId="repo1" topics={[]} />)

    expect(container.innerHTML).toBe('')
  })
})
