import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { KnowledgeMapView } from './knowledge-map-view'

describe('KnowledgeMapView', () => {
  afterEach(cleanup)

  it('lists each topic with citations linked to the lines on GitHub', () => {
    render(
      <KnowledgeMapView
        repoId="repo1"
        owner="own"
        name="app"
        commitSha="0123456789abcdef0123456789abcdef01234567"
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
    const hrefs = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
      .filter((href) => href?.startsWith('https://'))
    expect(hrefs).toEqual([
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/auth.ts#L3-L9',
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/a%20b.ts#L4',
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/README.md',
    ])
  })

  it('links each topic to its Learn page by position (F4)', () => {
    const topic = { title: 'T', summary: 's', citations: [] }
    render(
      <KnowledgeMapView
        repoId="repo1"
        owner="own"
        name="app"
        commitSha="0123456789abcdef0123456789abcdef01234567"
        topics={[topic, topic]}
      />,
    )

    const learn = screen.getAllByRole('link', { name: /learn/i })
    expect(learn.map((a) => a.getAttribute('href'))).toEqual([
      '/repos/repo1/learn/0',
      '/repos/repo1/learn/1',
    ])
  })

  it('renders model text as plain text, not HTML', () => {
    render(
      <KnowledgeMapView
        repoId="repo1"
        owner="own"
        name="app"
        commitSha="0123456789abcdef0123456789abcdef01234567"
        topics={[{ title: '<img src=x onerror=alert(1)>', summary: 's', citations: [] }]}
      />,
    )

    expect(screen.getByRole('heading').textContent).toBe('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
  })
})
