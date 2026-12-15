import 'server-only'
import { Prisma, type PrismaClient } from '@/lib/generated/prisma/client'
import { formatCitation, parseCitation, type Citation } from '@/lib/rules/citations'
import type { KnowledgeTopic } from '@/lib/rules/knowledge-map'
import type { KnowledgeMapStore } from '@/lib/services/knowledge-map'

// Callers check that the repo belongs to the user (getByIdForUser) before using this store.

/** Citations read back from the database. They were checked before saving, so they parse. */
export function toSavedCitations(texts: string[]): Citation[] {
  return texts.map((text) => parseCitation(text)).filter((c): c is Citation => !!c)
}

function toTopic(row: { title: string; summary: string; citations: string[] }): KnowledgeTopic {
  return { title: row.title, summary: row.summary, citations: toSavedCitations(row.citations) }
}

/** The repo's saved topics in order with their ids, or null if it has no map yet. */
export async function findSavedTopics(
  db: PrismaClient,
  repoId: string,
): Promise<(KnowledgeTopic & { id: string })[] | null> {
  const rows = await db.knowledgeTopic.findMany({
    where: { repoId },
    orderBy: { position: 'asc' },
    select: { id: true, title: true, summary: true, citations: true },
  })
  return rows.length > 0 ? rows.map((row) => ({ id: row.id, ...toTopic(row) })) : null
}

export function createKnowledgeMapStore(db: PrismaClient): KnowledgeMapStore {
  async function findTopics(repoId: string) {
    const rows = await db.knowledgeTopic.findMany({
      where: { repoId },
      orderBy: { position: 'asc' },
      select: { title: true, summary: true, citations: true },
    })
    return rows.length > 0 ? rows.map(toTopic) : null
  }

  async function saveTopics(repoId: string, topics: KnowledgeTopic[]) {
    try {
      await db.knowledgeTopic.createMany({
        data: topics.map((topic, position) => ({
          repoId,
          position,
          title: topic.title,
          summary: topic.summary,
          citations: topic.citations.map(formatCitation),
        })),
      })
      return topics
    } catch (error) {
      const raced = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!raced) throw error
      // Another request saved a map for this repo first; keep that one.
      const existing = await findTopics(repoId)
      if (!existing) throw error
      return existing
    }
  }

  async function getFileContents(repoId: string) {
    const rows = await db.repoFile.findMany({
      where: { repoId, content: { not: null } },
      orderBy: { position: 'asc' },
      select: { path: true, content: true },
    })
    return new Map(rows.map((row) => [row.path, row.content ?? '']))
  }

  async function saveFileContents(repoId: string, contents: ReadonlyMap<string, string>) {
    await db.$transaction(
      [...contents].map(([path, content]) =>
        db.repoFile.update({ where: { repoId_path: { repoId, path } }, data: { content } }),
      ),
    )
  }

  return { findTopics, saveTopics, getFileContents, saveFileContents }
}
