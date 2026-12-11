-- CreateEnum
CREATE TYPE "PeerMockStatus" AS ENUM ('not_started', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "PeerRating" AS ENUM ('correct', 'partial', 'incorrect');

-- CreateTable
CREATE TABLE "PeerMockSession" (
    "id" TEXT NOT NULL,
    "repoId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "interviewerId" TEXT,
    "status" "PeerMockStatus" NOT NULL DEFAULT 'not_started',
    "inviteTokenHash" TEXT,
    "inviteExpiresAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PeerMockSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerMockQuestion" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "topicId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "referenceAnswer" TEXT NOT NULL,
    "citations" TEXT[],

    CONSTRAINT "PeerMockQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeerMockRating" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "rating" "PeerRating" NOT NULL,
    "note" TEXT,

    CONSTRAINT "PeerMockRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PeerMockSession_inviteTokenHash_key" ON "PeerMockSession"("inviteTokenHash");

-- CreateIndex
CREATE INDEX "PeerMockSession_candidateId_repoId_idx" ON "PeerMockSession"("candidateId", "repoId");

-- CreateIndex
CREATE UNIQUE INDEX "PeerMockQuestion_sessionId_position_key" ON "PeerMockQuestion"("sessionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "PeerMockRating_questionId_key" ON "PeerMockRating"("questionId");

-- AddForeignKey
ALTER TABLE "PeerMockSession" ADD CONSTRAINT "PeerMockSession_repoId_fkey" FOREIGN KEY ("repoId") REFERENCES "Repo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerMockQuestion" ADD CONSTRAINT "PeerMockQuestion_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PeerMockSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerMockQuestion" ADD CONSTRAINT "PeerMockQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "KnowledgeTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeerMockRating" ADD CONSTRAINT "PeerMockRating_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "PeerMockQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
