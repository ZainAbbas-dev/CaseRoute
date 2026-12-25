"use client";

import Link from "next/link";
import { ArrowRight, Briefcase, CalendarDays, Inbox } from "lucide-react";
import useAuthStore from "../../../store/useAuthStore";
import useResource from "../../../lib/use-resource";
import { humanize } from "../../../lib/case-status.mjs";
import { formatDate, formatDateTime, isSameDay, relativeDays, withinDays } from "../../../lib/format";
import { Badge, ButtonLink, EmptyState, ErrorState, PageHeader, Panel, Skeleton, Stat, StatusBadge } from "../../../components/ui";
import VerificationNotice from "./_components/verification-notice";
import styles from "../_components/case.module.css";
import dash from "../_components/dashboard.module.css";
import CaseLink from "../_components/case-link";

const activeStatuses = ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"];

export default function LawyerDashboard() {
  const user = useAuthStore((state) => state.user);
  const cases = useResource(user ? `/api/cases/single/lawyer/${user.id}` : null, { fallback: "Could not load your cases.", refreshOnFocus: true });
  const requests = useResource("/api/workflow/requests/incoming", { refreshOnFocus: true });
  const verification = useResource("/api/lawyer/verification", { live: false });
  const reports = useResource("/api/analytics?days=365");

  const active = (cases.data ?? []).filter((item) => activeStatuses.includes(item.status));
  const pending = (requests.data ?? []).filter((item) => item.status === "PENDING");
  const upcoming = reports.data?.tables.upcoming ?? [];
  const today = upcoming.filter((item) => isSameDay(item.dueAt));
  const deadlines = upcoming.filter((item) => item.kind === "DEADLINE" && withinDays(item.dueAt, 14));

  return (
    <>
      <PageHeader title="Lawyer dashboard" description={`Welcome back, ${user?.name}. Here is what needs your attention today.`}
        actions={<ButtonLink href="/dashboard/lawyer/requests" icon={Inbox}>Review case requests</ButtonLink>} />
      <div className={dash.stack}>
        <VerificationNotice verification={verification.data} />
        <div className={dash.stats}>
          <Stat label="Active cases" value={cases.data ? active.length : "—"} href="/dashboard/lawyer/cases" />
          <Stat label="Requests waiting" value={requests.data ? pending.length : "—"} href="/dashboard/lawyer/requests" />
          <Stat label="Today's hearings and deadlines" value={reports.data ? today.length : "—"} href="/dashboard/lawyer/calendar" />
          <Stat label="Deadlines in the next 14 days" value={reports.data ? deadlines.length : "—"} href="/dashboard/lawyer/calendar" />
        </div>

        <div className={dash.columns}>
          <div className={dash.stack}>
            <Panel title="Today's schedule" actions={<Link className="text-link text-sm" href="/dashboard/lawyer/calendar">Open calendar</Link>}>
              {reports.error ? <p className={styles.meta}>Your schedule is unavailable right now.</p> : !reports.data ? <Skeleton lines={2} /> : today.length === 0 ? (
                <p className={styles.meta}>Nothing scheduled today.{upcoming[0] && <> Your next date is <strong>{upcoming[0].title}</strong> on {formatDate(upcoming[0].dueAt)}.</>}</p>
              ) : (
                <ul className={dash.dates}>
                  {today.map((item) => (
                    <li key={item.id}>
                      <Badge tone={item.kind === "HEARING" ? "info" : "warning"}>{item.kind === "HEARING" ? "Hearing" : "Deadline"}</Badge>
                      <CaseLink caseId={item.caseId} className={styles.caseLink} href={`/dashboard/lawyer/case/${item.caseId}`}>{item.title}</CaseLink>
                      <p className={styles.meta}>{formatDateTime(item.dueAt)} · Case {item.caseId}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="New case requests" actions={pending.length > 0 && <Link className="text-link text-sm" href="/dashboard/lawyer/requests">Review all</Link>}>
              {requests.error ? <p className={styles.meta}>Case requests are unavailable right now.</p> : !requests.data ? <Skeleton lines={2} /> : pending.length === 0 ? (
                <p className={styles.meta}>No requests are waiting for you.</p>
              ) : (
                <ul className={dash.todo}>
                  {pending.slice(0, 4).map((request) => (
                    <li key={request.id}>
                      <div><strong className="break-words">{request.case.title}</strong>
                        <p className={styles.meta}>{humanize(request.case.category) || "Category not set"} · {request.case.jurisdiction} · {request.screening?.result === "CLEAR" ? "Screening cleared" : "Needs conflict screening"}</p></div>
                      <ButtonLink href="/dashboard/lawyer/requests" variant="secondary" size="small" icon={ArrowRight}>Review</ButtonLink>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Active cases" actions={<Link className="text-link text-sm" href="/dashboard/lawyer/cases">View all cases</Link>}>
              {cases.error ? <ErrorState message={cases.error} onRetry={cases.reload} /> : cases.loading ? <Skeleton lines={4} /> : active.length === 0 ? (
                <EmptyState compact icon={Briefcase} title="No active cases">Cases you accept appear here.</EmptyState>
              ) : (
                <ul className={styles.rows}>
                  {active.slice(0, 6).map((item) => (
                    <li key={item.id} className={styles.row}>
                      <div className="min-w-0">
                        <CaseLink caseId={item.id} className={styles.caseLink} href={`/dashboard/lawyer/case/${item.id}`}>{item.title}</CaseLink>
                        <p className={styles.meta}>{item.user?.name || "Client"} · Case {item.id}</p>
                      </div>
                      <StatusBadge status={item.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Upcoming deadlines" actions={<Link className="text-link text-sm" href="/dashboard/lawyer/calendar">See all</Link>}>
            {reports.error ? <p className={styles.meta}>Deadlines are unavailable right now.</p> : !reports.data ? <Skeleton lines={3} /> : deadlines.length === 0 ? (
              <EmptyState compact icon={CalendarDays} title="No deadlines in the next 14 days">Add deadlines from a case&apos;s overview.</EmptyState>
            ) : (
              <ul className={dash.dates}>
                {deadlines.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <CaseLink caseId={item.caseId} className={styles.caseLink} href={`/dashboard/lawyer/case/${item.caseId}`}>{item.title}</CaseLink>
                    <p className={styles.meta}>{formatDate(item.dueAt)} · {relativeDays(item.dueAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
