import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LessonView } from './lesson-view'

describe('LessonView', () => {
  afterEach(cleanup)

  it('shows the explanation in paragraphs with citations linked to GitHub', () => {
    render(
      <LessonView
        owner="own"
        name="app"
        commitSha="0123456789abcdef0123456789abcdef01234567"
        explanation={'First part.\n\nSecond part.'}
        citations={[{ path: 'src/auth.ts', startLine: 2, endLine: 5 }, { path: 'README.md' }]}
      />,
    )

    expect(screen.getByText('First part.')).toBeTruthy()
    expect(screen.getByText('Second part.')).toBeTruthy()
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/auth.ts#L2-L5',
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/README.md',
    ])
  })

  it('renders model text as plain text, not HTML (A03)', () => {
    render(
      <LessonView
        owner="o"
        name="r"
        commitSha=""
        explanation="<img src=x onerror=alert(1)>"
        citations={[]}
      />,
    )

    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(document.querySelector('img')).toBeNull()
  })
})
