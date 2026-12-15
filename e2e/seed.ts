import { Client } from 'pg'
import { e2eDatabaseUrl } from './database'

/** E2E users. Each spec has its own candidate, so the `ai` limit (1 running) never collides. */
export const USERS = {
  peerCandidate: { sub: 'e2e-peer-candidate', name: 'Peer Candidate' },
  interviewer: { sub: 'e2e-interviewer', name: 'Interviewer' },
  aiCandidate: { sub: 'e2e-ai-candidate', name: 'AI Candidate' },
} as const

/** Repo ids match the server actions' id check (`^[a-z0-9]{1,64}$`). */
export const REPOS = {
  peer: { id: 'e2erepopeer', userId: USERS.peerCandidate.sub },
  ai: { id: 'e2erepoai', userId: USERS.aiCandidate.sub },
} as const

export const COMMIT_SHA = '0123456789abcdef0123456789abcdef01234567'

export const hasDatabase = Boolean(process.env.E2E_DATABASE_URL)

const FILES = [
  {
    path: 'src/auth.ts',
    content:
      'export const sign = (id: string) => jwt.sign({ id })\nexport const verify = jwt.verify\n',
  },
  { path: 'src/db.ts', content: 'export const db = new PrismaClient()\n' },
]

const TOPICS = [
  { title: 'Auth', summary: 'JWT signing in src/auth.ts.', citations: ['src/auth.ts:1-2'] },
  { title: 'Database', summary: 'One Prisma client.', citations: ['src/db.ts'] },
]

/**
 * Resets the E2E database and seeds one imported repo with a knowledge map per candidate,
 * as if they had imported it and built the map. Test data only, so plain SQL is fine here.
 * Only global setup calls it, with the URL e2eDatabaseUrl() has checked.
 */
export async function seedDatabase(connectionString: string) {
  const client = new Client({ connectionString })
  await client.connect()
  try {
    await client.query('TRUNCATE "Repo", "RateLimitEvent", "Mastery" CASCADE')
    for (const repo of Object.values(REPOS)) {
      await client.query(
        'INSERT INTO "Repo" ("id", "userId", "owner", "name", "commitSha") VALUES ($1, $2, $3, $4, $5)',
        [repo.id, repo.userId, 'e2e-owner', repo.id, COMMIT_SHA],
      )
      for (const [position, file] of FILES.entries()) {
        await client.query(
          'INSERT INTO "RepoFile" ("id", "repoId", "path", "size", "position", "content") VALUES ($1, $2, $3, $4, $5, $6)',
          [
            `${repo.id}f${position}`,
            repo.id,
            file.path,
            file.content.length,
            position,
            file.content,
          ],
        )
      }
      for (const [position, topic] of TOPICS.entries()) {
        await client.query(
          'INSERT INTO "KnowledgeTopic" ("id", "repoId", "position", "title", "summary", "citations") VALUES ($1, $2, $3, $4, $5, $6)',
          [
            `${repo.id}t${position}`,
            repo.id,
            position,
            topic.title,
            topic.summary,
            topic.citations,
          ],
        )
      }
    }
  } finally {
    await client.end()
  }
}

/**
 * Clears one user's rate limit events, so a retried or repeated spec starts under the `ai`
 * limit (20 an hour) like a first run.
 */
export async function resetRateLimits(userId: string) {
  const connectionString = e2eDatabaseUrl()
  if (!connectionString) return
  const client = new Client({ connectionString })
  await client.connect()
  try {
    await client.query('DELETE FROM "RateLimitEvent" WHERE "userId" = $1', [userId])
  } finally {
    await client.end()
  }
}
