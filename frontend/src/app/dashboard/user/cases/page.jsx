"use client";

import { useState } from "react";
import { FolderOpen, Plus } from "lucide-react";
import useAuthStore from "../../../../store/useAuthStore";
import useResource from "../../../../lib/use-resource";
import { activeStatuses, finishedStatuses, pendingStatuses } from "../../../../lib/case-status.mjs";
import { formatDate } from "../../../../lib/format";
import { ButtonLink, CaseRouteCompact, EmptyState, ErrorState, FilterBar, PageHeader, Pagination, Panel, SearchInput, Select, Skeleton, StatusBadge, Table, usePagination } from "../../../../components/ui";
import styles from "../../_components/case.module.css";
import CaseLink from "../../_components/case-link";

const filters = {
  all: { label: "All cases", test: () => true },
  open: { label: "Open cases", test: (item) => !finishedStatuses.includes(item.status) },
  active: { label: "With a lawyer", test: (item) => activeStatuses.includes(item.status) },
  pending: { label: "Waiting for a lawyer", test: (item) => pendingStatuses.includes(item.status) },
  draft: { label: "Drafts", test: (item) => item.status === "DRAFT" },
  finished: { label: "Resolved, closed or cancelled", test: (item) => finishedStatuses.includes(item.status) },
};

export default function MyCasesPage() {
  const user = useAuthStore((state) => state.user);
  const cases = useResource(user ? `/api/cases/user/${user.id}` : null, { fallback: "Could not load your cases." });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const rows = (cases.data ?? []).filter((item) => filters[filter].test(item) && item.title.toLowerCase().includes(query.trim().toLowerCase()));
  const pages = usePagination(rows, 10);

  return (
    <>
      <PageHeader title="My cases" description="Every case you have started, with where each one stands."
        actions={<ButtonLink href="/dashboard/user/new-case" icon={Plus}>Start a new case</ButtonLink>} />
      {cases.error ? <ErrorState message={cases.error} onRetry={cases.reload} /> : cases.loading ? <Skeleton lines={8} label="Loading your cases" /> : !cases.data.length ? (
        <Panel><EmptyState icon={FolderOpen} title="You haven't started a case yet" actions={<ButtonLink href="/dashboard/user/new-case" icon={Plus}>Describe your case</ButtonLink>}>Your cases will be listed here with their progress.</EmptyState></Panel>
      ) : (
        <Panel flush>
          <div className="border-b border-border p-4 md:px-6">
            <FilterBar label="Filter cases">
              <SearchInput label="Search by title" value={query} onChange={(event) => { setQuery(event.target.value); pages.setPage(1); }} placeholder="For example, tenancy" />
              <Select label="Show" value={filter} onChange={(event) => { setFilter(event.target.value); pages.setPage(1); }}>
                {Object.entries(filters).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
              </Select>
            </FilterBar>
          </div>
          {rows.length === 0 ? <EmptyState compact title="No cases match">Try a different search or show all cases.</EmptyState> : (
            <>
              <Table caption="Your cases" rows={pages.slice} columns={[
                { key: "title", label: "Case", render: (row) => <><CaseLink caseId={row.id} className={styles.caseLink} href={`/dashboard/user/case/${row.id}`}>{row.title}</CaseLink><p className={styles.meta}>Case {row.id}</p></> },
                { key: "status", label: "Status", render: (row) => <StatusBadge status={row.status} /> },
                { key: "route", label: "Progress", render: (row) => <CaseRouteCompact status={row.status} /> },
                { key: "lawyer", label: "Lawyer", render: (row) => row.lawyer?.name || <span className={styles.meta}>Not assigned</span> },
                { key: "created", label: "Started", render: (row) => formatDate(row.createdAt) },
              ]} />
              <Pagination {...pages} noun="cases" />
            </>
          )}
        </Panel>
      )}
    </>
  );
}
