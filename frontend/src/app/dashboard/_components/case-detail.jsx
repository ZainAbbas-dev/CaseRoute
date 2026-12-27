"use client";

import { Suspense, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";
import useAuthStore from "../../../store/useAuthStore";
import useResource from "../../../lib/use-resource";
import { clientNextStep, finishedStatuses, humanize } from "../../../lib/case-status.mjs";
import { formatDate, formatDateTime } from "../../../lib/format";
import { categoryText, splitAreaOfLaw } from "../../../lib/practice-areas";
import { Breadcrumb, Button, ButtonLink, CaseRoute, EmptyState, ErrorState, Facts, Notice, Panel, Skeleton, StatusBadge, TabPanel, Tabs } from "../../../components/ui";
import { CaseActions, CaseActivity, DraftEditor, LawyerMatching, Milestones } from "./case-parts";
import DocumentPanel from "./document-panel";
import { useDocumentTitle } from "./app-shell";
import styles from "./case.module.css";

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "documents", label: "Documents" },
  { id: "messages", label: "Messages" },
  { id: "activity", label: "Activity" },
];

export default function CaseDetail({ caseId }) {
  return (
    <Suspense fallback={<Skeleton lines={8} label="Loading case" />}>
      <CaseDetailContent caseId={caseId} />
    </Suspense>
  );
}

function CaseDetailContent({ caseId }) {
  const user = useAuthStore((state) => state.user);
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const tab = tabs.some((item) => item.id === params.get("tab")) ? params.get("tab") : "overview";
  const isLawyer = user?.role === "LAWYER";

  const detail = useResource(`/api/cases/single/${caseId}`, { caseId, refreshOnFocus: true, fallback: "Could not load this case." });
  const model = useResource(`/api/workflow/cases/${caseId}`, { caseId, fallback: "Could not load case progress." });
  const status = model.data?.record.status ?? detail.data?.status;
  const awaiting = !isLawyer && status === "AWAITING_ASSIGNMENT";
  const matches = useResource(awaiting ? `/api/workflow/cases/${caseId}/recommendations` : null, { caseId, fallback: "Could not load recommended lawyers." });
  const counterpartId = isLawyer ? detail.data?.userId : detail.data?.lawyerId;
  const lawyerCases = useResource(isLawyer ? `/api/cases/single/lawyer/${user.id}` : null);
  const clientName = lawyerCases.data?.find((item) => String(item.id) === String(caseId))?.user?.name;
  const messages = useResource(detail.data?.lawyerId ? `/api/messages/${caseId}` : null, { caseId, live: true });
  useDocumentTitle(detail.data?.title);

  const latestMessage = useMemo(() => messages.data?.findLast((item) => item.senderId === counterpartId) ?? null, [messages.data, counterpartId]);

  function reload() { detail.reload(); model.reload(); matches.reload(); }
  function selectTab(id) {
    const next = new URLSearchParams(params);
    if (id === "overview") next.delete("tab"); else next.set("tab", id);
    router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
  }

  const listHref = isLawyer ? "/dashboard/lawyer/cases" : "/dashboard/user/cases";
  const listLabel = isLawyer ? "Cases" : "My cases";
  if (detail.error) {
    return (
      <>
        <Breadcrumb items={[{ label: listLabel, href: listHref }, { label: `Case ${caseId}` }]} />
        <div className="mt-6"><ErrorState title="We couldn't open this case" message={`${detail.error} It may not exist, or you may not have access to it.`} onRetry={reload} /></div>
        <ButtonLink href={listHref} variant="secondary" className="mt-6">Back to {listLabel.toLowerCase()}</ButtonLink>
      </>
    );
  }
  if (!detail.data) return <Skeleton lines={8} label="Loading case" />;

  const record = model.data?.record;
  // For "Other" cases the first line of the details names the area of law; it is shown with the category instead.
  const otherDetails = record?.category === "OTHER" ? splitAreaOfLaw(record.details).rest : record?.details;
  const caseData = detail.data;
  const finished = finishedStatuses.includes(status);
  const chatHref = `/dashboard/chat/${caseId}`;
  const lawyerName = caseData.lawyer?.name;
  const canWrite = isLawyer && ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"].includes(status);
  const latestUpdate = model.data?.updates.find((entry) => entry.kind !== "INTERNAL");
  const next = !isLawyer && record ? clientNextStep({ ...record, lawyer: caseData.lawyer }) : null;
  const tabList = tabs.map((item) => item.id === "documents" ? { ...item, extra: caseData._count?.documents ? <span className="text-sm font-normal text-muted">({caseData._count.documents})</span> : null } : item);

  return (
    <>
      <Breadcrumb items={[{ label: listLabel, href: listHref }, { label: caseData.title }]} />
      <div className={styles.caseHeader}>
        <div>
          <h1>{caseData.title}</h1>
          <div className={styles.caseMeta}>
            <StatusBadge status={status} />
            <span>Case {caseId}</span>
            <span>Opened {formatDate(caseData.createdAt)}</span>
          </div>
        </div>
        {lawyerName && <ButtonLink href={chatHref} icon={MessageSquare} variant={finished ? "secondary" : "primary"}>{isLawyer ? "Message client" : "Message your lawyer"}</ButtonLink>}
      </div>

      <Panel className={styles.routePanel} title="Case route" description="Where this case is now, and the stops still to come.">
        <CaseRoute status={status} />
      </Panel>

      <div className={styles.tabArea}>
        <Tabs label="Case sections" tabs={tabList} value={tab} onChange={selectTab} />

        <TabPanel id="overview" active={tab === "overview"}>
          {model.error ? <ErrorState message={model.error} onRetry={model.reload} /> : !model.data ? <Skeleton lines={6} label="Loading case progress" /> : (
            <div className={styles.overview}>
              <div className={styles.overviewMain}>
                {(model.data.actions.length > 0 || next) && (
                  <Panel title={isLawyer ? "Case actions" : "What to do next"}>
                    <div className={styles.next}>
                      {next && <><h2>{next.label}</h2><p>{next.detail}</p></>}
                      {!next && isLawyer && <p>Move the case along its route when work starts, pauses or is finished.</p>}
                      <CaseActions caseId={caseId} actions={model.data.actions} assessment={model.data.assessment} onDone={reload} />
                      {status === "DRAFT" && !isLawyer && <DraftEditor record={record} onDone={reload} />}
                    </div>
                  </Panel>
                )}
                {!isLawyer && (status === "AWAITING_ASSIGNMENT" || model.data.requests.length > 0) && (
                  <LawyerMatching caseId={caseId} record={record} requests={model.data.requests} matches={matches.data} matchesError={matches.error} onDone={reload} />
                )}
                <Panel title="Latest update">
                  {latestUpdate ? (
                    <>
                      <p className={styles.latest}>{latestUpdate.body}</p>
                      <p className={`${styles.meta} mt-2`}>{humanize(latestUpdate.kind)} · {formatDateTime(latestUpdate.createdAt)}</p>
                      <Button variant="text" size="small" className="mt-2 -ml-2" onClick={() => selectTab("activity")}>See all activity</Button>
                    </>
                  ) : <p className={styles.meta}>{isLawyer ? "You haven't posted an update yet. Post one from the Activity tab." : "No progress update posted yet."}</p>}
                </Panel>
                <Milestones caseId={caseId} milestones={model.data.milestones} canWrite={canWrite} onDone={reload} />
              </div>
              <div className={styles.overviewSide}>
                <Panel title="Case details">
                  <Facts items={[
                    { label: isLawyer ? "Client" : "Lawyer", value: isLawyer ? (clientName || "Your client") : lawyerName || "Not assigned yet" },
                    record.category && { label: "Category", value: categoryText(record.category, record.details) },
                    record.urgency && { label: "Urgency", value: humanize(record.urgency) },
                    record.jurisdiction && { label: "Jurisdiction", value: record.jurisdiction },
                    record.location && { label: "Location", value: record.location },
                    record.importantDate && { label: "Important date", value: formatDate(record.importantDate) },
                    record.opposingParties.length > 0 && { label: "Opposing parties", value: record.opposingParties.join(", ") },
                    { label: "Documents ready", value: `${caseData._count?.documents ?? 0} scanned documents` },
                  ]} />
                </Panel>
                <Panel title="Description">
                  <p className={styles.description}>{record.description}</p>
                  {otherDetails && <><h3 className={`${styles.subheading} mt-4`}>Additional details</h3><p className={styles.description}>{otherDetails}</p></>}
                </Panel>
              </div>
            </div>
          )}
        </TabPanel>

        <TabPanel id="documents" active={tab === "documents"}>
          <DocumentPanel caseId={caseId} userId={user?.id} readOnly={finished} />
        </TabPanel>

        <TabPanel id="messages" active={tab === "messages"}>
          <Panel title="Messages">
            {!lawyerName ? (
              <EmptyState compact icon={MessageSquare} title="Messaging opens once a lawyer is assigned">When a lawyer accepts your request, you can message and call them here.</EmptyState>
            ) : (
              <div className={styles.messagePreview}>
                {latestMessage ? (
                  <>
                    <p className={styles.meta}>Latest message from {latestMessage.sender?.name} · {formatDateTime(latestMessage.createdAt)}</p>
                    <p className={styles.quote}>{latestMessage.text || "Sent an attachment."}</p>
                  </>
                ) : <p className={styles.meta}>No messages from {isLawyer ? "your client" : lawyerName} yet.</p>}
                <div><ButtonLink href={chatHref} icon={MessageSquare}>{finished ? "View conversation" : "Open conversation"}</ButtonLink></div>
              </div>
            )}
          </Panel>
        </TabPanel>

        <TabPanel id="activity" active={tab === "activity"}>
          {model.error ? <ErrorState message={model.error} onRetry={model.reload} /> : !model.data ? <Skeleton lines={6} /> : (
            <CaseActivity caseId={caseId} updates={model.data.updates} history={model.data.history} canWrite={canWrite} onDone={reload} />
          )}
        </TabPanel>
      </div>
      {status === "CANCELLED" && <Notice tone="info" className="mt-6">This case was cancelled. Its documents and history remain available.</Notice>}
    </>
  );
}
