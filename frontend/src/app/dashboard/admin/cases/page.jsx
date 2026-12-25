"use client";

import { useState } from "react";
import axios from "axios";
import { FolderOpen } from "lucide-react";
import { apiBase } from "../../../../lib/api";
import useResource, { useAction } from "../../../../lib/use-resource";
import { humanize, statusLabel } from "../../../../lib/case-status.mjs";
import { formatDate } from "../../../../lib/format";
import { Button, Checkbox, EmptyState, ErrorState, Input, Notice, PageHeader, Pagination, Panel, Select, Skeleton, StatusBadge, usePagination, useConfirm } from "../../../../components/ui";
import styles from "../../_components/case.module.css";

const actionLabels = { reopen: "Reopen case", reassign: "Remove lawyer and reassign", cancel: "Cancel case", close: "Close case", hold: "Put on hold", resume: "Resume case" };

function AssignForm({ record, lawyers, lawyersError, onDone }) {
  const [fields, setFields] = useState({ lawyerId: "", reason: "", conflictReviewed: false });
  const [errors, setErrors] = useState({});
  const { busy, error, run } = useAction();

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (!fields.lawyerId) found.lawyerId = "Choose a lawyer.";
    if (!fields.reason.trim()) found.reason = "Explain why this lawyer is being assigned.";
    if (!fields.conflictReviewed) found.conflictReviewed = "Confirm you reviewed suitability and conflicts.";
    setErrors(found);
    if (Object.keys(found).length) return;
    const result = await run((options) => axios.put(`${apiBase}/api/admin/cases/${record.id}/assign`,
      { lawyerId: Number(fields.lawyerId), reason: fields.reason, conflictReviewed: true }, options), "Could not assign this lawyer. Try again.");
    if (result.ok) onDone(result.value.data.message || "Lawyer assigned.");
  }

  return (
    <form className="grid gap-4 rounded-[10px] bg-page p-4" aria-label={`Assign lawyer to case ${record.id}`} onSubmit={submit} noValidate>
      <h3 className="font-semibold">Assign a lawyer directly</h3>
      {error && <Notice tone="danger">{error}</Notice>}
      {lawyersError && <Notice tone="danger">Approved lawyers could not load. Refresh the page to try again.</Notice>}
      {lawyers?.length === 0 && <Notice tone="warning">No approved, email-verified lawyers are eligible. Check lawyer approval and suspension status.</Notice>}
      <Select label="Assign lawyer" required value={fields.lawyerId} disabled={!lawyers?.length} error={errors.lawyerId}
        onChange={(event) => setFields({ ...fields, lawyerId: event.target.value })}>
        <option value="">Select an approved lawyer</option>
        {lawyers?.map((lawyer) => <option key={lawyer.id} value={lawyer.id}>{lawyer.name} · {lawyer.lawyerProfile.specialization}{lawyer.lawyerProfile.available ? "" : " (not taking client requests)"}</option>)}
      </Select>
      <Input label="Assignment reason" required maxLength={2000} value={fields.reason} error={errors.reason}
        onChange={(event) => setFields({ ...fields, reason: event.target.value })} hint="Recorded in the case history." />
      <div>
        <Checkbox required checked={fields.conflictReviewed} onChange={(event) => setFields({ ...fields, conflictReviewed: event.target.checked })}
          label="I have reviewed the lawyer's suitability and potential conflicts." />
        {errors.conflictReviewed && <p className="mt-1 text-sm font-medium text-danger">{errors.conflictReviewed}</p>}
      </div>
      <div><Button type="submit" busy={busy} disabled={busy || !lawyers?.length}>Assign lawyer</Button></div>
    </form>
  );
}

function TransitionForm({ record, onDone }) {
  const [action, setAction] = useState(record.actions[0]);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const { busy, error, run } = useAction();
  const [confirm, confirmDialog] = useConfirm();

  async function submit(event) {
    event.preventDefault();
    if (!reason.trim()) return setReasonError("Give a reason. It is recorded in the case history.");
    setReasonError("");
    if (["cancel", "reassign", "close"].includes(action) && !(await confirm({ title: `${actionLabels[action] || humanize(action)} for case ${record.id}?`, description: "The client and lawyer will see this change.", confirmLabel: actionLabels[action] || humanize(action) }))) return;
    const result = await run((options) => axios.post(`${apiBase}/api/workflow/cases/${record.id}/transition`, { action, reason }, options), "Could not change this case. Try again.");
    if (result.ok) { setReason(""); onDone(`Case ${record.id} is now ${statusLabel(result.value.data.status).toLowerCase()}.`); }
  }

  return (
    <form className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto] md:items-end" aria-label={`Change status of case ${record.id}`} onSubmit={submit} noValidate>
      {confirmDialog}
      {error && <div className="md:col-span-3"><Notice tone="danger">{error}</Notice></div>}
      <Select label="Action" value={action} onChange={(event) => setAction(event.target.value)}>
        {record.actions.map((item) => <option key={item} value={item}>{actionLabels[item] || humanize(item)}</option>)}
      </Select>
      <Input label="Reason" required maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} error={reasonError} />
      <Button type="submit" variant="secondary" busy={busy} disabled={busy}>Apply</Button>
    </form>
  );
}

const filters = {
  all: { label: "All recent cases", test: () => true },
  AWAITING_ASSIGNMENT: { label: "Awaiting assignment", test: (item) => item.status === "AWAITING_ASSIGNMENT" },
  active: { label: "With a lawyer", test: (item) => ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"].includes(item.status) },
  early: { label: "Draft, submitted or in assessment", test: (item) => ["DRAFT", "SUBMITTED", "UNDER_ASSESSMENT"].includes(item.status) },
  finished: { label: "Resolved, closed or cancelled", test: (item) => ["RESOLVED", "CLOSED", "CANCELLED"].includes(item.status) },
};

export default function CaseOversightPage() {
  const oversight = useResource("/api/admin/case-oversight", { fallback: "Could not load case oversight." });
  const lawyers = useResource("/api/admin/assignment-lawyers");
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState("");
  const rows = (oversight.data ?? []).filter(filters[filter].test);
  const pages = usePagination(rows, 15);
  const done = (text) => { setMessage(text); oversight.reload(); };

  return (
    <>
      <PageHeader title="Case oversight" description="The 100 most recent cases with their status. Case contents stay private to the client and lawyer." />
      {message && <div className="mb-6"><Notice tone="success" role="status">{message}</Notice></div>}
      {oversight.error ? <ErrorState message={oversight.error} onRetry={oversight.reload} /> : oversight.loading ? <Skeleton lines={8} label="Loading cases" /> : !oversight.data.length ? (
        <Panel><EmptyState icon={FolderOpen} title="No cases yet">Cases appear here once clients start them.</EmptyState></Panel>
      ) : (
        <Panel flush>
          <div className="border-b border-border p-4 md:px-6">
            <div className="max-w-xs"><Select label="Show" value={filter} onChange={(event) => { setFilter(event.target.value); pages.setPage(1); }}>
              {Object.entries(filters).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </Select></div>
          </div>
          {rows.length === 0 ? <EmptyState compact title="No cases match this filter" /> : (
            <ul aria-label="Cases">
              {pages.slice.map((record) => (
                <li key={record.id} className="grid gap-4 border-b border-border p-4 last:border-b-0 md:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">Case {record.id}</h2>
                      <p className={styles.meta}>{humanize(record.category) || "Not categorised"} · Started {formatDate(record.createdAt)} · {record.lawyer ? `Lawyer: ${record.lawyer.name}` : "No lawyer assigned"}</p>
                    </div>
                    <StatusBadge status={record.status} />
                  </div>
                  {record.status === "AWAITING_ASSIGNMENT" && <AssignForm record={record} lawyers={lawyers.data} lawyersError={lawyers.error} onDone={done} />}
                  {record.actions.length > 0 && (
                    <details className={styles.disclosure}>
                      <summary>Change case status</summary>
                      <TransitionForm key={record.actions.join()} record={record} onDone={done} />
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="px-4 pb-4 md:px-6"><Pagination {...pages} noun="cases" /></div>
        </Panel>
      )}
    </>
  );
}
