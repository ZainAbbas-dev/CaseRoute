"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import useAuthStore from "../../../../store/useAuthStore";
import useResource from "../../../../lib/use-resource";
import { formatDate } from "../../../../lib/format";
import { Avatar, EmptyState, ErrorState, PageHeader, Panel, SearchInput, Skeleton, StatusBadge } from "../../../../components/ui";
import styles from "../../_components/case.module.css";
import CaseLink from "../../_components/case-link";

/** Clients are derived from the lawyer's own cases: one entry per client. */
export default function ClientsPage() {
  const user = useAuthStore((state) => state.user);
  const cases = useResource(user ? `/api/cases/single/lawyer/${user.id}` : null, { fallback: "Could not load your clients." });
  const [query, setQuery] = useState("");

  const clients = Object.values((cases.data ?? []).reduce((groups, item) => {
    const entry = (groups[item.userId] ||= { id: item.userId, name: item.user?.name || "Client", cases: [], since: item.createdAt });
    entry.cases.push(item);
    if (new Date(item.createdAt) < new Date(entry.since)) entry.since = item.createdAt;
    return groups;
  }, {})).sort((a, b) => a.name.localeCompare(b.name));
  const term = query.trim().toLowerCase();
  const visible = clients.filter((client) => client.name.toLowerCase().includes(term));

  return (
    <>
      <PageHeader title="Clients" description="People whose cases you handle, with each of their cases." />
      {cases.error ? <ErrorState message={cases.error} onRetry={cases.reload} /> : cases.loading ? <Skeleton lines={6} label="Loading clients" /> : !clients.length ? (
        <Panel><EmptyState icon={Users} title="No clients yet">Clients appear here once you accept their case.</EmptyState></Panel>
      ) : (
        <div className="grid gap-6">
          <div className="max-w-md"><SearchInput label="Search clients by name" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          {visible.length === 0 ? <Panel><EmptyState compact title="No clients match">Check the spelling or clear the search.</EmptyState></Panel> : (
            <ul className="grid gap-4 md:grid-cols-2" aria-label="Clients">
              {visible.map((client) => (
                <li key={client.id}>
                  <Panel as="article" className="h-full">
                    <div className="mb-4 flex items-center gap-3">
                      <Avatar name={client.name} size={40} />
                      <div className="min-w-0">
                        <h2 className="text-lg font-semibold break-words">{client.name}</h2>
                        <p className={styles.meta}>Client since {formatDate(client.since)} · {client.cases.length} {client.cases.length === 1 ? "case" : "cases"}</p>
                      </div>
                    </div>
                    <ul className={styles.rows}>
                      {client.cases.map((item) => (
                        <li key={item.id} className={styles.row}>
                          <div><CaseLink caseId={item.id} className={styles.caseLink} href={`/dashboard/lawyer/case/${item.id}`}>{item.title}</CaseLink></div>
                          <StatusBadge status={item.status} />
                        </li>
                      ))}
                    </ul>
                  </Panel>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
