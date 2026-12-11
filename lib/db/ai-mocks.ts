import 'server-only'
import type { PrismaClient } from '@/lib/generated/prisma/client'
import type { AiMockStore } from '@/lib/services/ai-mock'

export function createAiMockStore(_db: PrismaClient): AiMockStore {
  throw new Error('not implemented')
}
