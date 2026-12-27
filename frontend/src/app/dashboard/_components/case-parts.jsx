"use client";

import { useState } from "react";
import Image from "next/image";
import axios from "axios";
import { CalendarDays, CheckCircle2, Plus, UserRoundSearch } from "lucide-react";
import { apiBase, authHeaders } from "../../../lib/api";
import { humanize, statusLabel } from "../../../lib/case-status.mjs";
import { OTHER_CATEGORY, categoryLabel, otherAreaError } from "../../../lib/practice-areas";
import { formatDate, formatDateTime, relativeDays } from "../../../lib/format";
import { Badge, Button, Dialog, EmptyState, Input, Notice, Panel, Select, Skeleton, Textarea, useConfirm, useToast } from "../../../components/ui";
import styles from "./case.module.css";

const workflow = `${apiBase}/api/workflow`;

const actionText = {
  submit: { label: "Submit case", tone: "primary" },
  assess: { label: "Run category assessment", tone: "primary" },
  confirm: { label: "Confirm category", tone: "primary", dialog: "Confirm the case category", description: "Lawyers are recommended based on this category." },
  start: { label: "Start work on this case", tone: "primary" },
  hold: { label: "Put case on hold", tone: "secondary", dialog: "Put this case on hold", reason: "Reason for the hold", description: "Your client sees this status and the reason." },
  resume: { label: "Resume work", tone: "primary" },
  resolve: { label: "Mark as resolved", tone: "primary", dialog: "Mark this case as resolved", reason: "Resolution summary", description: "Your client will review the summary and close the case." },
  close: { label: "Close case", tone: "primary", confirm: { title: "Close this case?", description: "Closing confirms the matter is finished. Only an administrator can reopen it.", confirmLabel: "Close case", tone: "primary" } },
  cancel: { label: "Cancel case", tone: "danger-outline", dialog: "Cancel this case", reason: "Why are you cancelling?", description: "Any open lawyer request is withdrawn. A cancelled case can't be resumed.", danger: true },
};

/** Workflow actions for the current user, each as a clear button. */
export function CaseActions({ caseId, actions, assessment, onDone }) {
  const [active, setActive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialogCategory, setDialogCategory] = useState(null);
  const [otherError, setOtherError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const { notify } = useToast();

  async function perform(action, body = {}) {
    setBusy(true);
    setError("");
    try {
      await axios.post(`${workflow}/cases/${caseId}/transition`, { action, ...body }, { headers: authHeaders() });
      setActive(null);
      notify(`${actionText[action]?.label || humanize(action)}: done.`);
      onDone();
    } catch (failure) {
      setError(failure.response?.data?.error || "Could not complete this action. Try again.");
    } finally { setBusy(false); }
  }

  async function start(action) {
    const text = actionText[action] || {};
    setError("");
    setFieldError("");
    if (text.dialog) return setActive(action);
    if (text.confirm && !(await confirm(text.confirm))) return;
    perform(action);
  }

  function submitDialog(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (actionText[active].reason && !data.reason?.trim()) return setFieldError(`Enter a ${actionText[active].reason.toLowerCase()}.`);
    if (data.category === OTHER_CATEGORY) {
      const message = otherAreaError(data.categoryOther);
      setOtherError(message);
      if (message) return;
      data.categoryOther = data.categoryOther.trim();
    } else delete data.categoryOther;
    perform(active, data);
  }

  if (!actions.length) return null;
  const text = actionText[active] || {};
  return (
    <div className={styles.actions}>
      {actions.map((action) => (
        <Button key={action} variant={actionText[action]?.tone || "secondary"} busy={busy && active === null} onClick={() => start(action)} disabled={busy}>
          {actionText[action]?.label || humanize(action)}
        </Button>
      ))}
      {error && !active && <Notice tone="danger" className="w-full">{error}</Notice>}
      {confirmDialog}
      <Dialog open={!!active} onClose={() => !busy && setActive(null)} title={text.dialog} description={text.description}
        actions={<>
          <Button variant="secondary" onClick={() => setActive(null)} disabled={busy}>Go back</Button>
          <Button type="submit" form="case-action-form" variant={text.danger ? "danger" : "primary"} busy={busy}>{text.label}</Button>
        </>}>
        <form id="case-action-form" className="grid gap-4" onSubmit={submitDialog} noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          {active === "confirm" && (
            <>
              <p className="text-sm text-muted">Suggested: <strong className="text-ink">{humanize(assessment.category)}</strong> · {humanize(assessment.confidence)} confidence · {humanize(assessment.urgency)} urgency. This is a rule-based screening estimate, not legal advice.</p>
              <Select label="Case category" name="category" required value={dialogCategory ?? assessment.category}
                onChange={(event) => { setDialogCategory(event.target.value); setOtherError(""); }}>
                {assessment.categories.map((name) => <option value={name} key={name}>{categoryLabel(name)}</option>)}
              </Select>
              {(dialogCategory ?? assessment.category) === OTHER_CATEGORY && (
                <Input label="Area of law" name="categoryOther" required maxLength={60} error={otherError} onChange={() => setOtherError("")}
                  hint="In a few words, for example Immigration, Tax appeal or Inheritance. Lawyers are matched on these words." />
              )}
            </>
          )}
          {text.reason && <Textarea label={text.reason} name="reason" required maxLength={2000} error={fieldError} />}
        </form>
      </Dialog>
    </div>
  );
}

/** Edit form for a draft case. Keeps input after a failed save. */
export function DraftEditor({ record, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { notify } = useToast();
  async function save(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.opposingParties = data.opposingParties.split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
    setBusy(true);
    setError("");
    try {
      await axios.put(`${workflow}/cases/${record.id}/draft`, data, { headers: authHeaders() });
      notify("Draft saved.");
      onDone();
    } catch (failure) {
      setError(failure.response?.data?.error || "Could not save the draft. Your changes are still here.");
    } finally { setBusy(false); }
  }
  return (
    <details className={styles.disclosure}>
      <summary>Edit draft details</summary>
      <form className="mt-4 grid gap-4" onSubmit={save}>
        {error && <Notice tone="danger">{error}</Notice>}
        <Input label="Case title" name="title" required maxLength={160} defaultValue={record.title} />
        <Textarea label="What happened" name="description" required maxLength={10000} rows={5} defaultValue={record.description} />
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="City or location" name="location" required maxLength={100} defaultValue={record.location} />
          <Input label="Court or jurisdiction" name="jurisdiction" required maxLength={100} defaultValue={record.jurisdiction} />
        </div>
        <Textarea label="Opposing parties" optional name="opposingParties" hint="Separate names with commas or new lines." rows={2} defaultValue={record.opposingParties.join(", ")} />
        <Input label="Important date or deadline" optional type="date" name="importantDate" defaultValue={record.importantDate?.slice(0, 10)} />
        <Textarea label="Additional details" optional name="details" maxLength={5000} rows={3} defaultValue={record.details} />
        <div><Button type="submit" variant="secondary" busy={busy}>Save draft changes</Button></div>
      </form>
    </details>
  );
}

/** Client view of lawyer requests and recommended lawyers for a case awaiting assignment. */
export function LawyerMatching({ caseId, record, requests, matches, matchesError, onDone }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const { notify } = useToast();
  const open = requests.find((request) => request.status === "PENDING");

  async function send(path, body, message, key) {
    setBusy(key);
    setError("");
    try {
      await axios.post(`${workflow}${path}`, body, { headers: authHeaders() });
      notify(message);
      onDone();
    } catch (failure) {
      setError(failure.response?.data?.error || "Could not complete this request.");
    } finally { setBusy(null); }
  }

  return (
    <Panel title="Choose a lawyer" description={record.status === "AWAITING_ASSIGNMENT" ? "Send a request to one lawyer at a time." : "Your lawyer requests for this case."}>
      {confirmDialog}
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      {requests.length > 0 && (
        <>
          <h3 className={styles.subheading}>Your requests</h3>
          <ul className={styles.rows}>
            {requests.map((request) => (
              <li key={request.id} className={styles.row}>
                <div><strong>{request.lawyer.name}</strong><p className={styles.meta}>Sent {formatDate(request.createdAt)}</p></div>
                <Badge tone={{ PENDING: "warning", ACCEPTED: "success", DECLINED: "neutral", WITHDRAWN: "neutral" }[request.status] || "neutral"}>{humanize(request.status)}</Badge>
                {request.status === "PENDING" && (
                  <Button variant="danger-outline" size="small" busy={busy === `withdraw-${request.id}`} disabled={!!busy}
                    onClick={async () => {
                      if (await confirm({ title: `Withdraw your request to ${request.lawyer.name}?`, description: "You can then choose another lawyer.", confirmLabel: "Withdraw request" })) {
                        send(`/requests/${request.id}/withdraw`, {}, "Request withdrawn.", `withdraw-${request.id}`);
                      }
                    }}>Withdraw request</Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {record.status === "AWAITING_ASSIGNMENT" && (
        <>
          <h3 className={`${styles.subheading} ${requests.length ? "mt-6" : ""}`}>Recommended lawyers</h3>
          {open ? <Notice tone="info">Your request to {open.lawyer.name} is waiting for a reply. Withdraw it, or wait for a decision, before choosing another lawyer.</Notice>
            : matchesError ? <Notice tone="danger">{matchesError}</Notice>
            : !matches ? <Skeleton lines={4} label="Loading recommended lawyers" />
            : matches.length === 0 ? <EmptyState compact icon={UserRoundSearch} title="No lawyers are available yet">No approved lawyer is currently available in {record.jurisdiction || "this jurisdiction"}. Check again later. New lawyers are added as their credentials are approved.</EmptyState>
            : (
              <ul className={styles.matches}>
                {matches.map((match) => (
                  <li key={match.id} className={styles.match}>
                    <div className={styles.matchHead}>
                      {match.profile.profileImage
                        ? <Image unoptimized src={match.profile.profileImage} width={56} height={56} alt="" className={styles.matchPhoto} />
                        : <span className={styles.matchInitials} aria-hidden="true">{match.name.split(/\s+/).slice(0, 2).map((p) => p[0]).join("")}</span>}
                      <div>
                        <h4>{match.name}</h4>
                        <p className={styles.meta}>{match.profile.specialization} · {match.profile.experience} years · {match.profile.location}</p>
                      </div>
                      <p className={styles.score}><strong>{match.score}</strong><span>/100 match</span></p>
                    </div>
                    <ul className={styles.reasons}>{match.reasons.map((reason) => <li key={reason}><CheckCircle2 size={16} aria-hidden="true" />{reason}</li>)}</ul>
                    <details className={styles.disclosure}>
                      <summary>Qualifications and biography</summary>
                      <dl className={styles.profileFacts}>
                        <div><dt>Jurisdiction</dt><dd>{match.profile.jurisdiction}</dd></div>
                        <div><dt>Qualifications</dt><dd>{match.profile.qualifications}</dd></div>
                        {match.profile.biography && <div><dt>Biography</dt><dd>{match.profile.biography}</dd></div>}
                      </dl>
                      <p className={styles.meta}>Credentials reviewed by a CaseRoute administrator.</p>
                    </details>
                    <Button busy={busy === `request-${match.id}`} disabled={!!busy} onClick={() => send(`/cases/${caseId}/requests`, { lawyerId: match.id }, `Request sent to ${match.name}.`, `request-${match.id}`)}>
                      Request {match.name.split(/\s+/)[0]}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
        </>
      )}
    </Panel>
  );
}

const kindTone = { HEARING: "info", DEADLINE: "warning", MILESTONE: "neutral" };

/** Milestones, deadlines and hearings. Lawyers can add and complete them. */
export function Milestones({ caseId, milestones, canWrite, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState({});
  const { notify } = useToast();

  async function post(path, body, message) {
    setBusy(true);
    setError("");
    try {
      await axios.post(`${workflow}/cases/${caseId}${path}`, body, { headers: authHeaders() });
      notify(message);
      onDone();
      return true;
    } catch (failure) {
      setError(failure.response?.data?.error || "Could not save this date.");
      return false;
    } finally { setBusy(false); }
  }

  async function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const next = {};
    if (!data.title.trim()) next.title = "Enter a name, for example “Filing deadline”.";
    if (!data.dueAt) next.dueAt = "Choose a date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (await post("/milestones", data, "Date added.")) { form.reset(); setAdding(false); }
  }

  return (
    <Panel title="Hearings, deadlines and milestones" description="Dates are tracked for reference and have not been legally verified."
      actions={canWrite && !adding && <Button variant="secondary" size="small" icon={Plus} onClick={() => setAdding(true)}>Add a date</Button>}>
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      {milestones.length === 0 ? (
        <EmptyState compact icon={CalendarDays} title="No dates yet">{canWrite ? "Add hearings, deadlines and milestones so your client can see what's coming." : "Your lawyer will add hearings, deadlines and milestones here."}</EmptyState>
      ) : (
        <ul className={styles.rows}>
          {milestones.map((item) => (
            <li key={item.id} className={styles.row}>
              <div className={styles.dateBlock} data-done={!!item.completedAt}>
                <strong>{item.title}</strong>
                <p className={styles.meta}><time dateTime={item.dueAt}>{formatDate(item.dueAt)}</time>{!item.completedAt && ` · ${relativeDays(item.dueAt)}`}</p>
              </div>
              <Badge tone={item.completedAt ? "success" : kindTone[item.kind]}>{item.completedAt ? "Completed" : humanize(item.kind)}</Badge>
              {canWrite && !item.completedAt && <Button variant="secondary" size="small" disabled={busy} onClick={() => post(`/milestones/${item.id}/complete`, {}, "Marked as complete.")}>Mark complete</Button>}
            </li>
          ))}
        </ul>
      )}
      {canWrite && adding && (
        <form className={`${styles.inlineForm} mt-6`} onSubmit={add} noValidate>
          <Select label="Type" name="kind" required defaultValue="MILESTONE">
            <option value="MILESTONE">Milestone</option><option value="DEADLINE">Deadline</option><option value="HEARING">Court hearing</option>
          </Select>
          <Input label="Name" name="title" required maxLength={160} error={errors.title} />
          <Input label="Date" type="date" name="dueAt" required error={errors.dueAt} />
          <div className={styles.formButtons}>
            <Button type="submit" busy={busy}>Add date</Button>
            <Button variant="text" onClick={() => { setAdding(false); setErrors({}); }}>Cancel</Button>
          </div>
        </form>
      )}
    </Panel>
  );
}

/** Progress updates and the status history of a case. */
export function CaseActivity({ caseId, updates, history, canWrite, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [bodyError, setBodyError] = useState("");
  const { notify } = useToast();
  async function post(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (!data.body.trim()) return setBodyError("Write the update before posting it.");
    setBodyError("");
    setBusy(true);
    setError("");
    try {
      await axios.post(`${workflow}/cases/${caseId}/updates`, data, { headers: authHeaders() });
      form.reset();
      notify(data.kind === "INTERNAL" ? "Private note saved." : "Update posted to your client.");
      onDone();
    } catch (failure) {
      setError(failure.response?.data?.error || "Could not save this update. Your text is still here.");
    } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-6">
      <Panel title="Progress updates" description={canWrite ? "Client-visible updates appear on your client's dashboard. Private notes are visible only to you." : "Updates from your lawyer."}>
        {canWrite && (
          <form className="mb-6 grid gap-4" onSubmit={post} noValidate>
            {error && <Notice tone="danger">{error}</Notice>}
            <Select label="Who can see this" name="kind" required defaultValue="PROGRESS">
              <option value="PROGRESS">Client-visible update</option><option value="INTERNAL">Private note (only you)</option>
            </Select>
            <Textarea label="Update or note" name="body" maxLength={5000} required rows={3} error={bodyError} />
            <div><Button type="submit" busy={busy}>Post update</Button></div>
          </form>
        )}
        {updates.length === 0 ? <p className={styles.meta}>No updates have been posted yet.</p> : (
          <ol className={styles.feed}>
            {updates.map((entry) => (
              <li key={entry.id}>
                <div className={styles.feedHead}>
                  <Badge tone={entry.kind === "INTERNAL" ? "neutral" : entry.kind === "RESOLUTION" ? "success" : "primary"}>{entry.kind === "INTERNAL" ? "Private note" : humanize(entry.kind)}</Badge>
                  <time dateTime={entry.createdAt} className={styles.meta}>{formatDateTime(entry.createdAt)}</time>
                </div>
                <p className={styles.feedBody}>{entry.body}</p>
              </li>
            ))}
          </ol>
        )}
      </Panel>
      <Panel title="Status history">
        {history.length === 0 ? <p className={styles.meta}>No status changes recorded yet.</p> : (
          <ol className={styles.feed}>
            {history.map((entry) => (
              <li key={entry.id}>
                <div className={styles.feedHead}>
                  <strong>{entry.toStatus ? statusLabel(entry.toStatus) : humanize(entry.event)}</strong>
                  <time dateTime={entry.createdAt} className={styles.meta}>{formatDateTime(entry.createdAt)}</time>
                </div>
                <p className={styles.meta}>{entry.actorName}{entry.reason ? ` · ${entry.reason}` : ""}</p>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}
