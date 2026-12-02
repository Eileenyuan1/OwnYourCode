import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateKnowledgeMapAction } from './actions'
import { GenerateMapForm } from './generate-map-form'

vi.mock('./actions', () => ({ generateKnowledgeMapAction: vi.fn() }))

const actionMock = vi.mocked(generateKnowledgeMapAction)

describe('GenerateMapForm', () => {
  afterEach(() => {
    cleanup()
    actionMock.mockReset()
  })

  it('calls the action for this repo', async () => {
    actionMock.mockResolvedValue({ status: 'idle' })
    render(<GenerateMapForm repoId="repo-1" />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /build knowledge map/i }))
    })

    expect(actionMock).toHaveBeenCalledWith('repo-1')
  })

  it('shows the error the action returns', async () => {
    actionMock.mockResolvedValue({ status: 'error', error: 'Repo not found.' })
    render(<GenerateMapForm repoId="repo-1" />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /build knowledge map/i }))
    })

    expect(await screen.findByText('Repo not found.')).toBeTruthy()
  })
})
