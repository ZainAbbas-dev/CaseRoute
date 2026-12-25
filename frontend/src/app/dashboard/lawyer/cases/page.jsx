"use client";

import { useState } from "react";
import { Briefcase, MessageSquare } from "lucide-react";
import useAuthStore from "../../../../store/useAuthStore";
import useResource from "../../../../lib/use-resource";
import { humanize } from "../../../../lib/case-status.mjs";
import { formatDate } from "../../../../lib/format";
import { ButtonLink, CaseRouteCompact, EmptyState, ErrorState, FilterBar, PageHeader, Pagination, Panel, SearchInput, Select, Skeleton, StatusBadge, Table, usePagination } from "../../../../components/ui";
import styles from "../../_components/case.module.css";
import CaseLink from "../../_components/case-link";

const filters = {
  active: { label: "Active cases", test: (item) => ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"].includes(item.status) },
  finished: { label: "Resolved and closed", test: (item) => ["RESOLVED", "CLOSED"].includes(item.status) },
  all: { label: "All cases", test: () => true },
};

export default function LawyerCasesPage() {
  const user = useAuthStore((state) => state.user);
  const cases = useResource(user ? `/api/cases/single/lawyer/${user.id}` : null, { fallback: "Could not load your cases.", refreshOnFocus: true });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("active");
  const term = query.trim().toLowerCase();
  const rows = (cases.data ?? []).filter((item) => filters[filter].test(item)
    && (item.title.toLowerCase().includes(term) || (item.user?.name ?? "").toLowerCase().includes(term)));
  const pages = usePagination(rows, 10);

  return (
    <>
      <PageHeader title="Cases" description="Cases assigned to you, with their status and client." />
      {cases.error ? <ErrorState message={cases.error} onRetry={cases.reload} /> : cases.loading ? <Skeleton lines={8} label="Loading your cases" /> : !cases.data.length ? (
        <Panel><EmptyState icon={Briefcase} title="No cases yet" actions={<ButtonLink href="/dashboard/lawyer/requests" variant="secondary">Review case requests</ButtonLink>}>When you accept a client&apos;s request, the case appears here.</EmptyState></Panel>
      ) : (
        <Panel flush>
          <div className="border-b border-border p-4 md:px-6">
            <FilterBar label="Filter cases">
              <SearchInput label="Search by case or client" value={query} onChange={(event) => { setQuery(event.target.value); pages.setPage(1); }} />
              <Select label="Show" value={filter} onChange={(event) => { setFilter(event.target.value); pages.setPage(1); }}>
                {Object.entries(filters).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
              </Select>
            </FilterBar>
          </div>
          {rows.length === 0 ? <EmptyState compact title="No cases match">Try a different search or show all cases.</EmptyState> : (
            <>
              <Table caption="Your cases" rows={pages.slice} columns={[
                { key: "title", label: "Case", render: (row) => <><CaseLink caseId={row.id} className={styles.caseLink} href={`/dashboard/lawyer/case/${row.id}`}>{row.title}</CaseLink><p className={styles.meta}>Case {row.id} · {humanize(row.category) || "Category not set"}</p></> },
                { key: "client", label: "Client", render: (row) => row.user?.name || "Client" },
                { key: "status", label: "Status", render: (row) => <StatusBadge status={row.status} /> },
                { key: "route", label: "Progress", render: (row) => <CaseRouteCompact status={row.status} /> },
                { key: "created", label: "Started", render: (row) => formatDate(row.createdAt) },
                { key: "chat", label: "", srLabel: "Messages", render: (row) => <ButtonLink href={`/dashboard/chat/${row.id}`} variant="text" size="small" icon={MessageSquare} aria-label={`Message client about ${row.title}`}>Message</ButtonLink> },
              ]} />
              <Pagination {...pages} noun="cases" />
            </>
          )}
        </Panel>
      )}
    </>
  );
}
