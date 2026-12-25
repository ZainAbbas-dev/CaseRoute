"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, FolderOpen, Plus } from "lucide-react";
import useAuthStore from "../../../store/useAuthStore";
import useResource from "../../../lib/use-resource";
import { activeStatuses, clientNextStep, finishedStatuses, pendingStatuses } from "../../../lib/case-status.mjs";
import { formatDate, relativeDays } from "../../../lib/format";
import { Badge, ButtonLink, EmptyState, ErrorState, PageHeader, Panel, Skeleton, Stat } from "../../../components/ui";
import { ClientCaseCard } from "../_components/case-card";
import styles from "../_components/case.module.css";
import dash from "../_components/dashboard.module.css";
import CaseLink from "../_components/case-link";

export default function ClientDashboard() {
  const user = useAuthStore((state) => state.user);
  const cases = useResource(user ? `/api/cases/user/${user.id}` : null, { fallback: "Could not load your cases." });
  const unread = useResource("/api/messages/unread");
  const reports = useResource("/api/analytics?days=365");

  const list = cases.data ?? [];
  const unreadByCase = new Map((unread.data ?? []).map((item) => [item.caseId, item.unread]));
  const unreadTotal = [...unreadByCase.values()].reduce((sum, value) => sum + value, 0);
  const current = list.filter((item) => !finishedStatuses.includes(item.status));
  const todo = current.map((item) => ({ record: item, step: clientNextStep(item, unreadByCase.get(item.id) || 0) })).filter((item) => item.step);
  const upcoming = reports.data?.tables.upcoming ?? [];
  const nextDate = upcoming[0];

  return (
    <>
      <PageHeader title="Client dashboard" description={`Welcome back, ${user?.name}. Here is where your cases stand.`}
        actions={<ButtonLink href="/dashboard/user/new-case" icon={Plus}>Start a new case</ButtonLink>} />

      {cases.error ? <ErrorState message={cases.error} onRetry={cases.reload} /> : cases.loading ? <Skeleton lines={8} label="Loading your cases" /> : list.length === 0 ? (
        <Panel>
          <EmptyState icon={FolderOpen} title="You haven't started a case yet"
            actions={<ButtonLink href="/dashboard/user/new-case" icon={Plus}>Describe your case</ButtonLink>}>
            Describe what happened in your own words. You can save a draft and finish it later.
          </EmptyState>
        </Panel>
      ) : (
        <div className={dash.stack}>
          <div className={dash.stats}>
            <Stat label="Active cases" value={list.filter((item) => activeStatuses.includes(item.status)).length} href="/dashboard/user/cases" />
            <Stat label="Waiting for a lawyer" value={list.filter((item) => pendingStatuses.includes(item.status)).length} href="/dashboard/user/cases" />
            <Stat label="Unread messages" value={unread.data ? unreadTotal : "—"} href="/dashboard/messages" />
            <Stat label="Next hearing or deadline" value={nextDate ? formatDate(nextDate.dueAt) : "None"} href="/dashboard/user/schedule" />
          </div>

          <div className={dash.columns}>
            <div className={dash.stack}>
              <Panel title="What to do next" description="Steps that need you.">
                {todo.length === 0 ? <p className={styles.meta}>Nothing needs your attention right now. We&apos;ll show your next step here when there is one.</p> : (
                  <ul className={dash.todo}>
                    {todo.map(({ record, step }) => (
                      <li key={record.id}>
                        <div><strong>{step.label}</strong><p className={styles.meta}>{record.title} · {step.detail}</p></div>
                        <ButtonLink href={step.label === "Reply to your lawyer" ? `/dashboard/chat/${record.id}` : `/dashboard/user/case/${record.id}`} variant="secondary" size="small" icon={ArrowRight}>
                          {step.label === "Reply to your lawyer" ? "Open messages" : "Open case"}
                        </ButtonLink>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Current cases" flush actions={<Link className="text-link text-sm" href="/dashboard/user/cases">View all cases</Link>}>
                {current.length === 0 ? <EmptyState compact title="No open cases">Your resolved, closed and cancelled cases are in My cases.</EmptyState> : (
                  <ul className={styles.caseCards}>{current.slice(0, 5).map((record) => <ClientCaseCard key={record.id} record={record} />)}</ul>
                )}
              </Panel>
            </div>

            <Panel title="Upcoming dates" actions={<Link className="text-link text-sm" href="/dashboard/user/schedule">See all</Link>}>
              {reports.error ? <p className={styles.meta}>Upcoming dates are unavailable right now.</p> : !reports.data ? <Skeleton lines={3} /> : upcoming.length === 0 ? (
                <EmptyState compact icon={CalendarDays} title="No upcoming hearings or deadlines">Your lawyer adds them to your case.</EmptyState>
              ) : (
                <ul className={dash.dates}>
                  {upcoming.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      <Badge tone={item.kind === "HEARING" ? "info" : "warning"}>{item.kind === "HEARING" ? "Hearing" : "Deadline"}</Badge>
                      <CaseLink caseId={item.caseId} className={styles.caseLink} href={`/dashboard/user/case/${item.caseId}`}>{item.title}</CaseLink>
                      <p className={styles.meta}>{formatDate(item.dueAt)} · {relativeDays(item.dueAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
