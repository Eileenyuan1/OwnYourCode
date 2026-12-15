import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askFollowUpAction, generateLessonAction, submitQuizAction } from './actions'
import { FollowUpForm } from './follow-up-form'
import { GenerateLessonForm } from './generate-lesson-form'
import { QuizForm } from './quiz-form'

vi.mock('./actions', () => ({
  generateLessonAction: vi.fn(),
  askFollowUpAction: vi.fn(),
  submitQuizAction: vi.fn(),
}))

const cite = [{ path: 'src/auth.ts' }]

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('GenerateLessonForm', () => {
  it('calls the action for this topic', async () => {
    vi.mocked(generateLessonAction).mockResolvedValue({ status: 'idle' })
    render(<GenerateLessonForm repoId="repo1" position={2} />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start lesson/i }))
    })

    expect(generateLessonAction).toHaveBeenCalledWith('repo1', 2)
  })

  it('shows the error the action returns', async () => {
    vi.mocked(generateLessonAction).mockResolvedValue({ status: 'error', error: 'Nope.' })
    render(<GenerateLessonForm repoId="repo1" position={0} />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /start lesson/i }))
    })

    expect(await screen.findByText('Nope.')).toBeTruthy()
  })
})

describe('FollowUpForm', () => {
  function ask(text: string) {
    fireEvent.change(screen.getByRole('textbox', { name: /question/i }), {
      target: { value: text },
    })
    fireEvent.click(screen.getByRole('button', { name: /ask/i }))
  }

  it('sends the question and shows the cited answer', async () => {
    vi.mocked(askFollowUpAction).mockResolvedValue({
      status: 'answered',
      question: 'Why JWT?',
      answer: { answer: 'Because it is stateless.', citations: cite },
    })
    render(
      <FollowUpForm
        repoId="repo1"
        position={1}
        owner="own"
        name="app"
        commitSha="0123456789abcdef0123456789abcdef01234567"
      />,
    )

    await act(async () => ask('Why JWT?'))

    expect(askFollowUpAction).toHaveBeenCalledWith('repo1', 1, 'Why JWT?')
    expect(await screen.findByText('Because it is stateless.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'src/auth.ts' }).getAttribute('href')).toBe(
      'https://github.com/own/app/blob/0123456789abcdef0123456789abcdef01234567/src/auth.ts',
    )
  })

  it('shows the error the action returns', async () => {
    vi.mocked(askFollowUpAction).mockResolvedValue({ status: 'error', error: 'Too many.' })
    render(
      <FollowUpForm
        repoId="repo1"
        position={0}
        owner="own"
        name="app"
        commitSha="0123456789abcdef0123456789abcdef01234567"
      />,
    )

    await act(async () => ask('Why?'))

    expect(await screen.findByText('Too many.')).toBeTruthy()
  })
})

describe('QuizForm', () => {
  const quiz = [
    { question: 'Where?', options: ['Middleware', 'Database', 'Nowhere'], citations: cite },
    { question: 'Why?', options: ['Speed', 'Stateless', 'Habit'], citations: cite },
  ]

  function answer(question: string, option: string) {
    const group = screen.getByRole('radiogroup', { name: question })
    fireEvent.click(
      Array.from(group.querySelectorAll('label')).find((l) => l.textContent === option)!,
    )
  }

  it('sends one chosen option per question and shows which were right', async () => {
    vi.mocked(submitQuizAction).mockResolvedValue({
      status: 'graded',
      results: [
        { correct: true, answerIndex: 0 },
        { correct: false, answerIndex: 1 },
      ],
      recorded: true,
    })
    render(<QuizForm repoId="repo1" position={3} quiz={quiz} />)

    answer('Where?', 'Middleware')
    answer('Why?', 'Habit')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit/i }))
    })

    expect(submitQuizAction).toHaveBeenCalledWith('repo1', 3, [0, 2])
    expect(await screen.findByText('1 of 2 correct')).toBeTruthy()
    expect(screen.getByText(/correct answer: stateless/i)).toBeTruthy()
  })

  it('says a retake does not change the mastery score', async () => {
    vi.mocked(submitQuizAction).mockResolvedValue({
      status: 'graded',
      results: [
        { correct: true, answerIndex: 0 },
        { correct: true, answerIndex: 1 },
      ],
      recorded: false,
    })
    render(<QuizForm repoId="repo1" position={0} quiz={quiz} />)

    answer('Where?', 'Middleware')
    answer('Why?', 'Stateless')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit/i }))
    })

    expect(await screen.findByText(/only your first attempt counts/i)).toBeTruthy()
  })

  it('keeps the submit button disabled until every question is answered', () => {
    render(<QuizForm repoId="repo1" position={0} quiz={quiz} />)

    const submit = screen.getByRole('button', { name: /submit/i }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    answer('Where?', 'Database')
    expect(submit.disabled).toBe(true)
    answer('Why?', 'Speed')
    expect(submit.disabled).toBe(false)
  })

  it('shows the error the action returns', async () => {
    vi.mocked(submitQuizAction).mockResolvedValue({ status: 'error', error: 'Topic not found.' })
    render(<QuizForm repoId="repo1" position={0} quiz={quiz} />)

    answer('Where?', 'Database')
    answer('Why?', 'Speed')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /submit/i }))
    })

    expect(await screen.findByText('Topic not found.')).toBeTruthy()
  })
})
