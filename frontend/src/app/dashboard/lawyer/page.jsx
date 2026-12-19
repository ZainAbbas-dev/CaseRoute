"use client";

import ContentPlaceholder from "../../../components/content-placeholder";

import useCaseUpdates from "../../../lib/use-case-updates";

import FieldLabel from "../../../components/field-label";

import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspaceHeader from "../_components/workspace-header";
import { statusLabel } from "../_components/case-progress";
import styles from "../_components/desk.module.css";

const verificationLabels = {
  approved: "Credentials approved by a CaseRoute administrator",
  pending: "Account under review",
  rejected: "Verification declined",
  suspended: "Profile suspended",
};

export default function LawyerDashboard() {
  const user = useAuthStore((state) => state.user);
  const liveRevision = useCaseUpdates();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [screeningDecisions, setScreeningDecisions] = useState({});
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    if (user?.role !== "LAWYER") return;
    const controller = new AbortController();
    async function load() {
      const options = { signal: controller.signal, headers: authHeaders() };
      try {
        const [cases, incoming, verification] = await Promise.all([
          axios.get(`${apiBase}/api/cases/single/lawyer/${user.id}`, options),
          axios.get(`${apiBase}/api/workflow/requests/incoming`, options),
          axios.get(`${apiBase}/api/lawyer/verification`, options),
        ]);
        if (!controller.signal.aborted) {
          setData({ cases: cases.data, incoming: incoming.data, verification: verification.data });
        }
      } catch (error) {
        if (!controller.signal.aborted) setError(error.response?.data?.error || "Could not load the lawyer workspace.");
      }
    }
    load();
    const focus = () => setRevision((value) => value + 1);
    window.addEventListener("focus", focus);
    return () => { controller.abort(); window.removeEventListener("focus", focus); };
  }, [user?.id, user?.role, revision, liveRevision]);

  async function submit(requestId, action, body = {}) {
    setError("");
    setBusy(true);
    try {
      await axios.post(`${apiBase}/api/workflow/requests/${requestId}/${action}`, body, { headers: authHeaders() });
      refresh();
    } catch (error) {
      setError(error.response?.data?.error || "Could not complete this request.");
    } finally { setBusy(false); }
  }

  const active = data?.cases.filter((item) => ["ASSIGNED", "IN_PROGRESS", "ON_HOLD"].includes(item.status)) ?? [];
  const history = data?.cases.filter((item) => ["RESOLVED", "CLOSED"].includes(item.status)) ?? [];
  const requests = data?.incoming ?? [];

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}>
          <div><h1>Lawyer dashboard</h1><p>Review incoming requests and manage assigned cases.</p></div>
          <Link prefetch={true} className={styles.heroLink} href="/dashboard/lawyer/profile">Edit professional profile</Link>
        </div>
        <dl className={styles.metrics}>
          <div className={styles.metric}><dt>Active cases</dt><dd>{data ? active.length : "—"}</dd></div>
          <div className={styles.metric}><dt>Open requests</dt><dd>{data ? requests.filter((item) => item.status === "PENDING").length : "—"}</dd></div>
          <div className={styles.metric}><dt>Resolved and closed</dt><dd>{data ? history.length : "—"}</dd></div>
        </dl>
        {error && <div className={`${styles.notice} ${styles.error}`} role="alert">{error}
          <button type="button" className={styles.secondary} onClick={() => { setError(""); refresh(); }}>Refresh</button>
        </div>}
        {data && (
          <div className={styles.notice} role="status">
            <strong>{verificationLabels[data.verification.status] || "Verification unavailable"}</strong>
            {data.verification.review?.reason && <span>{data.verification.review.reason}</span>}
            {["pending", "rejected", "suspended"].includes(data.verification.status) && (
              <Link prefetch={true} className={styles.secondary} href="/dashboard/lawyer/profile">Manage credentials</Link>
            )}
          </div>
        )}
        <div className={styles.sections}>
          <section id="requests" className={styles.section} aria-labelledby="requests-title">
            <div className={styles.headerRow}><h2 id="requests-title">Incoming case requests</h2>
              <button type="button" className={styles.secondary} onClick={refresh}>Refresh requests</button>
            </div>
            {!data ? <ContentPlaceholder /> : requests.length === 0 ? <p>No case requests yet.</p> : (
              <ul className={styles.grid}>{requests.map((request) => (
                <li className={styles.card} key={request.id}>
                  <h3>{request.case.title}</h3>
                  <p className="capitalize">{statusLabel(request.status)} · {request.case.jurisdiction}</p>
                  {request.reason && <p>{request.reason}</p>}
                  {request.status === "PENDING" && (
                    <>
                      <p>Opposing parties: {request.case.opposingParties.join(", ") || "None provided"}</p>
                      {request.screening && <p>Screening: {statusLabel(request.screening.result)}. {request.screening.potentialMatch ? "A potential match needs review." : "No automated match was found."}</p>}
                      <p>Check for conflicts yourself. Automated screening cannot establish that no conflict exists.</p>
                      <button type="button" className={styles.secondary} disabled={busy} onClick={() => submit(request.id, "screen", { result: "PENDING" })}>Run conflict screening</button>
                      {request.screening && (
                        <form className={styles.form} onSubmit={(event) => {
                          event.preventDefault();
                          submit(request.id, "screen", Object.fromEntries(new FormData(event.currentTarget)));
                        }}>
                          <label className={styles.field}><FieldLabel>Screening decision</FieldLabel>
                            <select required name="result" value={screeningDecisions[request.id] || "CLEAR"} onChange={(event) => setScreeningDecisions((previous) => ({ ...previous, [request.id]: event.target.value }))}><option value="CLEAR">Explicitly clear conflicts</option><option value="CONFLICT">Record unresolved conflict</option></select>
                          </label>
                          <label className={styles.field}><FieldLabel required={request.screening.potentialMatch || screeningDecisions[request.id] === "CONFLICT"}>Screening notes</FieldLabel> <textarea required={request.screening.potentialMatch || screeningDecisions[request.id] === "CONFLICT"} name="notes" maxLength={2000} /></label>
                          <button className={styles.secondary} disabled={busy}>Save screening decision</button>
                        </form>
                      )}
                      <div className={styles.actions}>
                        <button type="button" className={styles.button} disabled={busy || request.screening?.result !== "CLEAR"} onClick={() => submit(request.id, "accept")}>Accept request</button>
                        <button type="button" className={styles.danger} disabled={busy} onClick={() => submit(request.id, "decline")}>Decline request</button>
                      </div>
                    </>
                  )}
                </li>
              ))}</ul>
            )}
          </section>
          <CaseGroup title="Your Active Cases" items={active} loaded={!!data} />
          <CaseGroup title="Resolved and closed cases" items={history} loaded={!!data} />
        </div>
      </main>
    </>
  );
}

function CaseGroup({ title, items, loaded }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2>{title}</h2>
      {!loaded ? <ContentPlaceholder /> : items.length === 0 ? <p>No cases in this group.</p> : (
        <ul>{items.map((item) => <li className={styles.row} key={item.id}>
          <div><h3>{item.title}</h3><p className="capitalize">{statusLabel(item.status)} · {item.user?.name || "Client"}</p></div>
          <div className={styles.actions}>
            <Link prefetch={true} className={styles.secondary} href={`/dashboard/lawyer/case/${item.id}`}>Case details</Link>
            <Link prefetch={true} className={styles.secondary} href={`/dashboard/chat/${item.id}`}>Open chat</Link>
          </div>
        </li>)}</ul>
      )}
    </section>
  );
}
