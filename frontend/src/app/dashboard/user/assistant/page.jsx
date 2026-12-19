"use client";

import ContentPlaceholder from "../../../../components/content-placeholder";

import FieldLabel from "../../../../components/field-label";

import { useEffect, useState } from "react";
import axios from "axios";
import { apiBase, authHeaders } from "../../../../lib/api";
import WorkspaceHeader from "../../_components/workspace-header";
import styles from "../../_components/desk.module.css";

const base = `${apiBase}/api/assistant`;

export default function LegalAssistantPage() {
  const [threads, setThreads] = useState(null);
  const [current, setCurrent] = useState(null);
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(base, { headers: authHeaders(), signal: controller.signal }).then(({ data }) => setThreads(data))
      .catch(() => { if (!controller.signal.aborted) setError("Could not load conversations."); });
    return () => controller.abort();
  }, []);

  async function perform(action) {
    setBusy(true);
    setError("");
    try { await action({ headers: authHeaders() }); }
    catch (error) { setError(error.response?.data?.error || "Could not complete this action."); }
    finally { setBusy(false); }
  }

  async function send(event) {
    event.preventDefault();
    await perform(async (options) => {
      let thread = current;
      if (!thread) {
        const { data } = await axios.post(base, { title: question.slice(0, 70) }, options);
        thread = { ...data, messages: [] };
        setThreads((items) => [data, ...(items ?? [])]);
        setCurrent(thread);
      }
      const { data } = await axios.post(`${base}/${thread.id}/messages`, { question, consent }, options);
      setCurrent({ ...thread, messages: [...thread.messages, data] });
      setQuestion("");
      setConsent(false);
    });
  }

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}><div><h1>Pakistani legal information assistant</h1><p>Explore general legal procedures and relevant reviewed sources.</p></div></div>
        <p className={styles.notice}>AI-generated information is not a substitute for professional legal advice. Keep questions general. Do not enter names, evidence, or private case details.</p>
        <div className={styles.sections}>
          <section className={styles.section}>
            <div className={styles.headerRow}><h2>Conversations</h2>
              <button className={styles.secondary} type="button" disabled={busy} onClick={() => { setCurrent(null); setQuestion(""); setConsent(false); setError(""); }}>New conversation</button>
            </div>
            {!threads ? !error && <ContentPlaceholder /> : threads.length ? <ul>{threads.map((thread) => (
              <li className={styles.row} key={thread.id}>
                <button className={styles.secondary} type="button" disabled={busy} onClick={() => perform(async (options) => {
                  const { data } = await axios.get(`${base}/${thread.id}`, options);
                  setCurrent(data);
                  setQuestion("");
                  setConsent(false);
                })}>{thread.title}</button>
                <button className={styles.danger} type="button" disabled={busy} onClick={() => {
                  if (!confirm("Delete this conversation?")) return;
                  perform(async (options) => {
                    await axios.delete(`${base}/${thread.id}`, options);
                    setThreads((items) => items.filter((item) => item.id !== thread.id));
                    if (current?.id === thread.id) { setCurrent(null); setQuestion(""); setConsent(false); }
                  });
                }}>Delete</button>
              </li>
            ))}</ul> : <p>No saved conversations.</p>}
          </section>
          <section className={styles.section}>
            <h2>{current?.title || "Ask a legal information question"}</h2>
            {current?.messages.map((entry) => <article className={`${styles.card} mt-3`} key={entry.id}>
              <h3 className="break-words">{entry.question}</h3>
              {entry.answer.excerpts.map((source, index) => <div key={index}>
                <blockquote className="break-words border-l-2 border-brand-200 pl-3">{source.quote}</blockquote>
                <a className="underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
                <small className="block">Reviewed {source.reviewedAt.slice(0, 10)}</small>
              </div>)}
              {entry.answer.specialty && <p>Suggested lawyer specialization: {entry.answer.specialty}</p>}
              <p>{entry.answer.notice}</p>
            </article>)}
            {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
            <form className={`${styles.form} mt-4`} onSubmit={send}>
              <label className={styles.field}><FieldLabel>General question</FieldLabel> <textarea rows={4} maxLength={2000} value={question}
                onChange={(event) => setQuestion(event.target.value)} disabled={busy} required /></label>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={consent} required onChange={(event) => setConsent(event.target.checked)} />
                <FieldLabel>I consent to send this question and recent questions from this assistant conversation to the configured AI provider.</FieldLabel>
              </label>
              <button className={styles.button} disabled={busy || !consent || !question.trim()}>{busy ? "Checking reviewed sources…" : "Ask assistant"}</button>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}
