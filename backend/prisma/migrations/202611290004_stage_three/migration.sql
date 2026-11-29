ALTER TABLE "Document" ALTER COLUMN "fileData" DROP NOT NULL,
  ADD COLUMN "sizeBytes" INTEGER, ADD COLUMN category TEXT NOT NULL DEFAULT 'OTHER',
  ADD COLUMN description TEXT NOT NULL DEFAULT '', ADD COLUMN "storageState" TEXT NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "Document_caseId_storageState_createdAt_idx" ON "Document"("caseId", "storageState", "createdAt");
ALTER TABLE "Message" ADD COLUMN "readAt" TIMESTAMP(3), ADD COLUMN "recipientId" INTEGER,
  ADD COLUMN "attachmentId" INTEGER REFERENCES "Document"(id) ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Message_caseId_id_idx" ON "Message"("caseId", id);
ALTER TYPE "CallStatus" ADD VALUE 'DECLINED';
ALTER TYPE "CallStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "CallStatus" ADD VALUE 'FAILED';
ALTER TABLE "CallRecord" ADD COLUMN "recipientId" INTEGER, ADD COLUMN "callerSocket" TEXT, ADD COLUMN "recipientSocket" TEXT;
CREATE UNIQUE INDEX "CallRecord_active_conversation_key" ON "CallRecord"("conversationId") WHERE status IN ('RINGING', 'CONNECTED');
CREATE TABLE "AssistantThread" (
  id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  title TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "AssistantThread_userId_id_idx" ON "AssistantThread"("userId", id);
CREATE TABLE "AssistantMessage" (
  id SERIAL PRIMARY KEY, "threadId" INTEGER NOT NULL REFERENCES "AssistantThread"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  question TEXT NOT NULL, answer JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "AssistantMessage_threadId_id_idx" ON "AssistantMessage"("threadId", id);
