"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import useResource from "../../../lib/use-resource";
import { ButtonLink, ErrorState, PageHeader, Panel, Skeleton, Stat } from "../../../components/ui";
import styles from "../_components/case.module.css";
import dash from "../_components/dashboard.module.css";

export default function AdminOverview() {
  const stats = useResource("/api/admin/stats", { fallback: "Could not load platform totals." });
  const queue = useResource("/api/admin/verification-queue");
  const oversight = useResource("/api/admin/case-oversight");
  const totals = stats.data?.stats;
  const awaiting = (oversight.data ?? []).filter((item) => item.status === "AWAITING_ASSIGNMENT");
  const lawyers = stats.data?.lawyers ?? [];
  const suspended = lawyers.filter((item) => item.lawyerProfile?.suspendedAt && !item.isBanned).length;

  const tasks = [
    queue.data?.length > 0 && { label: `${queue.data.length} ${queue.data.length === 1 ? "lawyer is" : "lawyers are"} waiting for verification`, detail: "Check their Bar credentials and approve or decline.", href: "/dashboard/admin/verification", action: "Review lawyers" },
    awaiting.length > 0 && { label: `${awaiting.length} ${awaiting.length === 1 ? "case is" : "cases are"} waiting for a lawyer`, detail: "Clients are choosing from recommendations. Assign a lawyer if a case has stalled.", href: "/dashboard/admin/cases", action: "Open case oversight" },
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Admin overview" description="Platform totals and the reviews that need an administrator."
        actions={<ButtonLink href="/dashboard/admin/verification" icon={ShieldCheck}>Open verification queue</ButtonLink>} />
      <div className={dash.stack}>
        {stats.error ? <ErrorState message={stats.error} onRetry={stats.reload} /> : (
          <div className={dash.stats}>
            <Stat label="Total users" value={totals?.totalUsers ?? "—"} href="/dashboard/admin/accounts" />
            <Stat label="Total cases" value={totals?.totalCases ?? "—"} href="/dashboard/admin/cases" />
            <Stat label="Awaiting assignment" value={totals?.pendingCases ?? "—"} href="/dashboard/admin/cases" />
            <Stat label="Assigned cases" value={totals?.assignedCases ?? "—"} href="/dashboard/admin/cases" />
          </div>
        )}
        <div className={dash.columns}>
          <Panel title="Needs your attention">
            {(queue.loading || oversight.loading) ? <Skeleton lines={3} /> : tasks.length === 0 ? (
              <p className={styles.meta}>Nothing is waiting for an administrator right now.</p>
            ) : (
              <ul className={dash.todo}>
                {tasks.map((task) => (
                  <li key={task.href}>
                    <div><strong>{task.label}</strong><p className={styles.meta}>{task.detail}</p></div>
                    <ButtonLink href={task.href} variant="secondary" size="small" icon={ArrowRight}>{task.action}</ButtonLink>
                  </li>
                ))}
              </ul>
            )}
            {(queue.error || oversight.error) && <p className={`${styles.meta} mt-3`}>Some reviews could not load. Open the pages below to try again.</p>}
          </Panel>
          <Panel title="Lawyer registry">
            {!stats.data ? <Skeleton lines={3} /> : (
              <dl className="grid gap-3">
                <div className="flex justify-between gap-3"><dt>Registered lawyers</dt><dd className="font-semibold">{lawyers.length}</dd></div>
                <div className="flex justify-between gap-3"><dt>Approved</dt><dd className="font-semibold">{lawyers.filter((item) => item.isVerified && !item.isBanned).length}</dd></div>
                <div className="flex justify-between gap-3"><dt>Suspended</dt><dd className="font-semibold">{suspended}</dd></div>
                <div className="flex justify-between gap-3"><dt>Banned after three strikes</dt><dd className="font-semibold">{lawyers.filter((item) => item.isBanned).length}</dd></div>
              </dl>
            )}
            <p className="mt-4"><Link className="text-link" href="/dashboard/admin/lawyers">Manage lawyers</Link></p>
          </Panel>
        </div>
      </div>
    </>
  );
}
