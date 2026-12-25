"use client";

import { useState } from "react";
import useAuthStore from "../../../store/useAuthStore";
import useResource from "../../../lib/use-resource";
import { humanize, statusLabel } from "../../../lib/case-status.mjs";
import { formatDate, formatMonth } from "../../../lib/format";
import { EmptyState, ErrorState, PageHeader, Panel, Select, Skeleton, Stat, StatusBadge } from "../../../components/ui";
import styles from "./analytics.module.css";
import caseStyles from "../_components/case.module.css";
import CaseLink from "../_components/case-link";

const metricLabels = {
  totalCases: "Cases started", pendingCases: "Waiting for a lawyer", activeCases: "Active cases", resolvedCases: "Resolved", closedCases: "Closed",
  registeredClients: "Registered clients", registeredLawyers: "Registered lawyers", approvedLawyers: "Approved lawyers", awaitingReview: "Lawyers awaiting review",
  rejectedOrSuspended: "Lawyers declined or suspended", casesWithAssignments: "Cases with a lawyer",
  currentWorkload: "Current workload", completedCases: "Completed cases", averageResolutionDays: "Average days to resolve",
  pendingRequests: "Requests waiting", acceptedRequests: "Requests accepted", declinedRequests: "Requests declined",
};
const screeningLabels = { CLEAR: "Cleared", CONFLICT: "Conflict recorded", PENDING: "Screening started" };

/** Horizontal bars with the value written beside each one, so nothing depends on reading the bar alone. */
function BarList({ title, description, data, format = humanize }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <Panel title={title} description={description}>
      {data.length === 0 ? <p className={caseStyles.meta}>No records in this period.</p> : (
        <dl className={styles.bars}>
          {data.map((item) => (
            <div key={item.label} className={styles.barRow}>
              <dt>{format(item.label)}</dt>
              <dd>
                <span className={styles.track} aria-hidden="true"><span className={styles.bar} style={{ width: `${(item.value / max) * 100}%` }} /></span>
                <span className={styles.value}>{item.value}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  );
}

export default function ReportsPage() {
  const user = useAuthStore((state) => state.user);
  const [days, setDays] = useState(90);
  const reports = useResource(`/api/analytics?days=${days}`, { fallback: "Could not load reports." });
  const data = reports.data?.days === days ? reports.data : null;
  const home = user?.role === "LAWYER" ? "/dashboard/lawyer" : user?.role === "ADMIN" ? null : "/dashboard/user";
  const caseLink = (id, text) => home ? <CaseLink caseId={id} className={caseStyles.caseLink} href={`${home}/case/${id}`}>{text}</CaseLink> : <span className="font-semibold">{text}</span>;

  return (
    <>
      <PageHeader title="Reports" description="Case counts cover cases started in the selected period. Workload and account totals are current figures." />
      <div className="mb-6 max-w-xs">
        <Select label="Reporting period" value={days} onChange={(event) => setDays(Number(event.target.value))}>
          {[30, 90, 365].map((value) => <option key={value} value={value}>Last {value} days</option>)}
        </Select>
      </div>
      {reports.error ? <ErrorState message={reports.error} onRetry={reports.reload} /> : !data ? <Skeleton lines={8} label="Loading reports" /> : (
        <div className="grid gap-6">
          <div className={styles.stats}>
            {Object.entries(data.metrics).map(([key, value]) => <Stat key={key} label={metricLabels[key] || humanize(key)} value={value ?? "—"} />)}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <BarList title="Cases by status" data={data.statuses} format={statusLabel} />
            <BarList title="Cases by category" data={data.categories} format={(value) => value === "Uncategorized" ? "Not categorised" : humanize(value)} />
            <BarList title="Cases started each month" data={data.activity} format={(value) => formatMonth(`${value}-15T12:00:00`)} />
            {data.tables.conflicts && <BarList title="Conflict screening outcomes" data={data.tables.conflicts} format={(value) => screeningLabels[value] || humanize(value)} />}
            {data.tables.registrations && <BarList title="New accounts each month" description="Clients and lawyers." data={data.tables.registrations} format={(value) => formatMonth(`${value}-15T12:00:00`)} />}
          </div>
          {data.tables.progress && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Case progress" description="Cases started in this period.">
                {data.tables.progress.length === 0 ? <EmptyState compact title="No cases in this period" /> : (
                  <ul className={caseStyles.rows}>
                    {data.tables.progress.map((item) => (
                      <li key={item.id} className={caseStyles.row}><div>{caseLink(item.id, item.title)}</div><StatusBadge status={item.status} /></li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Recent status changes">
                {data.tables.recent.length === 0 ? <EmptyState compact title="No status changes in this period" /> : (
                  <ul className={caseStyles.rows}>
                    {data.tables.recent.map((item) => (
                      <li key={item.id} className={caseStyles.row}>
                        <div>{caseLink(item.caseId, `Case ${item.caseId}`)}<p className={caseStyles.meta}>{item.toStatus ? `Moved to ${statusLabel(item.toStatus).toLowerCase()}` : "Case updated"}</p></div>
                        <span className={caseStyles.meta}>{formatDate(item.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          )}
        </div>
      )}
    </>
  );
}
