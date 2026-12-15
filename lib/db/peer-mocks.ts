import 'server-only'
import type { Prisma, PrismaClient } from '@/lib/generated/prisma/client'
import { formatCitation, parseCitation, type Citation } from '@/lib/rules/citations'
import { applyOutcome, INITIAL_MASTERY } from '@/lib/rules/mastery'
import type { PeerMockAnswerRating, PeerMockSession } from '@/lib/rules/peer-mock'
import type { PeerMockStore, StoredPeerMock } from '@/lib/services/peer-mock'
import { createKnowledgeMapStore } from './knowledge-maps'

// Callers decide access with lib/rules/peer-mock.ts on what this store loads, then write
// through save or complete, which only succeed if nobody else wrote in between.

const peerMockInclude = {
  repo: { select: { id: true, owner: true, name: true } },
  questions: {
    orderBy: { position: 'asc' },
    include: { topic: { select: { title: true } }, rating: true },
  },
} satisfies Prisma.PeerMockSessionInclude

type PeerMockRow = Prisma.PeerMockSessionGetPayload<{ include: typeof peerMockInclude }>

function toCitations(texts: string[]): Citation[] {
  // Saved citations were checked before saving, so they always parse.
  return texts.map((text) => parseCitation(text)).filter((c): c is Citation => !!c)
}

function toStored(row: PeerMockRow): StoredPeerMock {
  const ratings: Record<string, PeerMockAnswerRating> = {}
  for (const question of row.questions) {
    if (!question.rating) continue
    const { rating, note } = question.rating
    ratings[question.id] = note === null ? { rating } : { rating, note }
  }
  return {
    id: row.id,
    repo: row.repo,
    version: row.version,
    session: {
      candidateId: row.candidateId,
      interviewerId: row.interviewerId,
      status: row.status,
      invite:
        row.inviteTokenHash && row.inviteExpiresAt
          ? { token: row.inviteTokenHash, expiresAt: row.inviteExpiresAt }
          : null,
      questions: row.questions.map(({ id, topicId }) => ({ id, topicId })),
      ratings,
    },
    questions: row.questions.map((question) => ({
      id: question.id,
      topicId: question.topicId,
      topicTitle: question.topic.title,
      prompt: question.prompt,
      referenceAnswer: question.referenceAnswer,
      citations: toCitations(question.citations),
    })),
  }
}

function inviteColumns(session: PeerMockSession) {
  return {
    inviteTokenHash: session.invite?.token ?? null,
    inviteExpiresAt: session.invite?.expiresAt ?? null,
  }
}

export function createPeerMockStore(db: PrismaClient): PeerMockStore {
  const maps = createKnowledgeMapStore(db)

  async function findTopics(repoId: string) {
    const rows = await db.knowledgeTopic.findMany({
      where: { repoId },
      orderBy: { position: 'asc' },
      select: { id: true, title: true, summary: true, citations: true },
    })
    if (rows.length === 0) return null
    return rows.map((row) => ({ ...row, citations: toCitations(row.citations) }))
  }

  async function create(...[repoId, session, questions]: Parameters<PeerMockStore['create']>) {
    if (questions.length === 0) throw new Error('A peer mock needs at least one question.')
    const row = await db.peerMockSession.create({
      data: {
        repoId,
        candidateId: session.candidateId,
        interviewerId: session.interviewerId,
        status: session.status,
        ...inviteColumns(session),
        questions: {
          createMany: {
            data: questions.map((question, position) => ({
              id: question.id,
              position,
              topicId: question.topicId,
              prompt: question.prompt,
              referenceAnswer: question.referenceAnswer,
              citations: question.citations.map(formatCitation),
            })),
          },
        },
      },
      select: { id: true },
    })
    return row.id
  }

  async function findById(sessionId: string) {
    const row = await db.peerMockSession.findUnique({
      where: { id: sessionId },
      include: peerMockInclude,
    })
    return row && toStored(row)
  }

  async function findByInviteHash(tokenHash: string) {
    const row = await db.peerMockSession.findUnique({
      where: { inviteTokenHash: tokenHash },
      include: peerMockInclude,
    })
    return row && toStored(row)
  }

  async function save(sessionId: string, version: number, next: PeerMockSession) {
    return db.$transaction(async (tx) => {
      // The version check and bump make this a compare and swap on the session row.
      const { count } = await tx.peerMockSession.updateMany({
        where: { id: sessionId, version },
        data: {
          interviewerId: next.interviewerId,
          status: next.status,
          ...inviteColumns(next),
          version: { increment: 1 },
        },
      })
      if (count !== 1) return false

      await tx.peerMockRating.deleteMany({ where: { question: { sessionId } } })
      const ratings = Object.entries(next.ratings)
      if (ratings.length > 0) {
        await tx.peerMockRating.createMany({
          data: ratings.map(([questionId, { rating, note }]) => ({
            questionId,
            rating,
            note: note ?? null,
          })),
        })
      }
      return true
    })
  }

  async function complete(
    ...[sessionId, version, candidateId, updates]: Parameters<PeerMockStore['complete']>
  ) {
    return db.$transaction(async (tx) => {
      const { count } = await tx.peerMockSession.updateMany({
        where: { id: sessionId, version },
        data: { status: 'completed', version: { increment: 1 } },
      })
      if (count !== 1) return false

      // Applied in order, so two questions on one topic both count (PRD §5.2).
      for (const { topicId, outcome } of updates) {
        const where = { userId_topicId: { userId: candidateId, topicId } }
        const current = await tx.mastery.findUnique({
          where,
          select: { score: true, attempts: true },
        })
        const next = applyOutcome(current ?? INITIAL_MASTERY, outcome)
        await tx.mastery.upsert({
          where,
          create: { userId: candidateId, topicId, ...next },
          update: next,
        })
      }
      return true
    })
  }

  async function listForCandidate(candidateId: string, repoId: string) {
    return db.peerMockSession.findMany({
      where: { candidateId, repoId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, createdAt: true },
    })
  }

  return {
    findTopics,
    getFileContents: maps.getFileContents,
    create,
    findById,
    findByInviteHash,
    save,
    complete,
    listForCandidate,
  }
}
