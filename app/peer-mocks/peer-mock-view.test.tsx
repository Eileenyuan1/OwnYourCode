import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PeerMockView } from '@/lib/services/peer-mock'
import {
  completePeerMockAction,
  createInviteAction,
  rateAnswerAction,
  revokeInterviewerAction,
} from './actions'
import { PeerMockSessionView } from './peer-mock-view'

vi.mock('./actions', () => ({
  completePeerMockAction: vi.fn(async () => ({ status: 'idle' })),
  createInviteAction: vi.fn(),
  rateAnswerAction: vi.fn(async () => ({ status: 'error', error: 'Choose a rating.' })),
  revokeInterviewerAction: vi.fn(async () => ({ status: 'idle' })),
}))

function view(overrides: Partial<PeerMockView> = {}): PeerMockView {
  return {
    id: 'session1',
    role: 'candidate',
    repo: { owner: 'own', name: 'app', commitSha: '0123456789abcdef0123456789abcdef01234567' },
    repoId: 'repo1',
    status: 'in_progress',
    hasInterviewer: true,
    inviteExpiresAt: null,
    questions: [{ id: 'q1', topicTitle: 'Auth', prompt: 'Why JWT?' }],
    ...overrides,
  }
}

const answered = {
  id: 'q1',
  topicTitle: 'Auth',
  prompt: 'Why JWT?',
  answer: { referenceAnswer: 'Stateless API.', citations: [{ path: 'src/auth.ts' }] },
}

describe('PeerMockSessionView', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows the candidate the questions and the revoke control, without answers', () => {
    render(<PeerMockSessionView view={view()} />)

    expect(screen.getByRole('heading', { name: '1. Why JWT?' })).toBeTruthy()
    expect(screen.queryByText('Reference answer:')).toBeNull()
    expect(screen.getByRole('button', { name: 'Revoke interviewer' })).toBeTruthy()
    // A session has one interviewer (§5.4), so a new link could not be joined.
    expect(screen.queryByRole('button', { name: 'New invite link' })).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('tells the candidate when the invite expires before anyone joins', () => {
    render(
      <PeerMockSessionView
        view={view({
          status: 'not_started',
          hasInterviewer: false,
          inviteExpiresAt: new Date('2026-12-17T12:00:00Z'),
        })}
      />,
    )

    expect(screen.getByText(/valid until Thu, 17 Dec 2026/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Revoke interviewer' })).toBeNull()
  })

  it('revokes the interviewer', async () => {
    render(<PeerMockSessionView view={view()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Revoke interviewer' }))

    await waitFor(() => expect(revokeInterviewerAction).toHaveBeenCalledWith('session1'))
  })

  it('shows a new invite link once while there is no interviewer', async () => {
    vi.mocked(createInviteAction).mockResolvedValue({
      status: 'created',
      sessionId: 'session1',
      invitePath: `/peer/${'ab'.repeat(32)}`,
    })
    render(<PeerMockSessionView view={view({ hasInterviewer: false })} />)

    fireEvent.click(screen.getByRole('button', { name: 'New invite link' }))

    const link = (await screen.findByLabelText('Invite link')) as HTMLInputElement
    expect(link.value).toMatch(new RegExp(`/peer/${'ab'.repeat(32)}$`))
  })

  it('gives the interviewer reference answers, citation links, rating forms, and complete', async () => {
    render(
      <PeerMockSessionView
        view={view({
          role: 'interviewer',
          inviteExpiresAt: null,
          questions: [{ ...answered, rating: { rating: 'partial', note: 'Vague.' } }],
        })}
      />,
    )

    expect(screen.getByText('Reference answer:')).toBeTruthy()
    expect(screen.getByText('Stateless API.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'src/auth.ts' }).getAttribute('href')).toBe(
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/auth.ts',
    )
    expect((screen.getByRole('radio', { name: 'partial' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Note') as HTMLTextAreaElement).value).toBe('Vague.')
    expect(screen.queryByRole('button', { name: 'New invite link' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Update rating' }))
    expect(await screen.findByText('Choose a rating.')).toBeTruthy()
    expect(rateAnswerAction).toHaveBeenCalledWith(
      'session1',
      'q1',
      expect.anything(),
      expect.any(FormData),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Complete peer mock' }))
    await waitFor(() => expect(completePeerMockAction).toHaveBeenCalledWith('session1'))
  })

  it('shows the completed results read only', () => {
    render(
      <PeerMockSessionView
        view={view({
          status: 'completed',
          questions: [{ ...answered, rating: { rating: 'correct', note: 'Clear.' } }],
        })}
      />,
    )

    expect(screen.getByText('Stateless API.')).toBeTruthy()
    expect(screen.getByText('correct')).toBeTruthy()
    expect(screen.getByText(/Clear\./)).toBeTruthy()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('the way back from a peer mock', () => {
  afterEach(cleanup)

  function backLinks() {
    const nav = screen.getByRole('navigation', { name: 'Back' })
    return within(nav)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')])
  }

  it.each(['in_progress', 'completed'] as const)(
    'links the candidate home and to the repo when %s',
    (status) => {
      render(<PeerMockSessionView view={view({ status })} />)

      expect(backLinks()).toEqual([
        ['Back to home', '/'],
        ['← own/app', '/repos/repo1'],
      ])
    },
  )

  it('links the interviewer only home, since the repo page is not theirs (§5.4)', () => {
    render(<PeerMockSessionView view={view({ role: 'interviewer', repoId: null })} />)

    expect(backLinks()).toEqual([['Back to home', '/']])
  })
})
