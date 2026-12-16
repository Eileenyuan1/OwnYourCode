import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { FileTree, formatSize } from './file-tree'

const files = [
  { path: 'README.md', size: 10 },
  { path: 'src/a.ts', size: 2048 },
  { path: 'src/lib/auth.ts', size: 300 },
  { path: 'src/lib/deep/x.ts', size: 1 },
]

describe('FileTree', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows root files and first level folders open, deeper folders closed', () => {
    render(<FileTree files={files} />)

    expect(screen.getByText('README.md')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'src/' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('a.ts')).toBeTruthy()
    const lib = screen.getByRole('button', { name: 'lib/' })
    expect(lib.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('auth.ts')).toBeNull()
  })

  it('shows each file with its name and size', () => {
    render(<FileTree files={files} />)

    const row = screen.getByText('a.ts').closest('li')
    expect(row?.textContent).toBe('a.ts2.0 KB')
  })

  it('expands and collapses a folder on click', () => {
    render(<FileTree files={files} />)
    const lib = screen.getByRole('button', { name: 'lib/' })

    fireEvent.click(lib)
    expect(lib.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('auth.ts')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'deep/' }).getAttribute('aria-expanded')).toBe(
      'false',
    )

    fireEvent.click(lib)
    expect(screen.queryByText('auth.ts')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'src/' }))
    expect(screen.queryByText('a.ts')).toBeNull()
    expect(screen.getByText('README.md')).toBeTruthy()
  })
})

describe('formatSize', () => {
  it('shows bytes below 1 KB and KB with one decimal above', () => {
    expect(formatSize(1023)).toBe('1023 B')
    expect(formatSize(1536)).toBe('1.5 KB')
  })
})
