import { formatDate } from "../../../lib/format";
import { CaseRouteCompact, StatusBadge } from "../../../components/ui";
import styles from "./case.module.css";
import CaseLink from "./case-link";

/** Summary of a client case with progress, next date and latest update. */
export function ClientCaseCard({ record }) {
  const milestones = record.milestones ?? [];
  const done = milestones.filter((item) => item.completedAt).length;
  const upcoming = milestones.find((item) => !item.completedAt);
  return (
    <li className={styles.caseCard}>
      <div className={styles.caseCardHead}>
        <CaseLink caseId={record.id} href={`/dashboard/user/case/${record.id}`}>{record.title}</CaseLink>
        <StatusBadge status={record.status} />
      </div>
      <CaseRouteCompact status={record.status} />
      <div className={styles.caseCardFacts}>
        <span>Lawyer: <strong>{record.lawyer?.name || "Not assigned yet"}</strong></span>
        <span>Milestones completed: {done} / {milestones.length}</span>
        <span>Evidence ready: {record._count?.documents ?? 0} scanned documents</span>
      </div>
      {upcoming && <p className={styles.caseCardUpdate}>Next: {upcoming.title} · {formatDate(upcoming.dueAt)}</p>}
      <p className={styles.caseCardUpdate}>{record.updates?.[0] ? <>Latest case update: {record.updates[0].body}</> : <span className={styles.meta}>No progress update posted yet.</span>}</p>
    </li>
  );
}
