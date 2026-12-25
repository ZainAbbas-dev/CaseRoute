"use client";

import Link from "next/link";
import { ChevronRight, MessageSquare } from "lucide-react";
import useAuthStore from "../../../store/useAuthStore";
import useResource from "../../../lib/use-resource";
import { CountBadge, EmptyState, ErrorState, PageHeader, Panel, Skeleton, StatusBadge } from "../../../components/ui";
import styles from "./messages.module.css";

export default function MessagesPage() {
  const user = useAuthStore((state) => state.user);
  const rows = useResource("/api/messages/conversations", { refreshOnFocus: true, fallback: "Could not load conversations." });
  const total = rows.data?.reduce((sum, row) => sum + row.unread, 0) ?? 0;
  return (
    <>
      <PageHeader title="Messages" description={total ? `You have ${total} unread ${total === 1 ? "message" : "messages"}.` : "One conversation per case. Open one to message or call."} />
      {rows.error ? <ErrorState message={rows.error} onRetry={rows.reload} /> : rows.loading ? <Skeleton lines={5} label="Loading conversations" /> : (
        <Panel flush>
          {!rows.data.length ? (
            <EmptyState icon={MessageSquare} title="No conversations yet">
              {user?.role === "LAWYER" ? "A conversation opens when you accept a case request." : "A conversation opens when a lawyer accepts your case."}
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {rows.data.map((row) => (
                <li key={row.id}>
                  <Link href={`/dashboard/chat/${row.id}`} className={styles.item} data-unread={row.unread > 0}>
                    <span className={styles.icon} aria-hidden="true"><MessageSquare size={20} /></span>
                    <span className={styles.text}>
                      <strong>{row.title}</strong>
                      <span>Case {row.id}</span>
                    </span>
                    <StatusBadge status={row.status} />
                    <CountBadge count={row.unread} label={`${row.unread} unread`} />
                    <ChevronRight size={18} aria-hidden="true" className={styles.chevron} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}
