"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { Briefcase, MessageSquare } from "lucide-react";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

const verificationLabels = {
  pending: "Account under review",
  rejected: "Verification declined",
  banned: "Account banned",
};

export default function LawyerDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [cases, setCases] = useState(null);
  const [pending, setPending] = useState(null);
  const [verification, setVerification] = useState(null);
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [accepting, setAccepting] = useState(null);
  const [revision, setRevision] = useState(0);
  const isLawyer = user?.role === "LAWYER";
  const canAccept = verification === "approved";

  useEffect(() => {
    if (!isLawyer) {
      router.replace("/login");
      return;
    }
    const controller = new AbortController();
    const options = { headers: authHeaders(), signal: controller.signal };
    axios.get(`${apiBase}/api/cases/single/lawyer/${user.id}`, options)
      .then(({ data }) => {
        setCases(data);
        setErrors((previous) => ({ ...previous, cases: "" }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) setErrors((previous) => ({ ...previous, cases: error.response?.data?.error || "Could not load your cases." }));
      });
    return () => controller.abort();
  }, [isLawyer, revision, router, user?.id]);

  useEffect(() => {
    if (!isLawyer) return;
    let request;
    async function refreshVerification() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const { data } = await axios.get(`${apiBase}/api/lawyer/verification`, {
          signal: controller.signal, headers: authHeaders(),
        });
        if (controller.signal.aborted) return;
        setVerification(data.status);
        setErrors((previous) => ({ ...previous, verification: "" }));
      } catch {
        if (controller.signal.aborted) return;
        setVerification(null);
        setErrors((previous) => ({ ...previous, verification: "Could not check your verification status." }));
      }
    }

    refreshVerification();
    window.addEventListener("focus", refreshVerification);
    const interval = window.setInterval(refreshVerification, 15000);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refreshVerification);
      window.clearInterval(interval);
    };
  }, [isLawyer, revision]);

  useEffect(() => {
    if (!canAccept) return;
    const controller = new AbortController();
    axios.get(`${apiBase}/api/cases/pending`, { signal: controller.signal, headers: authHeaders() })
      .then(({ data }) => {
        setPending(data);
        setErrors((previous) => ({ ...previous, marketplace: "" }));
      })
      .catch((error) => {
        if (!controller.signal.aborted) setErrors((previous) => ({ ...previous, marketplace: error.response?.data?.error || "Could not load the marketplace." }));
      });
    return () => controller.abort();
  }, [canAccept, revision]);

  async function acceptCase(caseId) {
    if (!canAccept || accepting !== null) return;
    setAccepting(caseId);
    setFeedback(null);
    try {
      const { data } = await axios.put(`${apiBase}/api/cases/${caseId}/assign`, null, { headers: authHeaders() });
      setCases((previous) => [data, ...(previous ?? []).filter((item) => item.id !== caseId)]);
      setPending((previous) => previous?.filter((item) => item.id !== caseId));
      setFeedback({ text: "Case accepted. It now appears under Your Active Cases." });
      setRevision((value) => value + 1);
    } catch (error) {
      setFeedback({ error: true, text: error.response?.data?.error || "Could not accept this case. Try again." });
      if ([403, 409].includes(error.response?.status)) setRevision((value) => value + 1);
    } finally {
      setAccepting(null);
    }
  }

  if (!isLawyer) return null;
  const active = cases?.filter((item) => item.status === "ASSIGNED") ?? [];
  const resolved = cases?.filter((item) => item.status === "RESOLVED") ?? [];
  const retry = () => setRevision((value) => value + 1);

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}>
          <div>
            <h1>Lawyer dashboard</h1>
            <p>Manage your cases and communicate with clients.</p>
          </div>
          <Link className={styles.heroLink} href="/dashboard/lawyer/profile">Edit professional profile</Link>
        </div>

        <dl className={styles.metrics}>
          <div className={styles.metric}><dt>Active cases</dt><dd>{cases ? active.length : "—"}</dd></div>
          <div className={styles.metric}><dt>Resolved cases</dt><dd>{cases ? resolved.length : "—"}</dd></div>
          <div className={styles.metric}><dt>Marketplace openings</dt><dd>{canAccept && pending ? pending.length : "—"}</dd></div>
        </dl>

        {errors.verification ? (
          <div className={`${styles.notice} ${styles.error}`} role="alert">
            {errors.verification} <button type="button" className={styles.secondary} onClick={retry}>Retry</button>
          </div>
        ) : !canAccept && (
          <div className={styles.notice} role="status">
            <strong>{verificationLabels[verification] || "Checking verification…"}</strong>
            {verification === "rejected" && <Link className={styles.secondary} href="/dashboard/lawyer/profile">Submit a new bar ID</Link>}
            {verification === "pending" && <span>Marketplace access opens when an administrator approves your profile.</span>}
          </div>
        )}

        <div className={styles.sections}>
          <section className={styles.section} aria-labelledby="active-cases-title">
            <div className={styles.headerRow}><h2 id="active-cases-title">Your Active Cases</h2><Briefcase size={20} aria-hidden="true" /></div>
            {errors.cases ? (
              <div className={`${styles.notice} ${styles.error}`} role="alert">
                {errors.cases} <button type="button" className={styles.secondary} onClick={retry}>Retry</button>
              </div>
            ) : cases === null ? <p role="status">Loading your cases…</p> : active.length === 0 ? (
              <p>No cases are currently assigned to you.</p>
            ) : <ul>{active.map((item) => <CaseRow key={item.id} item={item} router={router} />)}</ul>}
          </section>

          <section id="marketplace" className={styles.section} aria-labelledby="marketplace-title">
            <div className={styles.headerRow}><h2 id="marketplace-title">Case Marketplace</h2></div>
            {feedback && (
              <div className={`${styles.notice} ${feedback.error ? styles.error : ""}`} role={feedback.error ? "alert" : "status"}>{feedback.text}</div>
            )}
            {!canAccept ? <p>Only approved lawyers can view and accept marketplace cases.</p>
              : errors.marketplace ? (
                <div className={`${styles.notice} ${styles.error}`} role="alert">
                  {errors.marketplace} <button type="button" className={styles.secondary} onClick={retry}>Retry</button>
                </div>
              ) : pending === null ? <p role="status">Loading marketplace cases…</p> : pending.length === 0 ? (
                <p>No cases are available right now.</p>
              ) : (
                <ul className={styles.grid}>
                  {pending.map((item) => (
                    <li key={item.id} className={styles.card}>
                      <div className={styles.headerRow}>
                        <h3>{item.title}</h3>
                        {item.urgency && <span className={`${styles.tag} ${item.urgency === "HIGH" ? styles.warning : ""}`}>{item.urgency} priority</span>}
                      </div>
                      <p>{item.description}</p>
                      <button type="button" className={styles.button} disabled={accepting !== null} onClick={() => acceptCase(item.id)}>
                        {accepting === item.id ? "Accepting…" : "Accept Case"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          </section>

          {resolved.length > 0 && (
            <section className={styles.section} aria-labelledby="resolved-cases-title">
              <div className={styles.headerRow}><h2 id="resolved-cases-title">Resolved cases</h2></div>
              <ul>{resolved.map((item) => <CaseRow key={item.id} item={item} router={router} />)}</ul>
            </section>
          )}
        </div>
      </main>
    </>
  );
}

function CaseRow({ item, router }) {
  return (
    <li className={styles.row}>
      <div><h3>{item.title}</h3><p>{item.user?.name || "Client"}</p></div>
      <button type="button" className={styles.secondary} onClick={() => router.push(`/dashboard/chat/${item.id}`)}>
        <MessageSquare size={16} aria-hidden="true" /> Open Chat
      </button>
    </li>
  );
}
