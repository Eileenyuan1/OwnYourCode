import { describe, expect, it, vi } from 'vitest'
import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { Lesson } from '@/lib/rules/learn'
import type { SavedRepo } from './import-repo'
import {
  askFollowUp,
  createLesson,
  getLesson,
  submitQuiz,
  type LearnDeps,
  type LessonStore,
  type MasteryUpdate,
  type SavedTopic,
} from './learn'

const repo: SavedRepo = { id: 'repo-1', owner: 'own', name: 'app', files: [] }

const topic: SavedTopic = {
  id: 'topic-1',
  title: 'Auth',
  summary: 'JWT.',
  citations: [{ path: 'src/auth.ts' }],
}

const cite = [{ path: 'src/auth.ts' }]
const lesson: Lesson = {
  explanation: 'Sessions are JWTs.',
  citations: cite,
  quiz: [
    { question: 'Q1', options: ['a', 'b', 'c'], answerIndex: 1, citations: cite },
    { question: 'Q2', options: ['a', 'b', 'c'], answerIndex: 2, citations: cite },
  ],
}

const contents: RepoSnapshot = new Map([['src/auth.ts', 'code']])

function memoryLessons(saved: Lesson | null = null): LessonStore {
  let stored = saved
  const attempts = new Set<string>()
  return {
    findTopic: vi.fn(async (repoId, position) =>
      repoId === 'repo-1' && position === 0 ? topic : null,
    ),
    findLesson: vi.fn(async () => stored),
    saveLesson: vi.fn(async (_topicId, l) => {
      return (stored ??= l)
    }),
    claimFirstAttempt: vi.fn(async (userId, topicId) => {
      const key = `${userId}\n${topicId}`
      if (attempts.has(key)) return false
      attempts.add(key)
      return true
    }),
    releaseAttempt: vi.fn(async (userId, topicId) => {
      attempts.delete(`${userId}\n${topicId}`)
    }),
  }
}

function deps(overrides: Partial<LearnDeps> = {}): LearnDeps {
  return {
    repos: {
      getByIdForUser: vi.fn(async (userId, repoId) =>
        userId === 'user-1' && repoId === 'repo-1' ? repo : null,
      ),
    },
    lessons: memoryLessons(),
    getFileContents: vi.fn(async () => contents),
    generateLesson: vi.fn(async () => ({ ok: true as const, lesson })),
    answerFollowUp: vi.fn(async () => ({
      ok: true as const,
      answer: { answer: 'Because.', citations: cite },
    })),
    ...overrides,
  }
}

const NOT_FOUND = { ok: false, error: 'Topic not found.', notFound: true }

describe('getLesson', () => {
  it('returns the repo, the topic, and no lesson before one is generated', async () => {
    expect(await getLesson('user-1', 'repo-1', 0, deps())).toEqual({
      ok: true,
      repo,
      topic,
      lesson: null,
    })
  })

  it('never sends the quiz answers to the page', async () => {
    const result = await getLesson('user-1', 'repo-1', 0, deps({ lessons: memoryLessons(lesson) }))

    expect(result.ok && result.lesson).toEqual({
      explanation: 'Sessions are JWTs.',
      citations: cite,
      quiz: [
        { question: 'Q1', options: ['a', 'b', 'c'], citations: cite },
        { question: 'Q2', options: ['a', 'b', 'c'], citations: cite },
      ],
    })
    expect(JSON.stringify(result)).not.toContain('answerIndex')
  })

  it("treats another user's repo as missing (A01)", async () => {
    const d = deps()
    expect(await getLesson('user-2', 'repo-1', 0, d)).toEqual(NOT_FOUND)
    expect(d.lessons.findTopic).not.toHaveBeenCalled()
  })

  it('treats a topic that does not exist as missing', async () => {
    expect(await getLesson('user-1', 'repo-1', 5, deps())).toEqual(NOT_FOUND)
  })
})

describe('createLesson (PRD F4)', () => {
  it('generates a lesson from the saved file text and saves it for the topic', async () => {
    const d = deps()

    expect(await createLesson('user-1', 'repo-1', 0, d)).toEqual({ ok: true })
    expect(d.getFileContents).toHaveBeenCalledWith('repo-1')
    expect(d.generateLesson).toHaveBeenCalledWith(topic, contents)
    expect(d.lessons.saveLesson).toHaveBeenCalledWith('topic-1', lesson)
  })

  it('reuses a saved lesson without calling Claude (generated once per topic)', async () => {
    const d = deps({ lessons: memoryLessons(lesson) })

    expect(await createLesson('user-1', 'repo-1', 0, d)).toEqual({ ok: true })
    expect(d.generateLesson).not.toHaveBeenCalled()
  })

  it("never generates for another user's repo (A01)", async () => {
    const d = deps()

    expect(await createLesson('user-2', 'repo-1', 0, d)).toEqual(NOT_FOUND)
    expect(d.generateLesson).not.toHaveBeenCalled()
  })

  it('asks for the knowledge map first when no file text is saved', async () => {
    const d = deps({ getFileContents: vi.fn(async () => new Map()) })

    expect(await createLesson('user-1', 'repo-1', 0, d)).toEqual({
      ok: false,
      error: expect.stringMatching(/knowledge map/i),
    })
    expect(d.generateLesson).not.toHaveBeenCalled()
  })

  it('passes a generation error through without saving', async () => {
    const d = deps({ generateLesson: vi.fn(async () => ({ ok: false as const, error: 'Nope.' })) })

    expect(await createLesson('user-1', 'repo-1', 0, d)).toEqual({ ok: false, error: 'Nope.' })
    expect(d.lessons.saveLesson).not.toHaveBeenCalled()
  })
})

describe('askFollowUp (PRD F4)', () => {
  it('answers a question about the topic from the code', async () => {
    const d = deps({ lessons: memoryLessons(lesson) })

    expect(await askFollowUp('user-1', 'repo-1', 0, 'Why JWT?', d)).toEqual({
      ok: true,
      answer: { answer: 'Because.', citations: cite },
    })
    expect(d.answerFollowUp).toHaveBeenCalledWith(topic, 'Why JWT?', contents)
  })

  it('needs the lesson first', async () => {
    const d = deps()

    expect(await askFollowUp('user-1', 'repo-1', 0, 'Why?', d)).toEqual({
      ok: false,
      error: expect.stringMatching(/lesson/i),
    })
    expect(d.answerFollowUp).not.toHaveBeenCalled()
  })

  it("never answers for another user's repo (A01)", async () => {
    const d = deps({ lessons: memoryLessons(lesson) })

    expect(await askFollowUp('user-2', 'repo-1', 0, 'Why?', d)).toEqual(NOT_FOUND)
    expect(d.answerFollowUp).not.toHaveBeenCalled()
  })
})

/** Like the #12 store: record is true only for the user's first attempt on a topic. */
function memoryMastery() {
  const attempted = new Set<string>()
  return {
    record: vi.fn(async (userId: string, updates: MasteryUpdate[]) => {
      let claimed = false
      for (const topicId of new Set(updates.map((u) => u.topicId))) {
        const key = `${userId}\n${topicId}`
        if (attempted.has(key)) continue
        attempted.add(key)
        claimed = true
      }
      return claimed
    }),
  }
}

describe('submitQuiz (PRD F4, §5.2)', () => {
  it('grades the answers and returns one mastery update per question for this topic', async () => {
    const d = deps({ lessons: memoryLessons(lesson), mastery: memoryMastery() })

    expect(await submitQuiz('user-1', 'repo-1', 0, [1, 0], d)).toEqual({
      ok: true,
      recorded: true,
      results: [
        { correct: true, answerIndex: 1 },
        { correct: false, answerIndex: 2 },
      ],
      updates: [
        { topicId: 'topic-1', outcome: 'correct' },
        { topicId: 'topic-1', outcome: 'incorrect' },
      ],
    })
  })

  it('records the updates for the signed in user when a mastery store is given (#12)', async () => {
    const mastery = memoryMastery()
    const d = deps({ lessons: memoryLessons(lesson), mastery })

    await submitQuiz('user-1', 'repo-1', 0, [1, 2], d)

    expect(mastery.record).toHaveBeenCalledWith('user-1', [
      { topicId: 'topic-1', outcome: 'correct' },
      { topicId: 'topic-1', outcome: 'correct' },
    ])
  })

  it('leaves the first attempt check to the mastery store, which saves it with the score in one transaction (#12)', async () => {
    const d = deps({ lessons: memoryLessons(lesson), mastery: memoryMastery() })

    await submitQuiz('user-1', 'repo-1', 0, [1, 2], d)

    expect(d.lessons.claimFirstAttempt).not.toHaveBeenCalled()
    expect(d.lessons.releaseAttempt).not.toHaveBeenCalled()
  })

  it('reports a retake as not recorded when the store says the topic was already attempted (security review, log 27)', async () => {
    const mastery = memoryMastery()
    const d = deps({ lessons: memoryLessons(lesson), mastery })

    expect(await submitQuiz('user-1', 'repo-1', 0, [0, 0], d)).toMatchObject({
      ok: true,
      recorded: true,
    })
    expect(await submitQuiz('user-1', 'repo-1', 0, [1, 2], d)).toMatchObject({
      ok: true,
      recorded: false,
      results: [
        { correct: true, answerIndex: 1 },
        { correct: true, answerIndex: 2 },
      ],
    })
    expect(mastery.record).toHaveBeenCalledTimes(2)
    await expect(mastery.record.mock.results[1].value).resolves.toBe(false)
  })

  it('records nothing and claims nothing while no mastery store is given', async () => {
    const lessons = memoryLessons(lesson)

    expect(await submitQuiz('user-1', 'repo-1', 0, [1, 2], deps({ lessons }))).toMatchObject({
      ok: true,
      recorded: false,
    })
    expect(lessons.claimFirstAttempt).not.toHaveBeenCalled()
  })

  it('rethrows when recording mastery fails, without releasing anything (the store rolls back) (#12)', async () => {
    const lessons = memoryLessons(lesson)
    const failing = { record: vi.fn().mockRejectedValueOnce(new Error('db down')) }

    await expect(
      submitQuiz('user-1', 'repo-1', 0, [1, 2], deps({ lessons, mastery: failing })),
    ).rejects.toThrow('db down')
    expect(lessons.releaseAttempt).not.toHaveBeenCalled()
  })

  it('rejects incomplete answers without recording anything', async () => {
    const mastery = memoryMastery()
    const d = deps({ lessons: memoryLessons(lesson), mastery })

    expect(await submitQuiz('user-1', 'repo-1', 0, [1], d)).toEqual({
      ok: false,
      error: 'Please answer every question.',
    })
    expect(mastery.record).not.toHaveBeenCalled()
    expect(d.lessons.claimFirstAttempt).not.toHaveBeenCalled()
  })

  it('needs the lesson first', async () => {
    expect((await submitQuiz('user-1', 'repo-1', 0, [1, 2], deps())).ok).toBe(false)
  })

  it("never grades or records for another user's repo (A01)", async () => {
    const mastery = memoryMastery()
    const d = deps({ lessons: memoryLessons(lesson), mastery })

    expect(await submitQuiz('user-2', 'repo-1', 0, [1, 2], d)).toEqual(NOT_FOUND)
    expect(mastery.record).not.toHaveBeenCalled()
  })
})
