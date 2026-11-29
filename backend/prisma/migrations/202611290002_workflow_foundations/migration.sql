CREATE TYPE "ReviewDecision" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "CaseRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN');
CREATE TYPE "ConflictResult" AS ENUM ('PENDING', 'CLEAR', 'CONFLICT');
CREATE TYPE "CallStatus" AS ENUM ('RINGING', 'CONNECTED', 'ENDED', 'MISSED');

CREATE TABLE "VerificationRecord" (
 "id" SERIAL PRIMARY KEY, "lawyerId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "reviewerId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "decision" "ReviewDecision" NOT NULL DEFAULT 'PENDING', "documentKey" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "decidedAt" TIMESTAMP(3)
);
CREATE INDEX "VerificationRecord_lawyerId_createdAt_idx" ON "VerificationRecord"("lawyerId", "createdAt");

CREATE TABLE "CaseRequest" (
 "id" SERIAL PRIMARY KEY, "caseId" INTEGER NOT NULL REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "lawyerId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "status" "CaseRequestStatus" NOT NULL DEFAULT 'PENDING',
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "CaseRequest_caseId_lawyerId_key" UNIQUE ("caseId", "lawyerId")
);
CREATE INDEX "CaseRequest_lawyerId_status_idx" ON "CaseRequest"("lawyerId", "status");
CREATE TABLE "ConflictScreening" (
 "requestId" INTEGER PRIMARY KEY REFERENCES "CaseRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "result" "ConflictResult" NOT NULL DEFAULT 'PENDING', "notes" TEXT, "checkedAt" TIMESTAMP(3)
);
CREATE TABLE "CaseHistory" (
 "id" SERIAL PRIMARY KEY, "caseId" INTEGER NOT NULL REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "actorId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "event" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CaseHistory_caseId_createdAt_idx" ON "CaseHistory"("caseId", "createdAt");
CREATE TABLE "Conversation" (
 "id" SERIAL PRIMARY KEY, "caseId" INTEGER NOT NULL UNIQUE REFERENCES "Case"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "Message" ADD COLUMN "conversationId" INTEGER REFERENCES "Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Document" ADD COLUMN "objectKey" TEXT UNIQUE;
CREATE TABLE "CallRecord" (
 "id" SERIAL PRIMARY KEY, "conversationId" INTEGER NOT NULL REFERENCES "Conversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "callerId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "status" "CallStatus" NOT NULL DEFAULT 'RINGING', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "answeredAt" TIMESTAMP(3), "endedAt" TIMESTAMP(3)
);
CREATE INDEX "CallRecord_conversationId_createdAt_idx" ON "CallRecord"("conversationId", "createdAt");
CREATE TABLE "AuditLog" (
 "id" SERIAL PRIMARY KEY, "actorId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "action" TEXT NOT NULL, "resource" TEXT NOT NULL, "resourceId" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuditLog_resource_resourceId_createdAt_idx" ON "AuditLog"("resource", "resourceId", "createdAt");
