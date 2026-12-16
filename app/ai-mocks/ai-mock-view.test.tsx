import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiMockReport, AiMockView } from '@/lib/services/ai-mock'
import { AiMockReportView, AiMockSessionView } from './ai-mock-view'

vi.mock('./actions', () => ({
  createAiMockAction: vi.fn(),
  submitAnswerAction: vi.fn(async () => ({ status: 'idle' })),
}))

afterEach(cleanup)

function view(overrides: Partial<AiMockView> = {}): AiMockView {
  return {
    id: 'session1',
    repo: {
      id: 'repo1',
      owner: 'own',
      name: 'app',
      commitSha: '0123456789abcdef0123456789abcdef01234567',
    },
    status: 'in_progress',
    total: 5,
    asked: [
      {
        id: 'q1',
        number: 1,
        topicTitle: 'Auth',
        prompt: 'Why JWT?',
        answer: 'Stateless.',
        followUp: null,
      },
      {
        id: 'q2',
        number: 2,
        topicTitle: 'Database',
        prompt: 'Why Prisma?',
        answer: null,
        followUp: null,
      },
    ],
    turn: { questionId: 'q2', stage: 'answer', prompt: 'Why Prisma?' },
    ...overrides,
  }
}

const citation = { path: 'src/auth.ts', startLine: 20, endLine: 35 }

function report(): AiMockReport {
  return {
    id: 'session1',
    repo: {
      id: 'repo1',
      owner: 'own',
      name: 'app',
      commitSha: '0123456789abcdef0123456789abcdef01234567',
    },
    questions: [
      {
        number: 1,
        topicTitle: 'Auth',
        prompt: 'Why JWT?',
        answer: 'We use sessions.',
        verdict: 'contradicts',
        feedback: 'The code signs a <b>JWT</b>.',
        citation,
        score: { verdict: 'contradicts', points: -10 },
        followUp: null,
      },
      {
        number: 2,
        topicTitle: 'Database',
        prompt: 'Why Prisma?',
        answer: 'It is nice.',
        verdict: 'unclear',
        feedback: 'Vague.',
        citation: { path: 'src/db.ts' },
        score: { verdict: 'consistent', points: 10 },
        followUp: {
          prompt: 'Which file defines the client?',
          answer: 'lib/db.ts',
          verdict: 'consistent',
          feedback: 'Right.',
          citation: { path: 'src/db.ts', startLine: 3, endLine: 3 },
        },
      },
    ],
    contradictions: [
      { number: 1, prompt: 'Why JWT?', feedback: 'The code signs a <b>JWT</b>.', citation },
    ],
    weakTopics: [{ title: 'Auth', score: 0 }],
  }
}

describe('AiMockSessionView', () => {
  it('shows the current question with an answer box and the earlier answers', () => {
    render(<AiMockSessionView view={view()} />)

    expect(screen.getByText('Question 2 of 5')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Why Prisma?' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toBeTruthy()
    expect(screen.getByText('Stateless.')).toBeTruthy()
  })

  it('shows the follow-up question when the last answer was unclear', () => {
    render(
      <AiMockSessionView
        view={view({
          asked: [
            {
              id: 'q1',
              number: 1,
              topicTitle: 'Auth',
              prompt: 'Why JWT?',
              answer: 'Something.',
              followUp: { prompt: 'Where is it signed?', answer: null },
            },
          ],
          turn: { questionId: 'q1', stage: 'follow_up', prompt: 'Where is it signed?' },
        })}
      />,
    )

    expect(screen.getByText('Follow-up on question 1 of 5')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Where is it signed?' })).toBeTruthy()
  })
})

describe('AiMockSessionView without questions', () => {
  it('explains that the questions were removed instead of showing an answer box', () => {
    render(<AiMockSessionView view={view({ total: 0, asked: [], turn: null })} />)

    expect(screen.getByRole('status').textContent).toMatch(/knowledge map was\s+rebuilt/)
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('AiMockReportView', () => {
  it('shows each question with its verdict and a link to the cited lines', () => {
    render(<AiMockReportView report={report()} />)

    const items = screen.getAllByRole('listitem', { name: /^Question/ })
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Contradicts code')).toBeTruthy()
    expect(within(items[1]).getByText('Unclear')).toBeTruthy()
    expect(within(items[1]).getByText('Consistent')).toBeTruthy()
    expect(
      within(items[0]).getByRole('link', { name: 'src/auth.ts:20-35' }).getAttribute('href'),
    ).toBe(
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/auth.ts#L20-L35',
    )
  })

  it("shows each question's final verdict and its §5.2 points", () => {
    render(<AiMockReportView report={report()} />)

    const items = screen.getAllByRole('listitem', { name: /^Question/ })
    expect(within(items[0]).getByText('Score: −10 (Contradicts code)')).toBeTruthy()
    expect(within(items[1]).getByText('Score: +10 (Consistent)')).toBeTruthy()
  })

  it('lists contradictions with their file links', () => {
    render(<AiMockReportView report={report()} />)

    const section = screen.getByRole('region', { name: 'Contradictions' })
    expect(within(section).getByText(/Why JWT\?/)).toBeTruthy()
    expect(
      within(section).getByRole('link', { name: 'src/auth.ts:20-35' }).getAttribute('href'),
    ).toBe(
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/auth.ts#L20-L35',
    )
  })

  it('lists weak topics with their scores', () => {
    render(<AiMockReportView report={report()} />)

    const section = screen.getByRole('region', { name: 'Weak topics' })
    expect(within(section).getByText('Auth')).toBeTruthy()
    expect(within(section).getByText('0 / 100')).toBeTruthy()
  })

  it('renders model text as plain text, never as HTML', () => {
    const { container } = render(<AiMockReportView report={report()} />)

    expect(screen.getAllByText('The code signs a <b>JWT</b>.').length).toBeGreaterThan(0)
    expect(container.querySelector('b')).toBeNull()
  })

  it('says so when there are no contradictions or weak topics', () => {
    render(<AiMockReportView report={{ ...report(), contradictions: [], weakTopics: [] }} />)

    expect(screen.getByText('No answer contradicted the code.')).toBeTruthy()
    expect(screen.getByText('No weak topics right now.')).toBeTruthy()
  })
})

describe('the way back from an AI mock', () => {
  function backLinks() {
    const nav = screen.getByRole('navigation', { name: 'Back' })
    return within(nav)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')])
  }

  it('links home and to the repo during the session', () => {
    render(<AiMockSessionView view={view()} />)

    expect(backLinks()).toEqual([
      ['Back to home', '/'],
      ['← own/app', '/repos/repo1'],
    ])
  })

  it('links home and to the repo on the finished report', () => {
    render(<AiMockReportView report={report()} />)

    expect(backLinks()).toEqual([
      ['Back to home', '/'],
      ['← own/app', '/repos/repo1'],
    ])
  })
})
