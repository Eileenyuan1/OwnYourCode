import type { RepoSnapshot } from '@/lib/ai/repo-tools'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import { gradeQuiz, type FollowUpAnswer, type Lesson, type QuizQuestion } from '@/lib/rules/learn'
import type { MasteryOutcome } from '@/lib/rules/mastery'
import type { AnswerFollowUpResult, GenerateLessonResult } from './generate-lesson'
import type { SavedRepo } from './import-repo'

/** A knowledge map topic with its database id, which mastery is keyed on. */
export type SavedTopic = KnowledgeTopic & { id: string }

/** Saved lessons, one per topic. Callers check repo ownership before using it. */
export type LessonStore = {
  /** The topic at this position in the repo's map, or null. */
  findTopic: (repoId: string, position: number) => Promise<SavedTopic | null>
  findLesson: (topicId: string) => Promise<Lesson | null>
  /** Saves the lesson; if another request saved one first, returns that one. */
  saveLesson: (topicId: string, lesson: Lesson) => Promise<Lesson>
  /** True only for the user's first quiz attempt on this topic. */
  claimFirstAttempt: (userId: string, topicId: string) => Promise<boolean>
  /** Undoes a claim whose mastery update failed, so the attempt is not lost. */
  releaseAttempt: (userId: string, topicId: string) => Promise<void>
}

export type MasteryUpdate = { topicId: string; outcome: MasteryOutcome }

/** Applies §5.2 updates to the user's scores (lib/db/mastery.ts). */
export type MasteryStore = {
  /**
   * Saves the first attempt and the new scores in one transaction. Topics the user already
   * attempted keep their score. True when at least one topic was attempted for the first time.
   */
  record: (userId: string, updates: MasteryUpdate[]) => Promise<boolean>
}

export type LearnDeps = {
  repos: { getByIdForUser: (userId: string, repoId: string) => Promise<SavedRepo | null> }
  lessons: LessonStore
  /** Saved file text of the repo (stored when the knowledge map was built). */
  getFileContents: (repoId: string) => Promise<RepoSnapshot>
  generateLesson: (topic: KnowledgeTopic, repo: RepoSnapshot) => Promise<GenerateLessonResult>
  answerFollowUp: (
    topic: KnowledgeTopic,
    question: string,
    repo: RepoSnapshot,
  ) => Promise<AnswerFollowUpResult>
  mastery?: MasteryStore
}

/** A quiz question without its answer, safe to send to the page. */
export type PublicQuizQuestion = Omit<QuizQuestion, 'answerIndex'>
export type PublicLesson = Omit<Lesson, 'quiz'> & { quiz: PublicQuizQuestion[] }

/** `notFound` marks an unknown topic or another user's repo, so callers can log it (A09). */
export type LearnFailure = { ok: false; error: string; notFound?: true }

const NOT_FOUND: LearnFailure = { ok: false, error: 'Topic not found.', notFound: true }
const NEEDS_LESSON: LearnFailure = { ok: false, error: 'Start the lesson first.' }

type Found = { repo: SavedRepo; topic: SavedTopic }

/** A01: the topic only if the repo belongs to this user. */
async function findTopic(
  userId: string,
  repoId: string,
  position: number,
  deps: Pick<LearnDeps, 'repos' | 'lessons'>,
): Promise<Found | null> {
  const repo = await deps.repos.getByIdForUser(userId, repoId)
  if (!repo) return null
  const topic = await deps.lessons.findTopic(repo.id, position)
  return topic ? { repo, topic } : null
}

function toPublic(lesson: Lesson): PublicLesson {
  return {
    explanation: lesson.explanation,
    citations: lesson.citations,
    quiz: lesson.quiz.map(({ question, options, citations }) => ({ question, options, citations })),
  }
}

/** The topic and its saved lesson (without quiz answers). Never calls Claude. */
export async function getLesson(
  userId: string,
  repoId: string,
  position: number,
  deps: Pick<LearnDeps, 'repos' | 'lessons'>,
): Promise<
  { ok: true; repo: SavedRepo; topic: SavedTopic; lesson: PublicLesson | null } | LearnFailure
> {
  const found = await findTopic(userId, repoId, position, deps)
  if (!found) return NOT_FOUND
  const lesson = await deps.lessons.findLesson(found.topic.id)
  return { ok: true, ...found, lesson: lesson && toPublic(lesson) }
}

/** PRD F4: generates the lesson once per topic and reuses it afterwards. */
export async function createLesson(
  userId: string,
  repoId: string,
  position: number,
  deps: LearnDeps,
): Promise<{ ok: true } | LearnFailure> {
  const found = await findTopic(userId, repoId, position, deps)
  if (!found) return NOT_FOUND
  if (await deps.lessons.findLesson(found.topic.id)) return { ok: true }

  const contents = await deps.getFileContents(found.repo.id)
  if (contents.size === 0) return { ok: false, error: 'Build the knowledge map first.' }

  const generated = await deps.generateLesson(found.topic, contents)
  if (!generated.ok) return generated
  await deps.lessons.saveLesson(found.topic.id, generated.lesson)
  return { ok: true }
}

/** PRD F4: answers a follow-up question about a topic whose lesson the student opened. */
export async function askFollowUp(
  userId: string,
  repoId: string,
  position: number,
  question: string,
  deps: LearnDeps,
): Promise<{ ok: true; answer: FollowUpAnswer } | LearnFailure> {
  const found = await findTopic(userId, repoId, position, deps)
  if (!found) return NOT_FOUND
  if (!(await deps.lessons.findLesson(found.topic.id))) return NEEDS_LESSON

  const contents = await deps.getFileContents(found.repo.id)
  return deps.answerFollowUp(found.topic, question, contents)
}

/**
 * PRD F4 and §5.2: grades the quiz and records one mastery outcome per question.
 * Only the first attempt counts: grading reveals the answers, so a retake could farm points.
 */
export async function submitQuiz(
  userId: string,
  repoId: string,
  position: number,
  answers: unknown,
  deps: Pick<LearnDeps, 'repos' | 'lessons' | 'mastery'>,
): Promise<
  | {
      ok: true
      results: { correct: boolean; answerIndex: number }[]
      updates: MasteryUpdate[]
      /** False for a retake, whose outcomes do not change mastery. */
      recorded: boolean
    }
  | LearnFailure
> {
  const found = await findTopic(userId, repoId, position, deps)
  if (!found) return NOT_FOUND
  const lesson = await deps.lessons.findLesson(found.topic.id)
  if (!lesson) return NEEDS_LESSON

  const grade = gradeQuiz(lesson.quiz, answers)
  if (!grade.ok) return grade

  const updates = grade.outcomes.map((outcome) => ({ topicId: found.topic.id, outcome }))
  // Before #12 wires a mastery store, nothing is recorded and the first attempt stays unused.
  const recorded = !!deps.mastery && (await deps.lessons.claimFirstAttempt(userId, found.topic.id))
  if (recorded) {
    try {
      // TODO(#12): save the attempt and the mastery update in one transaction.
      await deps.mastery!.record(userId, updates)
    } catch (error) {
      await deps.lessons.releaseAttempt(userId, found.topic.id)
      throw error
    }
  }
  return { ok: true, results: grade.results, updates, recorded }
}
