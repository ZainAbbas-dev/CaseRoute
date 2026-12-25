"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import useResource from "../../../../lib/use-resource";
import { Badge, EmptyState, ErrorState, FilterBar, PageHeader, Pagination, Panel, SearchInput, Select, Skeleton, Table, usePagination } from "../../../../components/ui";
import styles from "../../_components/case.module.css";

const roles = { USER: "Client", LAWYER: "Lawyer", ADMIN: "Administrator" };

export default function AccountsPage() {
  const accounts = useResource("/api/admin/accounts", { fallback: "Could not load accounts." });
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const term = query.trim().toLowerCase();
  const rows = (accounts.data ?? []).filter((account) => (role === "all" || account.role === role)
    && (account.name.toLowerCase().includes(term) || account.email.toLowerCase().includes(term)));
  const pages = usePagination(rows, 20);

  return (
    <>
      <PageHeader title="Accounts" description="Everyone with a CaseRoute account." />
      {accounts.error ? <ErrorState message={accounts.error} onRetry={accounts.reload} /> : accounts.loading ? <Skeleton lines={8} label="Loading accounts" /> : !accounts.data.length ? (
        <Panel><EmptyState icon={Users} title="No accounts yet" /></Panel>
      ) : (
        <Panel flush>
          <div className="border-b border-border p-4 md:px-6">
            <FilterBar label="Filter accounts">
              <SearchInput label="Search by name or email" value={query} onChange={(event) => { setQuery(event.target.value); pages.setPage(1); }} />
              <Select label="Account type" value={role} onChange={(event) => { setRole(event.target.value); pages.setPage(1); }}>
                <option value="all">All accounts</option>
                {Object.entries(roles).map(([key, label]) => <option key={key} value={key}>{label}s</option>)}
              </Select>
            </FilterBar>
          </div>
          {rows.length === 0 ? <EmptyState compact title="No accounts match">Try a different search or account type.</EmptyState> : (
            <>
              <Table caption="Accounts" rows={pages.slice} columns={[
                { key: "name", label: "Name", render: (row) => <><strong>{row.name}</strong><p className={styles.meta}>{row.email}</p></> },
                { key: "role", label: "Account type", render: (row) => roles[row.role] || row.role },
                { key: "email", label: "Email", render: (row) => <Badge tone={row.emailVerifiedAt ? "success" : "warning"}>{row.emailVerifiedAt ? "Verified" : "Not verified"}</Badge> },
                { key: "strikes", label: "Strikes", render: (row) => row.role === "LAWYER" ? `${row.strikes} of 3` : "—" },
              ]} />
              <Pagination {...pages} noun="accounts" />
            </>
          )}
        </Panel>
      )}
    </>
  );
}
