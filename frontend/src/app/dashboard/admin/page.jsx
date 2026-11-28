"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

const resources = {
  stats: ["/stats", "Dashboard totals and lawyer registry"],
  queue: ["/verification-queue", "Verification queue"],
  stalled: ["/stalled-cases", "Stalled cases"],
};

export default function AdminDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [records, setRecords] = useState({});
  const [errors, setErrors] = useState({});
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const isAdmin = user?.role === "ADMIN";

  useEffect(() => {
    if (!isAdmin) {
      router.replace("/login");
      return;
    }
    const controller = new AbortController();
    const options = { signal: controller.signal, headers: authHeaders() };
    for (const [key, [path, label]] of Object.entries(resources)) {
      axios.get(`${apiBase}/api/admin${path}`, options)
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          setRecords((previous) => ({ ...previous, [key]: data }));
          setErrors((previous) => ({ ...previous, [key]: "" }));
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setErrors((previous) => ({ ...previous, [key]: error.response?.data?.error || `${label} could not load.` }));
        });
    }
    return () => controller.abort();
  }, [isAdmin, revision, router]);

  const refresh = () => setRevision((value) => value + 1);

  async function runAction(section, path, updateRecords) {
    if (busy) return;
    setBusy(path);
    setFeedback(null);
    try {
      const { data } = await axios.put(`${apiBase}/api/admin${path}`, null, { headers: authHeaders() });
      setRecords((previous) => updateRecords(previous, data));
      setFeedback({ section, text: data.message });
      refresh();
    } catch (error) {
      setFeedback({ section, error: true, text: error.response?.data?.error || "Could not complete this action. Try again." });
      if (error.response?.status === 409) refresh();
    } finally {
      setBusy(null);
    }
  }

  function reviewLawyer(id, decision) {
    runAction("queue", `/lawyer/${id}/${decision}`, (previous) => ({
      ...previous, queue: previous.queue.filter((lawyer) => lawyer.id !== id),
    }));
  }

  function issueStrike(lawyer) {
    if (!confirm(`Issue a strike to ${lawyer.name}? Three strikes block new sign-ins and case assignments.`)) return;
    runAction("stats", `/lawyer/${lawyer.id}/strike`, (previous, data) => ({
      ...previous,
      stats: {
        ...previous.stats,
        lawyers: previous.stats.lawyers.map((item) => item.id === lawyer.id
          ? { ...item, strikes: data.strikes, isBanned: data.isBanned } : item),
      },
    }));
  }

  function reopenCase(item) {
    if (!confirm(`Return “${item.title}” to the marketplace?`)) return;
    runAction("stalled", `/cases/${item.id}/reopen`, (previous) => ({
      ...previous, stalled: previous.stalled.filter((entry) => entry.id !== item.id),
    }));
  }

  if (!isAdmin) return null;

  function notice(section) {
    if (feedback?.section !== section) return null;
    return <p className={`${styles.notice} ${feedback.error ? styles.error : ""}`} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>;
  }

  function loadError(key) {
    return (
      <div className={`${styles.notice} ${styles.error}`} role="alert">
        {errors[key]} <button type="button" className={styles.secondary} onClick={refresh}>Retry</button>
      </div>
    );
  }

  const totals = records.stats?.stats;
  const metrics = [
    ["Total users", totals?.totalUsers], ["Total cases", totals?.totalCases],
    ["Marketplace cases", totals?.pendingCases], ["Assigned cases", totals?.assignedCases],
  ];

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}>
          <div>
            <h1>Admin dashboard</h1>
            <p>Manage lawyer verification, stalled cases, and account strikes.</p>
          </div>
          <a className={styles.heroLink} href="#verification">Open verification queue</a>
        </div>

        {errors.stats ? loadError("stats") : (
          <dl className={styles.metrics}>
            {metrics.map(([label, value]) => (
              <div key={label} className={styles.metric}><dt>{label}</dt><dd>{value ?? "—"}</dd></div>
            ))}
          </dl>
        )}

        <div className={styles.sections}>
          <section id="verification" className={styles.section} aria-labelledby="verification-title">
            <div className={styles.headerRow}>
              <h2 id="verification-title">Verification Queue</h2>
              {records.queue && !errors.queue && <span className={styles.tag}>{records.queue.length} pending</span>}
            </div>
            {notice("queue")}
            {errors.queue ? loadError("queue") : !records.queue ? <p role="status">Loading verification queue…</p>
              : records.queue.length === 0 ? <p>No lawyers are awaiting a decision.</p> : (
                <ul className={styles.grid}>
                  {records.queue.map((lawyer) => (
                    <li key={lawyer.id} className={styles.card}>
                      <div>
                        <h3>{lawyer.name}</h3>
                        <p>{lawyer.email}</p>
                        <p>{lawyer.lawyerProfile?.specialization || "General"}</p>
                      </div>
                      {lawyer.lawyerProfile?.barIdImageUrl ? (
                        <Image unoptimized src={lawyer.lawyerProfile.barIdImageUrl} width={520} height={145} alt={`Bar ID for ${lawyer.name}`} />
                      ) : <p>Bar ID image unavailable.</p>}
                      <div className={styles.actions}>
                        <button type="button" className={styles.button} disabled={busy !== null} onClick={() => reviewLawyer(lawyer.id, "verify")}>Approve &amp; Verify</button>
                        <button type="button" className={styles.danger} disabled={busy !== null} onClick={() => reviewLawyer(lawyer.id, "reject")}>Reject</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          </section>

          <section id="stalled-cases" className={styles.section} aria-labelledby="stalled-title">
            <div className={styles.headerRow}><h2 id="stalled-title">Stalled Cases Monitor</h2></div>
            {notice("stalled")}
            {errors.stalled ? loadError("stalled") : !records.stalled ? <p role="status">Loading stalled cases…</p>
              : records.stalled.length === 0 ? <p>No assigned cases are waiting for a first message.</p> : (
                <ul>
                  {records.stalled.map((item) => (
                    <li key={item.id} className={styles.row}>
                      <div><h3>{item.title}</h3><p>{item.user?.name || "Client"} · {item.lawyer?.name || "Lawyer"}</p></div>
                      <button type="button" className={styles.secondary} disabled={busy !== null} onClick={() => reopenCase(item)}>Re-open to Marketplace</button>
                    </li>
                  ))}
                </ul>
              )}
          </section>

          <section className={styles.section} aria-labelledby="registry-title">
            <div className={styles.headerRow}><h2 id="registry-title">Lawyer Registry</h2></div>
            {notice("stats")}
            {errors.stats ? <p>Could not load the lawyer registry.</p> : !records.stats ? <p role="status">Loading registry…</p>
              : records.stats.lawyers.length === 0 ? <p>No lawyers have registered.</p> : (
                <div className={styles.table}>
                  <table>
                    <thead><tr><th scope="col">Lawyer</th><th scope="col">Rating</th><th scope="col">Strikes</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                    <tbody>
                      {records.stats.lawyers.map((lawyer) => (
                        <tr key={lawyer.id}>
                          <td><strong>{lawyer.name}</strong><p>{lawyer.email}</p></td>
                          <td>{lawyer.lawyerProfile?.reviewCount ? lawyer.lawyerProfile.rating.toFixed(1) : "—"}</td>
                          <td>{lawyer.strikes} / 3</td>
                          <td><span className={`${styles.tag} ${lawyer.isBanned ? styles.warning : ""}`}>
                            {lawyer.isBanned ? "Banned" : lawyer.isVerified ? "Verified" : "Unverified"}
                          </span></td>
                          <td>{!lawyer.isBanned && <button type="button" className={styles.secondary} disabled={busy !== null} onClick={() => issueStrike(lawyer)} aria-label={`Issue strike to ${lawyer.name}`}>Issue strike</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </section>
        </div>
      </main>
    </>
  );
}
