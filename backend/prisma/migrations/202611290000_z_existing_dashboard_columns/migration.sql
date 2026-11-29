ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "verificationRejectedAt" TIMESTAMP(3);
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "requestId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Message_senderId_requestId_key" ON "Message"("senderId", "requestId");
