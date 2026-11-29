ALTER TABLE "LawyerProfile" ADD COLUMN qualifications TEXT NOT NULL DEFAULT '',
  ADD COLUMN "licenseNumber" TEXT NOT NULL DEFAULT '', ADD COLUMN jurisdiction TEXT NOT NULL DEFAULT '',
  ADD COLUMN biography TEXT NOT NULL DEFAULT '', ADD COLUMN available BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "suspendedAt" TIMESTAMP(3);
ALTER TABLE "Case" ADD COLUMN jurisdiction TEXT NOT NULL DEFAULT '', ADD COLUMN location TEXT NOT NULL DEFAULT '',
  ADD COLUMN "opposingParties" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "importantDate" TIMESTAMP(3), ADD COLUMN details TEXT NOT NULL DEFAULT '';
UPDATE "Case" SET status = CASE WHEN "lawyerId" IS NULL THEN 'AWAITING_ASSIGNMENT' ELSE 'ASSIGNED' END WHERE status = 'PENDING';
ALTER TABLE "Case" ALTER COLUMN status SET DEFAULT 'DRAFT';
ALTER TABLE "Case" ADD CONSTRAINT "Case_status_lifecycle_check" CHECK (status IN ('DRAFT','SUBMITTED','UNDER_ASSESSMENT','AWAITING_ASSIGNMENT','ASSIGNED','IN_PROGRESS','ON_HOLD','RESOLVED','CLOSED','CANCELLED'));
ALTER TABLE "VerificationRecord" ADD COLUMN reason TEXT;
ALTER TABLE "CaseRequest" ADD COLUMN reason TEXT;
ALTER TABLE "CaseRequest" DROP CONSTRAINT IF EXISTS "CaseRequest_caseId_lawyerId_key";
DROP INDEX IF EXISTS "CaseRequest_caseId_lawyerId_key";
CREATE INDEX "CaseRequest_caseId_status_idx" ON "CaseRequest"("caseId", status);
CREATE UNIQUE INDEX "CaseRequest_one_pending_per_case" ON "CaseRequest"("caseId") WHERE status = 'PENDING';
ALTER TABLE "ConflictScreening" ADD COLUMN "potentialMatch" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CaseHistory" ADD COLUMN "fromStatus" TEXT, ADD COLUMN "toStatus" TEXT, ADD COLUMN reason TEXT;
CREATE TABLE "CaseMilestone" (
  id SERIAL PRIMARY KEY, "caseId" INTEGER NOT NULL REFERENCES "Case"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, "dueAt" TIMESTAMP(3) NOT NULL, "completedAt" TIMESTAMP(3)
);
CREATE INDEX "CaseMilestone_caseId_dueAt_idx" ON "CaseMilestone"("caseId", "dueAt");
CREATE TABLE "CaseUpdate" (
  id SERIAL PRIMARY KEY, "caseId" INTEGER NOT NULL REFERENCES "Case"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "authorId" INTEGER NOT NULL, body TEXT NOT NULL, kind TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "CaseUpdate_caseId_createdAt_idx" ON "CaseUpdate"("caseId", "createdAt");
