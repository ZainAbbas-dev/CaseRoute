DELETE FROM public."Message"
WHERE "caseId" IN (SELECT id FROM reset_cases)
   OR "senderId" IN (SELECT id FROM reset_users)
   OR "recipientId" IN (SELECT id FROM reset_users);

DELETE FROM public."AuditLog"
WHERE "actorId" IN (SELECT id FROM reset_users)
   OR (resource = 'document' AND "resourceId" IN (SELECT id::text FROM reset_documents))
   OR (resource = 'lawyer-verification' AND "resourceId" IN (SELECT id::text FROM reset_users));

DELETE FROM public."Document" WHERE id IN (SELECT id FROM reset_documents);

DELETE FROM public."CallRecord"
WHERE "conversationId" IN (
    SELECT id FROM public."Conversation" WHERE "caseId" IN (SELECT id FROM reset_cases)
  ) OR "callerId" IN (SELECT id FROM reset_users)
    OR "recipientId" IN (SELECT id FROM reset_users);

DELETE FROM public."Conversation" WHERE "caseId" IN (SELECT id FROM reset_cases);
DELETE FROM public."ConflictScreening" WHERE "requestId" IN (SELECT id FROM reset_requests);
DELETE FROM public."CaseRequest" WHERE id IN (SELECT id FROM reset_requests);
DELETE FROM public."CaseMilestone" WHERE "caseId" IN (SELECT id FROM reset_cases);
DELETE FROM public."CaseUpdate"
WHERE "caseId" IN (SELECT id FROM reset_cases) OR "authorId" IN (SELECT id FROM reset_users);
DELETE FROM public."CaseHistory"
WHERE "caseId" IN (SELECT id FROM reset_cases) OR "actorId" IN (SELECT id FROM reset_users);

DELETE FROM public."Case" WHERE id IN (SELECT id FROM reset_cases);
UPDATE public."Case"
SET "lawyerId" = NULL,
    status = CASE WHEN status IN ('ASSIGNED', 'IN_PROGRESS', 'ON_HOLD')
      THEN 'AWAITING_ASSIGNMENT' ELSE status END
WHERE "lawyerId" IN (SELECT id FROM reset_users);

DELETE FROM public."VerificationRecord" WHERE "lawyerId" IN (SELECT id FROM reset_users);
DELETE FROM public."LawyerProfile" WHERE "userId" IN (SELECT id FROM reset_users);
DELETE FROM public."User" WHERE id IN (SELECT id FROM reset_users);
