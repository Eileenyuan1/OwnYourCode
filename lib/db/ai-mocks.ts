import 'server-only'
import type { AiMockVerdict, Prisma, PrismaClient } from '@/lib/generated/prisma/client'
import { formatCitation, parseCitation } from '@/lib/rules/citations'
import { applyOutcome, INITIAL_MASTERY } from '@/lib/rules/mastery'
import type { AiMockStore, AnswerRecord, StoredAiMock } from '@/lib/services/ai-mock'
import { createKnowledgeMapStore, findSavedTopics, toSavedCitations } from './knowledge-maps'

// Callers decide access with lib/rules/ai-mock.ts on what this store loads, then write
// through recordAnswer, which only succeeds if nobody else wrote in between.

const aiMockInclude = {
  repo: { select: { id: true, owner: true, name: true } },
  questions: {
    orderBy: { position: 'asc' },
    include: { topic: { select: { title: true, summary: true } } },
  },
} satisfies Prisma.AiMockSessionInclude

type AiMockRow = Prisma.AiMockSessionGetPayload<{ include: typeof aiMockInclude }>

function toAnswer(
  text: string | null,
  verdict: AiMockVerdict | null,
  feedback: string | null,
  citation: string | null,
): AnswerRecord | null {
  const parsed = citation === null ? null : parseCitation(citation)
  if (text === null || verdict === null || feedback === null || !parsed) return null
  return { text, verdict, feedback, citation: parsed }
}

function toStored(row: AiMockRow): StoredAiMock {
  return {
    id: row.id,
    repo: row.repo,
    candidateId: row.candidateId,
    status: row.status,
    version: row.version,
    questions: row.questions.map((q) => ({
      id: q.id,
      topicId: q.topicId,
      topicTitle: q.topic.title,
      topicSummary: q.topic.summary,
      prompt: q.prompt,
      citations: toSavedCitations(q.citations),
      answer: toAnswer(q.answer, q.verdict, q.feedback, q.verdictCitation),
      followUp:
        q.followUpPrompt === null
          ? null
          : {
              prompt: q.followUpPrompt,
              answer: toAnswer(
                q.followUpAnswer,
                q.followUpVerdict,
                q.followUpFeedback,
                q.followUpCitation,
              ),
            },
    })),
  }
}

export function createAiMockStore(db: PrismaClient): AiMockStore {
  const maps = createKnowledgeMapStore(db)

  async function create(...[repoId, candidateId, questions]: Parameters<AiMockStore['create']>) {
    if (questions.length === 0) throw new Error('An AI mock needs at least one question.')
    const row = await db.aiMockSession.create({
      data: {
        repoId,
        candidateId,
        questions: {
          createMany: {
            data: questions.map((question, position) => ({
              id: question.id,
              position,
              topicId: question.topicId,
              prompt: question.prompt,
              citations: question.citations.map(formatCitation),
            })),
          },
        },
      },
      select: { id: true },
    })
    return row.id
  }

  async function findByIdForCandidate(userId: string, sessionId: string) {
    // A01: another user's session is never loaded, not just hidden later by the service.
    const row = await db.aiMockSession.findFirst({
      where: { id: sessionId, candidateId: userId },
      include: aiMockInclude,
    })
    return row && toStored(row)
  }

  async function recordAnswer(
    ...[sessionId, version, status, write, candidateId, update]: Parameters<
      AiMockStore['recordAnswer']
    >
  ) {
    const { answer } = write
    const columns =
      write.stage === 'answer'
        ? {
            answer: answer.text,
            verdict: answer.verdict,
            feedback: answer.feedback,
            verdictCitation: formatCitation(answer.citation),
            followUpPrompt: write.followUpPrompt ?? null,
          }
        : {
            followUpAnswer: answer.text,
            followUpVerdict: answer.verdict,
            followUpFeedback: answer.feedback,
            followUpCitation: formatCitation(answer.citation),
          }

    return db.$transaction(async (tx) => {
      // The version check and bump make this a compare and swap on the session row.
      const { count } = await tx.aiMockSession.updateMany({
        where: { id: sessionId, version },
        data: { status, version: { increment: 1 } },
      })
      if (count !== 1) return false

      await tx.aiMockQuestion.update({ where: { id: write.questionId, sessionId }, data: columns })

      // PRD §5.2, in the same transaction as the answer. No update means the answer only
      // opened a follow-up, and the question scores once its final verdict is in.
      if (!update) return true
      const where = { userId_topicId: { userId: candidateId, topicId: update.topicId } }
      const current = await tx.mastery.findUnique({
        where,
        select: { score: true, attempts: true },
      })
      const next = applyOutcome(current ?? INITIAL_MASTERY, update.outcome)
      await tx.mastery.upsert({
        where,
        create: { userId: candidateId, topicId: update.topicId, ...next },
        update: next,
      })
      return true
    })
  }

  async function listForCandidate(candidateId: string, repoId: string) {
    return db.aiMockSession.findMany({
      where: { candidateId, repoId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, createdAt: true },
    })
  }

  async function findTopicMastery(userId: string, repoId: string) {
    const rows = await db.knowledgeTopic.findMany({
      where: { repoId },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        title: true,
        // A01: only this user's mastery row.
        mastery: { where: { userId }, select: { score: true, attempts: true } },
      },
    })
    return rows.map((row) => ({
      topicId: row.id,
      title: row.title,
      mastery: row.mastery[0] ?? INITIAL_MASTERY,
    }))
  }

  return {
    findTopics: (repoId: string) => findSavedTopics(db, repoId),
    getFileContents: maps.getFileContents,
    create,
    findByIdForCandidate,
    recordAnswer,
    listForCandidate,
    findTopicMastery,
  }
}
