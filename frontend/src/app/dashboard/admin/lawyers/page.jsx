"use client";

import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import { UserCheck } from "lucide-react";
import { apiBase } from "../../../../lib/api";
import useResource, { useAction } from "../../../../lib/use-resource";
import { Badge, Button, Dialog, EmptyState, ErrorState, FilterBar, Input, Notice, PageHeader, Pagination, Panel, SearchInput, Select, Skeleton, Table, usePagination, useConfirm } from "../../../../components/ui";
import styles from "../../_components/case.module.css";

function lawyerState(lawyer) {
  if (lawyer.isBanned) return { key: "banned", label: "Banned", tone: "danger" };
  if (lawyer.lawyerProfile?.suspendedAt) return { key: "suspended", label: "Suspended", tone: "warning" };
  if (lawyer.isVerified) return { key: "approved", label: "Approved", tone: "success" };
  if (lawyer.verificationRejectedAt) return { key: "declined", label: "Verification declined", tone: "neutral" };
  return { key: "pending", label: "Awaiting review", tone: "info" };
}

export default function LawyersPage() {
  const stats = useResource("/api/admin/stats", { fallback: "Could not load the lawyer registry." });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState(null);
  const [suspending, setSuspending] = useState(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const { busy, error, setError, run } = useAction();
  const [confirm, confirmDialog] = useConfirm();

  const term = query.trim().toLowerCase();
  const rows = (stats.data?.lawyers ?? []).filter((lawyer) => (filter === "all" || lawyerState(lawyer).key === filter)
    && (lawyer.name.toLowerCase().includes(term) || lawyer.email.toLowerCase().includes(term)));
  const pages = usePagination(rows, 15);

  async function strike(lawyer) {
    const last = lawyer.strikes === 2;
    if (!(await confirm({ title: `Issue a strike to ${lawyer.name}?`, description: last ? "This is their third strike. They will be banned from signing in and taking cases." : `They will have ${lawyer.strikes + 1} of 3 strikes. Three strikes block sign-in and new cases.`, confirmLabel: "Issue strike" }))) return;
    setMessage(null);
    const result = await run((options) => axios.put(`${apiBase}/api/admin/lawyer/${lawyer.id}/strike`, null, options), "Could not issue this strike. Try again.");
    if (result.ok) { setMessage(result.value.data.message); stats.reload(); }
    else stats.reload();
  }

  async function suspend(event) {
    event.preventDefault();
    if (!reason.trim()) return setReasonError("Give a reason. The lawyer will see it.");
    const result = await run((options) => axios.put(`${apiBase}/api/admin/lawyer/${suspending.id}/suspend`, { reason }, options), "Could not suspend this lawyer. Try again.");
    if (result.ok) { setMessage(result.value.data.message); setSuspending(null); stats.reload(); }
  }

  function openSuspend(lawyer) { setSuspending(lawyer); setReason(""); setReasonError(""); setError(""); }

  return (
    <>
      {confirmDialog}
      <Dialog open={!!suspending} onClose={() => setSuspending(null)} title={`Suspend ${suspending?.name ?? "lawyer"}?`}
        description="They won't receive new case requests or assignments while suspended. Existing cases stay with them.">
        <form id="suspend-form" className="mt-4 grid gap-4" onSubmit={suspend} noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          <Input label="Suspension reason" required maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} error={reasonError} />
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setSuspending(null)}>Keep active</Button>
            <Button type="submit" variant="danger" busy={busy} disabled={busy}>Suspend lawyer</Button>
          </div>
        </form>
      </Dialog>
      <PageHeader title="Lawyers" description="Every registered lawyer, with verification status and strikes." />
      {message && <div className="mb-6"><Notice tone="success" role="status">{message}</Notice></div>}
      {!suspending && error && <div className="mb-6"><Notice tone="danger">{error}</Notice></div>}
      {stats.error ? <ErrorState message={stats.error} onRetry={stats.reload} /> : stats.loading ? <Skeleton lines={8} label="Loading lawyers" /> : !stats.data.lawyers.length ? (
        <Panel><EmptyState icon={UserCheck} title="No lawyers have registered">Lawyers appear here when they create an account.</EmptyState></Panel>
      ) : (
        <Panel flush>
          <div className="border-b border-border p-4 md:px-6">
            <FilterBar label="Filter lawyers">
              <SearchInput label="Search by name or email" value={query} onChange={(event) => { setQuery(event.target.value); pages.setPage(1); }} />
              <Select label="Status" value={filter} onChange={(event) => { setFilter(event.target.value); pages.setPage(1); }}>
                <option value="all">All lawyers</option><option value="pending">Awaiting review</option><option value="approved">Approved</option>
                <option value="suspended">Suspended</option><option value="declined">Verification declined</option><option value="banned">Banned</option>
              </Select>
            </FilterBar>
          </div>
          {rows.length === 0 ? <EmptyState compact title="No lawyers match">Try a different search or status.</EmptyState> : (
            <>
              <Table caption="Registered lawyers" rows={pages.slice} columns={[
                { key: "name", label: "Lawyer", render: (row) => <><strong>{row.name}</strong><p className={styles.meta}>{row.email}</p></> },
                { key: "specialization", label: "Specialization", render: (row) => row.lawyerProfile?.specialization || "Not provided" },
                { key: "experience", label: "Experience", render: (row) => `${row.lawyerProfile?.experience ?? 0} years` },
                { key: "rating", label: "Rating", render: (row) => row.lawyerProfile?.reviewCount ? `${row.lawyerProfile.rating.toFixed(1)} (${row.lawyerProfile.reviewCount})` : "No reviews" },
                { key: "strikes", label: "Strikes", render: (row) => `${row.strikes} of 3` },
                { key: "status", label: "Status", render: (row) => { const state = lawyerState(row); return <Badge tone={state.tone}>{state.label}</Badge>; } },
                { key: "actions", label: "", srLabel: "Actions", render: (row) => (
                  <div className="flex flex-wrap gap-2">
                    {lawyerState(row).key === "pending" && <Link className="text-link text-sm" href={`/dashboard/admin/verification#lawyer-review-${row.id}`}>Review</Link>}
                    {!row.isBanned && <Button variant="secondary" size="small" disabled={busy} onClick={() => strike(row)} aria-label={`Issue strike to ${row.name}`}>Issue strike</Button>}
                    {row.isVerified && !row.isBanned && !row.lawyerProfile?.suspendedAt && <Button variant="danger-outline" size="small" disabled={busy} onClick={() => openSuspend(row)} aria-label={`Suspend ${row.name}`}>Suspend</Button>}
                  </div>
                ) },
              ]} />
              <Pagination {...pages} noun="lawyers" />
            </>
          )}
        </Panel>
      )}
    </>
  );
}
