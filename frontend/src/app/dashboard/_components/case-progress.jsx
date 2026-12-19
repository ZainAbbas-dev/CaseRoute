"use client";

import ContentPlaceholder from "../../../components/content-placeholder";

import useCaseUpdates from "../../../lib/use-case-updates";

import FieldLabel from "../../../components/field-label";

import { useEffect, useState } from "react";
import Image from "next/image";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import styles from "./desk.module.css";

export const statusLabel = (value) => value.replaceAll("_", " ").toLowerCase();

const actionLabels = {
  submit: "Submit draft", assess: "Run assessment", confirm: "Confirm category", start: "Start work",
  hold: "Put on hold", resume: "Resume work", resolve: "Resolve case", close: "Close case", cancel: "Cancel case",
};
const reasonRequired = ["resolve", "hold", "cancel"];

export default function CaseProgress({ caseId, onChange, isLawyer }) {
  const liveRevision = useCaseUpdates(caseId);
  const [model, setModel] = useState(null);
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const base = `${apiBase}/api/workflow`;

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, headers: authHeaders() };
    async function load() {
      try {
        const { data } = await axios.get(`${base}/cases/${caseId}`, options);
        setModel(data);
        setError("");
        if (data.record.status !== "AWAITING_ASSIGNMENT") setMatches(null);
        if (!isLawyer && data.record.status === "AWAITING_ASSIGNMENT") {
          const { data: ranked } = await axios.get(`${base}/cases/${caseId}/recommendations`, options);
          setMatches(ranked);
        }
      } catch (error) {
        if (!controller.signal.aborted) setError(error.response?.data?.error || "Could not load case progress.");
      }
    }
    load();
    return () => controller.abort();
  }, [base, caseId, revision, isLawyer, liveRevision]);

  async function send(path, data, method = "post") {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await axios[method](base + path, data, { headers: authHeaders() });
      setRevision((value) => value + 1);
      onChange();
      return true;
    } catch (error) {
      setError(error.response?.data?.error || "Could not complete this action.");
      return false;
    } finally { setBusy(false); }
  }

  function submitForm(event, path) {
    event.preventDefault();
    const form = event.currentTarget;
    send(path, Object.fromEntries(new FormData(form))).then((ok) => { if (ok) form.reset(); });
  }

  const record = model?.record;
  const open = model?.requests.find((request) => request.status === "PENDING");
  const canWrite = isLawyer && ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"].includes(record?.status);

  return (
    <div className={styles.sections}>
      {error && <div role="alert" className={`${styles.notice} ${styles.error}`}>{error}
        <button type="button" className={styles.secondary} onClick={() => { setError(""); setRevision((value) => value + 1); }}>Refresh</button>
      </div>}
      {!model ? !error && <ContentPlaceholder /> : (
        <>
          <section className={styles.section}>
            <h2>Case progress</h2>
            <p className="capitalize">{statusLabel(record.status)}</p>
            {record.jurisdiction && <p>{record.jurisdiction} · {record.location}</p>}
            {record.opposingParties.length > 0 && <p>Opposing parties: {record.opposingParties.join(", ")}</p>}
            {record.importantDate && <p>Important date: {record.importantDate.slice(0, 10)}</p>}
            {record.details && <p className="whitespace-pre-wrap">{record.details}</p>}
            {model.actions.length > 0 && (
              <form className={`${styles.form} mt-4`} onSubmit={(event) => submitForm(event, `/cases/${caseId}/transition`)}>
                <StateActions actions={model.actions} assessment={model.assessment} busy={busy} />
              </form>
            )}
            {record.status === "DRAFT" && !isLawyer && (
              <details className="mt-4"><summary>Edit draft details</summary>
                <form className={`${styles.form} mt-3`} onSubmit={(event) => {
                  event.preventDefault();
                  const data = Object.fromEntries(new FormData(event.currentTarget));
                  data.opposingParties = data.opposingParties.split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
                  send(`/cases/${caseId}/draft`, data, "put");
                }}>
                  <label className={styles.field}><FieldLabel>Title</FieldLabel> <input name="title" required maxLength={160} defaultValue={record.title} /></label>
                  <label className={styles.field}><FieldLabel>Description</FieldLabel> <textarea name="description" required maxLength={10000} defaultValue={record.description} /></label>
                  <label className={styles.field}><FieldLabel>City or location</FieldLabel> <input name="location" required maxLength={100} defaultValue={record.location} /></label>
                  <label className={styles.field}><FieldLabel>Jurisdiction</FieldLabel> <input name="jurisdiction" required maxLength={100} defaultValue={record.jurisdiction} /></label>
                  <label className={styles.field}>Opposing parties <textarea name="opposingParties" defaultValue={record.opposingParties.join(", ")} /></label>
                  <label className={styles.field}>Important date <input type="date" name="importantDate" defaultValue={record.importantDate?.slice(0, 10)} /></label>
                  <label className={styles.field}>Additional details <textarea name="details" maxLength={5000} defaultValue={record.details} /></label>
                  <button disabled={busy} className={styles.secondary}>Save draft changes</button>
                </form>
              </details>
            )}
            <h3 className="mt-4">Status history</h3>
            {model.history.length ? <ol>{model.history.map((entry) => (
              <li className={styles.row} key={entry.id}>
                <div><p className="capitalize">{statusLabel(entry.toStatus || entry.event)}</p>{entry.reason && <p>{entry.reason}</p>}</div>
                <div><p>{entry.actorName}</p><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time></div>
              </li>
            ))}</ol> : <p>No recorded transitions yet.</p>}
          </section>

          {!isLawyer && (record.status === "AWAITING_ASSIGNMENT" || model.requests.length > 0) && (
            <section className={styles.section}>
              <h2>Lawyer requests</h2>
              {model.requests.length ? <ul>{model.requests.map((request) => (
                <li className={styles.row} key={request.id}>
                  <div><h3>{request.lawyer.name}</h3><p className="capitalize">{statusLabel(request.status)}</p></div>
                  {request.status === "PENDING" && (
                    <button type="button" className={styles.secondary} disabled={busy} onClick={() => send(`/requests/${request.id}/withdraw`, {})}>Cancel request</button>
                  )}
                </li>
              ))}</ul> : <p>No requests have been sent.</p>}
              {record.status === "AWAITING_ASSIGNMENT" && (
                <>
                  <h3 className="mt-4">Recommended lawyers</h3>
                  {open ? <p>One request is open. Cancel it or wait for a decision before choosing another lawyer.</p>
                    : !matches ? <ContentPlaceholder />
                      : matches.length === 0 ? <p>No eligible lawyers are available in this jurisdiction right now.</p> : (
                        <ul className={`${styles.grid} mt-3`}>{matches.map((match) => (
                          <li key={match.id} className={styles.card}>
                            <h3>{match.name}</h3>
                            <p>{match.profile.specialization} · Match score {match.score}/100</p>
                            <ul>{match.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                            <details><summary>Professional profile</summary>
                              {match.profile.profileImage && <Image unoptimized src={match.profile.profileImage} width={220} height={145} alt={match.name} />}
                              <p>{match.profile.location} · {match.profile.jurisdiction}</p>
                              <p>{match.profile.qualifications}</p><p>{match.profile.biography}</p>
                              <p>Credentials reviewed by a CaseRoute administrator.</p>
                            </details>
                            <button className={styles.button} type="button" disabled={busy} onClick={() => send(`/cases/${caseId}/requests`, { lawyerId: match.id })}>Request lawyer</button>
                          </li>
                        ))}</ul>
                      )}
                </>
              )}
            </section>
          )}

          <section className={styles.section}>
            <h2>Milestones and dates</h2>
            <p>Dates are tracked for reference and have not been legally verified.</p>
            <ul>{model.milestones.map((item) => (
              <li className={styles.row} key={item.id}>
                <div><h3>{item.title}</h3><p>{statusLabel(item.kind)} · {item.dueAt.slice(0, 10)}{item.completedAt ? " · completed" : ""}</p></div>
                {canWrite && !item.completedAt && <button type="button" className={styles.secondary} disabled={busy} onClick={() => send(`/cases/${caseId}/milestones/${item.id}/complete`, {})}>Mark complete</button>}
              </li>
            ))}</ul>
            {canWrite && <form className={`${styles.form} mt-4`} onSubmit={(event) => submitForm(event, `/cases/${caseId}/milestones`)}>
              <label className={styles.field}><FieldLabel>Type</FieldLabel> <select required name="kind"><option value="MILESTONE">Milestone</option><option value="DEADLINE">Deadline</option><option value="HEARING">Court hearing</option></select></label>
              <label className={styles.field}><FieldLabel>Name</FieldLabel> <input name="title" required maxLength={160} /></label>
              <label className={styles.field}><FieldLabel>Date</FieldLabel> <input type="date" name="dueAt" required /></label>
              <button className={styles.button} disabled={busy}>Add milestone</button>
            </form>}
          </section>

          <section className={styles.section}>
            <h2>Progress updates</h2>
            {model.updates.length ? <ul>{model.updates.map((entry) => (
              <li className={styles.row} key={entry.id}><div>
                <h3 className="capitalize">{entry.kind === "INTERNAL" ? "Private lawyer note" : statusLabel(entry.kind)}</h3>
                <p className="whitespace-pre-wrap">{entry.body}</p>
              </div><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time></li>
            ))}</ul> : <p>No updates have been posted.</p>}
            {canWrite && <form className={`${styles.form} mt-4`} onSubmit={(event) => submitForm(event, `/cases/${caseId}/updates`)}>
              <label className={styles.field}><FieldLabel>Visibility</FieldLabel> <select required name="kind"><option value="PROGRESS">Client-visible update</option><option value="INTERNAL">Private lawyer note</option></select></label>
              <label className={styles.field}><FieldLabel>Update or note</FieldLabel> <textarea name="body" maxLength={5000} required /></label>
              <button className={styles.button} disabled={busy}>Save update</button>
            </form>}
          </section>
        </>
      )}
    </div>
  );
}

function StateActions({ actions, assessment, busy }) {
  const [selection, setSelection] = useState("");
  const active = actions.includes(selection) ? selection : actions[0];
  return (
    <>
      <label className={styles.field}><FieldLabel>Case action</FieldLabel> <select required name="action" value={active} onChange={(event) => setSelection(event.target.value)}>
        {actions.map((action) => <option value={action} key={action}>{actionLabels[action] || action}</option>)}
      </select></label>
      {active === "confirm" && (
        <>
          <p>Rule-based confidence: {statusLabel(assessment.confidence)} · Urgency: {statusLabel(assessment.urgency)}. This is a screening estimate, not legal advice.</p>
          <label className={styles.field}><FieldLabel>Case category</FieldLabel> <select required name="category" defaultValue={assessment.category}>
            {assessment.categories.map((name) => <option value={name} key={name}>{statusLabel(name)}</option>)}
          </select></label>
        </>
      )}
      {reasonRequired.includes(active) && <label className={styles.field}><FieldLabel>{active === "resolve" ? "Resolution summary" : "Reason"}</FieldLabel> <textarea name="reason" maxLength={2000} required /></label>}
      <button className={styles.button} disabled={busy}>{actionLabels[active] || "Save action"}</button>
    </>
  );
}
