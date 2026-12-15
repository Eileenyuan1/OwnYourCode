-- CreateEnum
CREATE TYPE "AiMockStatus" AS ENUM ('not_started', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "AiMockVerdict" AS ENUM ('consistent', 'unclear', 'contradicts');

-- CreateTable
CREATE TABLE "AiMockSession" (
    "id" TEXT NOT NULL,
    "repoId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "status" "AiMockStatus" NOT NULL DEFAULT 'not_started',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiMockSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiMockQuestion" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "topicId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "citations" TEXT[],
    "answer" TEXT,
    "verdict" "AiMockVerdict",
    "feedback" TEXT,
    "verdictCitation" TEXT,
    "followUpPrompt" TEXT,
    "followUpAnswer" TEXT,
    "followUpVerdict" "AiMockVerdict",
    "followUpFeedback" TEXT,
    "followUpCitation" TEXT,

    CONSTRAINT "AiMockQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiMockSession_candidateId_repoId_idx" ON "AiMockSession"("candidateId", "repoId");

-- CreateIndex
CREATE UNIQUE INDEX "AiMockQuestion_sessionId_position_key" ON "AiMockQuestion"("sessionId", "position");

-- AddForeignKey
ALTER TABLE "AiMockSession" ADD CONSTRAINT "AiMockSession_repoId_fkey" FOREIGN KEY ("repoId") REFERENCES "Repo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiMockQuestion" ADD CONSTRAINT "AiMockQuestion_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AiMockSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiMockQuestion" ADD CONSTRAINT "AiMockQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "KnowledgeTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

