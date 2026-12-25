"use client";

import { useState } from "react";
import axios from "axios";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { apiBase } from "../../../../lib/api";
import { useAction } from "../../../../lib/use-resource";
import { humanize } from "../../../../lib/case-status.mjs";
import { formatDate, formatDateTime } from "../../../../lib/format";
import { Badge, Button, Notice, Select, Textarea, useConfirm, useToast } from "../../../../components/ui";
import dash from "../../_components/dashboard.module.css";

const requestTones = { PENDING: "warning", ACCEPTED: "success", DECLINED: "neutral", WITHDRAWN: "neutral", EXPIRED: "neutral" };
const screeningText = { PENDING: "Screening started", CLEAR: "Cleared of conflicts", CONFLICT: "Conflict recorded" };

/** One incoming case request, with the conflict screening flow for pending requests. */
export default function RequestItem({ request, onChange }) {
  const { busy, error, run } = useAction();
  const [decision, setDecision] = useState("CLEAR");
  const [notes, setNotes] = useState("");
  const [notesError, setNotesError] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const { notify } = useToast();
  const screening = request.screening;
  const notesRequired = decision === "CONFLICT" || !!screening?.potentialMatch;

  async function act(action, body, message, fallback) {
    const result = await run((options) => axios.post(`${apiBase}/api/workflow/requests/${request.id}/${action}`, body, options), fallback);
    if (result.ok) { notify(message); onChange(); }
    return result.ok;
  }

  async function saveScreening(event) {
    event.preventDefault();
    if (notesRequired && !notes.trim()) return setNotesError(decision === "CONFLICT" ? "Describe the conflict you found." : "Explain why the possible match is not a conflict.");
    setNotesError("");
    if (await act("screen", { result: decision, notes }, "Screening decision saved.", "Could not save your screening decision.")) setNotes("");
  }

  async function decline() {
    if (!(await confirm({ title: "Decline this case request?", description: `The client will be told you declined “${request.case.title}” and can ask another lawyer.`, confirmLabel: "Decline request" }))) return;
    act("decline", {}, "Request declined.", "Could not decline this request.");
  }

  const pending = request.status === "PENDING";
  return (
    <li className={`${dash.request} border-b border-border p-4 last:border-b-0 md:p-6`}>
      {confirmDialog}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold break-words">{request.case.title}</h3>
          <p className={dash.requestFacts}>
            <span>{humanize(request.case.category) || "Category not set"}</span>
            <span>{request.case.jurisdiction}</span>
            <span>Received {formatDate(request.createdAt)}</span>
          </p>
        </div>
        <Badge tone={requestTones[request.status] || "neutral"}>{humanize(request.status)}</Badge>
      </div>
      {request.reason && <p className="text-sm"><strong>Reason:</strong> {request.reason}</p>}
      {pending && (
        <>
          <p className="text-sm"><strong>Opposing parties:</strong> {request.case.opposingParties.join(", ") || "None provided"}</p>
          {error && <Notice tone="danger">{error}</Notice>}
          <div className={dash.screening}>
            <div className="flex flex-wrap items-start gap-3">
              {screening?.result === "CLEAR" ? <ShieldCheck size={20} className="text-success" aria-hidden="true" /> : <ShieldAlert size={20} className="text-warning" aria-hidden="true" />}
              <div className="min-w-0 flex-1">
                <h4 className="font-semibold">Conflict screening</h4>
                {screening ? (
                  <p className="text-sm">{screeningText[screening.result]}{screening.checkedAt ? ` on ${formatDateTime(screening.checkedAt)}` : ""}. {screening.potentialMatch ? <strong>A possible match with your other cases needs review.</strong> : "No automated match was found."}</p>
                ) : <p className="text-sm">Run the automated check before you accept. It compares the opposing parties with your other cases.</p>}
                <p className="mt-1 text-sm text-muted">Automated screening can&apos;t prove there is no conflict. Check yourself too.</p>
              </div>
            </div>
            {!screening ? (
              <div><Button variant="secondary" busy={busy} disabled={busy} onClick={() => act("screen", { result: "PENDING" }, "Conflict screening complete.", "Could not run conflict screening.")}>Run conflict screening</Button></div>
            ) : (
              <form className="grid gap-4" onSubmit={saveScreening} noValidate>
                <Select label="Screening decision" value={decision} onChange={(event) => setDecision(event.target.value)} required>
                  <option value="CLEAR">No conflict: clear this request</option>
                  <option value="CONFLICT">Record an unresolved conflict</option>
                </Select>
                <Textarea label="Screening notes" rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)}
                  required={notesRequired} optional={!notesRequired} error={notesError}
                  hint={screening.potentialMatch ? "Required because a possible match was found." : undefined} />
                <div><Button type="submit" variant="secondary" busy={busy} disabled={busy}>Save screening decision</Button></div>
              </form>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button busy={busy} disabled={busy || screening?.result !== "CLEAR"} onClick={() => act("accept", {}, "Request accepted. The case is now yours.", "Could not accept this request.")}>Accept request</Button>
            <Button variant="danger-outline" disabled={busy} onClick={decline}>Decline request</Button>
          </div>
          {screening?.result !== "CLEAR" && <p className="text-sm text-muted">You can accept once the screening is cleared.</p>}
        </>
      )}
    </li>
  );
}
