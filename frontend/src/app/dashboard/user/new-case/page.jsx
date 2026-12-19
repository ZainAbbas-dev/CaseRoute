"use client";

import FieldLabel from "../../../../components/field-label";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { apiBase, authHeaders } from "../../../../lib/api";
import WorkspaceHeader from "../../_components/workspace-header";
import styles from "../../_components/desk.module.css";

export default function NewCasePage() {
  const router = useRouter();
  const [review, setReview] = useState(null);
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState(["CIVIL", "CRIMINAL", "FAMILY", "PROPERTY", "CORPORATE", "EMPLOYMENT", "CONSUMER"]);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const isDraft = event.nativeEvent.submitter?.value === "draft";
    setBusy(true);
    setError("");
    try {
      const source = draft || Object.fromEntries(new FormData(event.currentTarget));
      const details = {
        ...source,
        opposingParties: typeof source.opposingParties === "string"
          ? source.opposingParties.split(/[,\n]/).map((part) => part.trim()).filter(Boolean)
          : source.opposingParties,
      };
      const options = { headers: authHeaders() };
      if (review || isDraft) {
        const { data } = await axios.post(`${apiBase}/api/workflow/cases`, { ...details, category, confirm: !isDraft }, options);
        router.push(`/dashboard/user/case/${data.id}`);
      } else {
        const { data } = await axios.post(`${apiBase}/api/workflow/assessment`, details, options);
        setDraft(details);
        setCategory(data.category);
        setCategories(data.categories);
        setReview(data);
      }
    } catch (error) {
      setError(error.response?.data?.error || "Could not save this case.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}><div><h1>Submit a legal case</h1><p>Describe the matter, then review the suggested category.</p></div></div>
        <section className={`${styles.section} mt-4`}>
          <form className={styles.form} onSubmit={submit}>
            <div hidden={!!review}>
              <fieldset className={styles.form} disabled={!!review || busy}>
                <label className={styles.field}><FieldLabel>Case title</FieldLabel> <input name="title" required maxLength={160} placeholder="Enter a concise title for your legal matter" /></label>
                <label className={styles.field}><FieldLabel>Case category</FieldLabel>
                  <select required value={category} onChange={(event) => setCategory(event.target.value)}>
                    <option value="">Choose the category that best fits your case</option>
                    {categories.map((name) => <option key={name} value={name}>{name.toLowerCase()}</option>)}
                  </select>
                </label>
                <label className={styles.field}><FieldLabel>Case description</FieldLabel> <textarea name="description" placeholder="Describe what happened, who is involved, and the outcome you seek" required maxLength={10000} rows={5} /></label>
                <div className={styles.grid}>
                  <label className={styles.field}><FieldLabel>City or location</FieldLabel> <input name="location" placeholder="Enter the city or location" required maxLength={100} /></label>
                  <label className={styles.field}><FieldLabel>Jurisdiction</FieldLabel> <input name="jurisdiction" placeholder="Enter the relevant court or jurisdiction" required maxLength={100} /></label>
                </div>
                <label className={styles.field}>Opposing parties or related entities <textarea name="opposingParties" maxLength={4500} rows={2} /><small>Separate names with commas or line breaks.</small></label>
                <label className={styles.field}>Important date or deadline <input name="importantDate" type="date" /></label>
                <label className={styles.field}>Additional details <textarea name="details" maxLength={5000} rows={3} /></label>
              </fieldset>
            </div>
            {review && (
              <div className={styles.form}>
                <h2>Review your assessment</h2>
                <p>Suggested category: <strong>{review.category.toLowerCase()}</strong>. Rule-based confidence: {review.confidence.toLowerCase()} · Urgency: {review.urgency.toLowerCase()}. This is a screening estimate, not legal advice.</p>
                <label className={styles.field}><FieldLabel>Case category</FieldLabel>
                  <select required value={category || review.category} onChange={(event) => setCategory(event.target.value)}>
                    {review.categories.map((name) => <option key={name} value={name}>{name.toLowerCase()}</option>)}
                  </select>
                </label>
              </div>
            )}
            {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
            <div className={styles.actions}>
              <button disabled={busy} className={styles.button}>{review ? "Confirm case submission" : "Review assessment"}</button>
              {review ? <button type="button" disabled={busy} className={styles.secondary} onClick={() => { setReview(null); setDraft(null); }}>Edit case details</button>
                : <button type="submit" value="draft" disabled={busy} className={styles.secondary}>Save draft</button>}
            </div>
          </form>
        </section>
      </main>
    </>
  );
}
