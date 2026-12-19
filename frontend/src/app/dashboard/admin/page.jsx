"use client";

import ContentPlaceholder from "../../../components/content-placeholder";

import useCaseUpdates from "../../../lib/use-case-updates";

import FieldLabel from "../../../components/field-label";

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
  oversight: ["/case-oversight", "Case oversight"],
  assignmentLawyers: ["/assignment-lawyers", "Lawyers available for administrator assignment"],
  accounts: ["/accounts", "User accounts"],
};

function missingVerificationFields(profile) {
  return Object.entries({ barIdImageUrl: "Bar ID image", licenseNumber: "bar/license number", qualifications: "qualifications", jurisdiction: "jurisdiction" })
    .filter(([key]) => typeof profile?.[key] !== "string" || !profile[key].trim())
    .map(([, label]) => label);
}

export default function AdminDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [records, setRecords] = useState({});
  const [errors, setErrors] = useState({});
  const liveRevision = useCaseUpdates();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [rejecting, setRejecting] = useState(null);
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
  }, [isAdmin, revision, router, liveRevision]);

  const refresh = () => setRevision((value) => value + 1);

  async function runAction(section, path, updateRecords, body = null, workflow = false) {
    if (busy) return;
    setBusy(path);
    setFeedback(null);
    try {
      const options = { headers: authHeaders() };
      const { data } = workflow
        ? await axios.post(`${apiBase}/api/workflow${path}`, body, options)
        : await axios.put(`${apiBase}/api/admin${path}`, body, options);
      setRecords((previous) => updateRecords(previous, data));
      setFeedback({ section, text: data.message || "Case status updated." });
      refresh();
    } catch (error) {
      setFeedback({ section, error: true, text: error.response?.data?.error || "Could not complete this action. Try again." });
      if (error.response?.status === 409) refresh();
    } finally {
      setBusy(null);
    }
  }

  function reviewLawyer(id, decision, reason) {
    const section = decision === "suspend" ? "stats" : "queue";
    runAction(section, `/lawyer/${id}/${decision}`, (previous) => previous, { reason });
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
              {records.queue && !errors.queue && <span className={styles.tag}>{records.queue.length} unverified</span>}
            </div>
            {notice("queue")}
            {errors.queue ? loadError("queue") : !records.queue ? <ContentPlaceholder />
              : records.queue.length === 0 ? <p>No unverified lawyers are awaiting review.</p> : (
                <ul className={styles.grid}>
                  {records.queue.map((lawyer) => {
                    const missing = missingVerificationFields(lawyer.lawyerProfile);
                    return (
                    <li id={`lawyer-review-${lawyer.id}`} tabIndex={-1} key={lawyer.id} className={styles.card}>
                      <div>
                        <h3>{lawyer.name}</h3>
                        <p>{lawyer.email}</p>
                        <p>{lawyer.lawyerProfile?.specialization || "General"}</p>
                        <p>License: {lawyer.lawyerProfile?.licenseNumber || "Missing"}</p>
                        <p>{lawyer.lawyerProfile?.jurisdiction}</p>
                        <p>{lawyer.lawyerProfile?.qualifications}</p>
                      </div>
                      {lawyer.lawyerProfile?.barIdImageUrl ? (
                        <Image unoptimized src={lawyer.lawyerProfile.barIdImageUrl} width={520} height={145} alt={`Bar ID for ${lawyer.name}`} />
                      ) : <p>Bar ID image unavailable.</p>}
                      <form className={styles.form} onSubmit={(event) => {
                        event.preventDefault();
                        const reason = new FormData(event.currentTarget).get("reason");
                        const decision = event.nativeEvent.submitter?.value || "verify";
                        if (decision === "reject" && !reason.trim()) {
                          setFeedback({ section: "queue", error: true, text: "Enter a review reason before rejecting." });
                          return;
                        }
                        reviewLawyer(lawyer.id, decision, reason);
                      }}>
                        {missing.length > 0 && <p id={`verification-missing-${lawyer.id}`} className={styles.notice}>Approval unavailable. The lawyer must add: {missing.join(", ")}.</p>}
                        <label className={styles.field}><FieldLabel required={rejecting === lawyer.id}>Review reason</FieldLabel> <input required={rejecting === lawyer.id} name="reason" maxLength={2000} /><small>Required when rejecting.</small></label>
                        <div className={styles.actions}>
                          <button type="submit" name="decision" value="verify" formNoValidate onClick={() => setRejecting(null)} className={styles.button} disabled={busy !== null || missing.length > 0} aria-describedby={missing.length ? `verification-missing-${lawyer.id}` : undefined}>Approve lawyer</button>
                          <button type="submit" name="decision" value="reject" onClick={() => setRejecting(lawyer.id)} className={styles.danger} disabled={busy !== null || !lawyer.lawyerProfile?.barIdImageUrl}>Reject</button>
                        </div>
                      </form>
                    </li>
                    );
                  })}
                </ul>
              )}
          </section>

          <section id="case-oversight" className={styles.section} aria-labelledby="oversight-title">
            <h2 id="oversight-title">Case oversight</h2>
            <p>Recent cases and status only. Case contents are restricted to the participants.</p>
            {notice("oversight")}
            {errors.oversight ? loadError("oversight") : !records.oversight ? <ContentPlaceholder /> : (
              <ul>{records.oversight.map((item) => <li className={styles.row} key={item.id}>
                <div><h3>Case {item.id}</h3><p className="capitalize">{item.status.replaceAll("_", " ").toLowerCase()} · {item.category || "Uncategorized"}</p>{item.lawyer && <p>Assigned lawyer: {item.lawyer.name}</p>}</div>
                {item.status === "AWAITING_ASSIGNMENT" && <form className={styles.form} aria-label={`Assign lawyer to case ${item.id}`} onSubmit={(event) => {
                  event.preventDefault();
                  const fields = Object.fromEntries(new FormData(event.currentTarget));
                  runAction("oversight", `/cases/${item.id}/assign`, previous => previous, { ...fields, lawyerId: Number(fields.lawyerId), conflictReviewed: fields.conflictReviewed === "on" });
                }}>
                  <label className={styles.field}><FieldLabel>Assign lawyer</FieldLabel>
                    <select required name="lawyerId" defaultValue="" disabled={!records.assignmentLawyers?.length}>
                      <option value="">Select an approved lawyer</option>
                      {records.assignmentLawyers?.map(lawyer => <option key={lawyer.id} value={lawyer.id}>{lawyer.name} · {lawyer.lawyerProfile.specialization}{lawyer.lawyerProfile.available ? "" : " (not accepting marketplace requests)"}</option>)}
                    </select>
                  </label>
                  {errors.assignmentLawyers && loadError("assignmentLawyers")}
                  {records.assignmentLawyers?.length === 0 && <p>No approved, email-verified lawyers are eligible. Check lawyer approval and suspension status.</p>}
                  <label className={styles.field}><FieldLabel>Assignment reason</FieldLabel><input name="reason" required maxLength={2000} placeholder="Explain why this lawyer is being assigned" /></label>
                  <label><input name="conflictReviewed" type="checkbox" required /> I have reviewed the lawyer’s suitability and potential conflicts.<span className="required-marker" aria-hidden="true" /></label>
                  <button className={styles.button} disabled={busy !== null || !records.assignmentLawyers?.length}>Assign lawyer</button>
                </form>}
                {item.actions.length > 0 && <form className={styles.actions} onSubmit={(event) => {
                  event.preventDefault();
                  const body = Object.fromEntries(new FormData(event.currentTarget));
                  runAction("oversight", `/cases/${item.id}/transition`, (previous) => previous, body, true);
                }}>
                  <label className={styles.field}><FieldLabel>Action</FieldLabel> <select required name="action">{item.actions.map((action) => <option key={action} value={action}>{action}</option>)}</select></label>
                  <label className={styles.field}><FieldLabel>Reason</FieldLabel> <input name="reason" required maxLength={2000} /></label>
                  <button className={styles.secondary} disabled={busy !== null}>Apply</button>
                </form>}
              </li>)}</ul>
            )}
          </section>
          <section id="accounts" className={styles.section} aria-labelledby="accounts-title">
            <h2 id="accounts-title">User accounts</h2>
            {errors.accounts ? loadError("accounts") : !records.accounts ? <ContentPlaceholder /> : (
              <ul>{records.accounts.map((account) => <li className={styles.row} key={account.id}>
                <div><h3>{account.name}</h3><p>{account.email}</p></div>
                <span className={styles.tag}>{account.role} · {account.emailVerifiedAt ? "Email verified" : "Email unverified"}</span>
              </li>)}</ul>
            )}
          </section>

          <section className={styles.section} aria-labelledby="registry-title">
            <div className={styles.headerRow}><h2 id="registry-title">Lawyer Registry</h2></div>
            {notice("stats")}
            {errors.stats ? <p>Could not load the lawyer registry.</p> : !records.stats ? <ContentPlaceholder />
              : records.stats.lawyers.length === 0 ? <p>No lawyers have registered.</p> : (
                <div className={styles.table}>
                  <table>
                    <thead><tr><th scope="col">Lawyer</th><th scope="col">Specialization</th><th scope="col">Experience</th><th scope="col">Rating</th><th scope="col">Strikes</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                    <tbody>
                      {records.stats.lawyers.map((lawyer) => (
                        <tr key={lawyer.id}>
                          <td><strong>{lawyer.name}</strong><p>{lawyer.email}</p></td>
                          <td>{lawyer.lawyerProfile?.specialization || "Not provided"}</td>
                          <td>{lawyer.lawyerProfile?.experience ?? 0} years</td>
                          <td>{lawyer.lawyerProfile?.reviewCount ? lawyer.lawyerProfile.rating.toFixed(1) : "—"}</td>
                          <td>{lawyer.strikes} / 3</td>
                          <td><span className={`${styles.tag} ${lawyer.isBanned ? styles.warning : ""}`}>
                            {lawyer.isBanned ? "Banned" : lawyer.lawyerProfile?.suspendedAt ? "Suspended" : lawyer.isVerified ? "Administrator approved" : "Unverified"}
                          </span></td>
                          <td>{!lawyer.isVerified && !lawyer.isBanned && !lawyer.verificationRejectedAt && <a className={`${styles.secondary} mb-2`} href={`#lawyer-review-${lawyer.id}`}>Review verification</a>}
                          {!lawyer.isBanned && <button type="button" className={styles.secondary} disabled={busy !== null} onClick={() => issueStrike(lawyer)} aria-label={`Issue strike to ${lawyer.name}`}>Issue strike</button>}
                          {lawyer.isVerified && !lawyer.isBanned && <details className="mt-2"><summary>Suspend profile</summary>
                            <form className={styles.form} onSubmit={(event) => {
                              event.preventDefault();
                              reviewLawyer(lawyer.id, "suspend", new FormData(event.currentTarget).get("reason"));
                            }}>
                              <label className={styles.field}><FieldLabel>Suspension reason</FieldLabel> <input name="reason" required maxLength={2000} /></label>
                              <button className={styles.danger} disabled={busy !== null}>Suspend</button>
                            </form>
                          </details>}
                          </td>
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
