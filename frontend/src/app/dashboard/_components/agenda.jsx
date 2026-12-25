"use client";

import useResource from "../../../lib/use-resource";
import { formatMonth, isSameDay, relativeDays } from "../../../lib/format";
import { Badge, EmptyState, ErrorState, Notice, Panel, Skeleton } from "../../../components/ui";
import styles from "./case.module.css";
import dash from "./dashboard.module.css";
import CaseLink from "./case-link";

const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });

/** Upcoming hearings and deadlines from the analytics endpoint, grouped by month. */
export default function Agenda({ caseBase, emptyIcon, emptyText }) {
  const reports = useResource("/api/analytics?days=365", { fallback: "Could not load upcoming dates." });
  if (reports.error) return <ErrorState message={reports.error} onRetry={reports.reload} />;
  if (!reports.data) return <Skeleton lines={6} label="Loading upcoming dates" />;
  const items = reports.data.tables.upcoming ?? [];
  if (!items.length) return <Panel><EmptyState icon={emptyIcon} title="No upcoming hearings or deadlines">{emptyText}</EmptyState></Panel>;
  const months = items.reduce((groups, item) => {
    const key = formatMonth(item.dueAt);
    (groups[key] ||= []).push(item);
    return groups;
  }, {});
  return (
    <div className={dash.agenda}>
      {items.length >= 15 && <Notice tone="info">Showing the next 15 dates. Open a case to see all of its dates.</Notice>}
      {Object.entries(months).map(([month, entries]) => (
        <section key={month} className={dash.agendaMonth} aria-label={month}>
          <h2>{month}</h2>
          <ul className={dash.agendaList}>
            {entries.map((item) => (
              <li key={item.id} className={dash.agendaItem} data-today={isSameDay(item.dueAt)}>
                <span className={dash.day} aria-hidden="true"><strong>{dayFormat.format(new Date(item.dueAt))}</strong><span>{weekdayFormat.format(new Date(item.dueAt))}</span></span>
                <div>
                  <CaseLink caseId={item.caseId} className={styles.caseLink} href={`${caseBase}/${item.caseId}`}>{item.title}</CaseLink>
                  <p className={styles.meta}>{relativeDays(item.dueAt)} · Case {item.caseId}</p>
                </div>
                <Badge tone={item.kind === "HEARING" ? "info" : "warning"}>{item.kind === "HEARING" ? "Court hearing" : "Deadline"}</Badge>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
