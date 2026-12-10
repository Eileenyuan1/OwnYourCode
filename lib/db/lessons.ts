import 'server-only'
import { z } from 'zod'
import { Prisma, type PrismaClient } from '@/lib/generated/prisma/client'
import { formatCitation, parseCitation, type Citation } from '@/lib/rules/citations'
import type { Lesson } from '@/lib/rules/learn'
import type { LessonStore, SavedTopic } from '@/lib/services/learn'

// Callers check that the repo belongs to the user (getByIdForUser) before using this store.

// Saved citations were checked before saving, so they always parse.
const toCitations = (texts: string[]) =>
  texts.map((text) => parseCitation(text)).filter((c): c is Citation => !!c)

const SavedQuiz = z.array(
  z.object({
    question: z.string(),
    options: z.array(z.string()),
    answerIndex: z.number().int(),
    citations: z.array(z.string()),
  }),
)

function toLesson(row: { explanation: string; citations: string[]; quiz: unknown }): Lesson | null {
  const quiz = SavedQuiz.safeParse(row.quiz)
  if (!quiz.success) return null
  return {
    explanation: row.explanation,
    citations: toCitations(row.citations),
    quiz: quiz.data.map((q) => ({ ...q, citations: toCitations(q.citations) })),
  }
}

export function createLessonStore(db: PrismaClient): LessonStore {
  async function findTopic(repoId: string, position: number): Promise<SavedTopic | null> {
    const row = await db.knowledgeTopic.findUnique({
      where: { repoId_position: { repoId, position } },
      select: { id: true, title: true, summary: true, citations: true },
    })
    return row && { ...row, citations: toCitations(row.citations) }
  }

  async function findLesson(topicId: string) {
    const row = await db.lesson.findUnique({
      where: { topicId },
      select: { explanation: true, citations: true, quiz: true },
    })
    return row && toLesson(row)
  }

  async function saveLesson(topicId: string, lesson: Lesson) {
    try {
      await db.lesson.create({
        data: {
          topicId,
          explanation: lesson.explanation,
          citations: lesson.citations.map(formatCitation),
          quiz: lesson.quiz.map((q) => ({ ...q, citations: q.citations.map(formatCitation) })),
        },
      })
      return lesson
    } catch (error) {
      const raced = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!raced) throw error
      // Another request saved a lesson for this topic first; keep that one.
      const existing = await findLesson(topicId)
      if (!existing) throw error
      return existing
    }
  }

  async function claimFirstAttempt(userId: string, topicId: string) {
    try {
      await db.quizAttempt.create({ data: { userId, topicId } })
      return true
    } catch (error) {
      // The unique (userId, topicId) index decides, so two simultaneous submits cannot both win.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return false
      }
      throw error
    }
  }

  async function releaseAttempt(userId: string, topicId: string) {
    await db.quizAttempt.deleteMany({ where: { userId, topicId } })
  }

  return { findTopic, findLesson, saveLesson, claimFirstAttempt, releaseAttempt }
}
