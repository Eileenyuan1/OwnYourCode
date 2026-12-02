import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { KnowledgeMapView } from './knowledge-map-view'

describe('KnowledgeMapView', () => {
  afterEach(cleanup)

  it('lists each topic with citations linked to the lines on GitHub', () => {
    render(
      <KnowledgeMapView
        owner="own"
        name="app"
        topics={[
          {
            title: 'Auth',
            summary: 'JWT sessions.',
            citations: [
              { path: 'src/auth.ts', startLine: 3, endLine: 9 },
              { path: 'src/a b.ts', startLine: 4, endLine: 4 },
              { path: 'README.md' },
            ],
          },
        ]}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Auth' })).toBeTruthy()
    expect(screen.getByText('JWT sessions.')).toBeTruthy()
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      'https://github.com/own/app/blob/HEAD/src/auth.ts#L3-L9',
      'https://github.com/own/app/blob/HEAD/src/a%20b.ts#L4',
      'https://github.com/own/app/blob/HEAD/README.md',
    ])
  })

  it('renders model text as plain text, not HTML', () => {
    render(
      <KnowledgeMapView
        owner="own"
        name="app"
        topics={[{ title: '<img src=x onerror=alert(1)>', summary: 's', citations: [] }]}
      />,
    )

    expect(screen.getByRole('heading').textContent).toBe('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
  })
})
