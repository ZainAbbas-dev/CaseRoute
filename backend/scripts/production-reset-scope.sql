LOCK TABLE public."User", public."Case", public."Document", public."Message",
  public."LawyerProfile", public."VerificationRecord", public."CaseRequest",
  public."ConflictScreening", public."CaseHistory", public."CaseUpdate",
  public."CaseMilestone", public."Conversation", public."CallRecord",
  public."AuditLog", public."AssistantThread", public."AssistantMessage",
  public."AssistantQuota", public."EmailVerification", public."Session"
  IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE reset_users ON COMMIT DROP AS
  SELECT id FROM public."User" WHERE role IN ('USER', 'LAWYER');

CREATE TEMP TABLE reset_cases ON COMMIT DROP AS
  SELECT id FROM public."Case" WHERE "userId" IN (SELECT id FROM reset_users);

CREATE TEMP TABLE reset_requests ON COMMIT DROP AS
  SELECT id FROM public."CaseRequest"
  WHERE "caseId" IN (SELECT id FROM reset_cases) OR "lawyerId" IN (SELECT id FROM reset_users);

CREATE TEMP TABLE reset_documents ON COMMIT DROP AS
  SELECT id FROM public."Document"
  WHERE "caseId" IN (SELECT id FROM reset_cases) OR "uploadedBy" IN (SELECT id FROM reset_users);
