import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importRepoAction } from './actions'
import { ImportForm } from './import-form'

vi.mock('./actions', () => ({ importRepoAction: vi.fn() }))

const actionMock = vi.mocked(importRepoAction)

async function submit(url: string) {
  fireEvent.change(screen.getByLabelText(/github repository url/i), {
    target: { value: url },
  })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /import/i }))
  })
}

describe('ImportForm', () => {
  beforeEach(() => {
    actionMock.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders a required URL input and an import button', () => {
    render(<ImportForm />)

    const input = screen.getByLabelText(/github repository url/i)
    expect(input).toHaveProperty('required', true)
    expect(input).toHaveProperty('name', 'url')
    expect(screen.getByRole('button', { name: /import/i })).toHaveProperty('disabled', false)
  })

  it('sends the pasted URL to the action', async () => {
    actionMock.mockResolvedValue({ status: 'error', error: 'x' })
    render(<ImportForm />)

    await submit('https://github.com/owner/repo')

    expect(actionMock).toHaveBeenCalledOnce()
    const formData = actionMock.mock.calls[0][1]
    expect(formData.get('url')).toBe('https://github.com/owner/repo')
  })

  it('shows the error in a live region', async () => {
    actionMock.mockResolvedValue({ status: 'error', error: 'Repository not found or is private.' })
    render(<ImportForm />)

    await submit('https://github.com/owner/missing')

    const message = await screen.findByText('Repository not found or is private.')
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()
  })

  it('shows the repo name, file count and kept files on success', async () => {
    actionMock.mockResolvedValue({
      status: 'success',
      repoId: 'repo-1',
      reused: false,
      owner: 'owner',
      repo: 'repo',
      files: [
        { path: 'README.md', size: 512 },
        { path: 'src/index.ts', size: 2048 },
      ],
    })
    render(<ImportForm />)

    await submit('https://github.com/owner/repo')

    expect(await screen.findByText('owner/repo')).toBeTruthy()
    expect(screen.getByText(/2 files kept/i)).toBeTruthy()
    expect(screen.queryByText(/already imported/i)).toBeNull()
    expect(screen.getByRole('link', { name: /open knowledge map/i }).getAttribute('href')).toMatch(
      /^\/repos\/.+/,
    )
    // The shared FileTree: root files and first level folders are open.
    expect(screen.getByText('README.md').closest('li')?.textContent).toBe('README.md512 B')
    expect(screen.getByRole('button', { name: 'src/' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('index.ts').closest('li')?.textContent).toBe('index.ts2.0 KB')
  })

  it('says when the repo was already imported', async () => {
    actionMock.mockResolvedValue({
      status: 'success',
      repoId: 'repo-1',
      reused: true,
      owner: 'owner',
      repo: 'repo',
      files: [{ path: 'a.ts', size: 1 }],
    })
    render(<ImportForm />)

    await submit('https://github.com/owner/repo')

    expect(await screen.findByText(/already imported/i)).toBeTruthy()
  })

  it('uses the singular for one kept file', async () => {
    actionMock.mockResolvedValue({
      status: 'success',
      repoId: 'repo-1',
      reused: false,
      owner: 'o',
      repo: 'r',
      files: [{ path: 'a.ts', size: 1 }],
    })
    render(<ImportForm />)

    await submit('https://github.com/o/r')

    expect(await screen.findByText(/1 file kept/i)).toBeTruthy()
  })

  it('disables the button while the import is pending', async () => {
    actionMock.mockReturnValue(new Promise(() => {}))
    render(<ImportForm />)

    await submit('https://github.com/owner/repo')

    const button = screen.getByRole('button', { name: /importing/i })
    expect(button).toHaveProperty('disabled', true)
  })
})
