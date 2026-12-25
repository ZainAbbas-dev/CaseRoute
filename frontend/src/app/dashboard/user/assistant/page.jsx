"use client";

import { useState } from "react";
import axios from "axios";
import { BookOpen, ExternalLink, MessageSquarePlus, Trash2 } from "lucide-react";
import { apiBase } from "../../../../lib/api";
import useResource, { useAction } from "../../../../lib/use-resource";
import { formatDate } from "../../../../lib/format";
import { Button, Checkbox, EmptyState, ErrorState, Notice, PageHeader, Panel, Skeleton, Textarea, useConfirm, useToast } from "../../../../components/ui";
import styles from "./assistant.module.css";

const base = `${apiBase}/api/assistant`;

export default function LegalAssistantPage() {
  const threads = useResource("/api/assistant", { live: false, fallback: "Could not load your saved conversations." });
  const [current, setCurrent] = useState(null);
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const { busy, error, setError, run } = useAction();
  const [confirm, confirmDialog] = useConfirm();
  const { notify } = useToast();

  function reset() { setCurrent(null); setQuestion(""); setConsent(false); setError(""); setFieldError(""); }

  async function send(event) {
    event.preventDefault();
    if (!question.trim()) return setFieldError("Write a general question first.");
    if (!consent) return setFieldError("Tick the consent box to send your question.");
    setFieldError("");
    await run(async (options) => {
      let thread = current;
      if (!thread) {
        const { data } = await axios.post(base, { title: question.slice(0, 70) }, options);
        thread = { ...data, messages: [] };
        threads.mutate((items) => [data, ...(items ?? [])]);
        setCurrent(thread);
      }
      const { data } = await axios.post(`${base}/${thread.id}/messages`, { question, consent }, options);
      setCurrent({ ...thread, messages: [...thread.messages, data] });
      setQuestion("");
      setConsent(false);
    }, "The assistant couldn't answer right now. Your question is still here.");
  }

  async function open(thread) {
    await run(async (options) => {
      const { data } = await axios.get(`${base}/${thread.id}`, options);
      setCurrent(data);
      setQuestion("");
      setConsent(false);
    }, "Could not open this conversation.");
  }

  async function remove(thread) {
    if (!(await confirm({ title: "Delete this conversation?", description: `“${thread.title}” and its answers will be permanently deleted.`, confirmLabel: "Delete conversation" }))) return;
    const result = await run((options) => axios.delete(`${base}/${thread.id}`, options), "Could not delete this conversation.");
    if (result.ok) {
      threads.mutate((items) => items.filter((item) => item.id !== thread.id));
      if (current?.id === thread.id) reset();
      notify("Conversation deleted.");
    }
  }

  return (
    <>
      {confirmDialog}
      <PageHeader title="Legal information assistant" description="Ask general questions about Pakistani law and procedure. Answers quote reviewed official sources."
        actions={<Button variant="secondary" icon={MessageSquarePlus} disabled={busy} onClick={reset}>New conversation</Button>} />
      <Notice tone="warning" title="General information, not legal advice" className="mb-6">
        <p>Keep questions general. Don&apos;t include names, evidence or private details of your case. For advice on your situation, ask your lawyer.</p>
      </Notice>
      <div className={styles.layout}>
        <Panel title="Saved conversations" flush>
          {threads.error ? <div className="p-4"><ErrorState message={threads.error} onRetry={threads.reload} /></div>
            : threads.loading ? <div className="px-4"><Skeleton lines={4} /></div>
            : !threads.data.length ? <EmptyState compact title="No saved conversations">Your questions are saved here so you can return to them.</EmptyState>
            : (
              <ul className={styles.threads}>
                {threads.data.map((thread) => (
                  <li key={thread.id} className={styles.thread} data-active={current?.id === thread.id}>
                    <button type="button" className={styles.threadOpen} disabled={busy} onClick={() => open(thread)} aria-current={current?.id === thread.id || undefined}>
                      <span>{thread.title}</span>
                      {thread.createdAt && <small>{formatDate(thread.createdAt)}</small>}
                    </button>
                    <Button variant="text" size="small" icon={Trash2} disabled={busy} onClick={() => remove(thread)} aria-label={`Delete conversation ${thread.title}`} className={styles.deleteButton} />
                  </li>
                ))}
              </ul>
            )}
        </Panel>
        <Panel title={current?.title || "Ask a question"}>
          {current?.messages.length ? (
            <ol className={styles.answers}>
              {current.messages.map((entry) => (
                <li key={entry.id} className={styles.answer}>
                  <p className={styles.question}>{entry.question}</p>
                  {entry.answer.excerpts.length === 0 && <p className="text-muted">No reviewed source answered this question.</p>}
                  {entry.answer.excerpts.map((source, index) => (
                    <figure key={index} className={styles.source}>
                      <blockquote>{source.quote}</blockquote>
                      <figcaption>
                        <a className="text-link inline-flex items-center gap-1" href={source.url} target="_blank" rel="noreferrer">{source.title}<ExternalLink size={14} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>
                        <small> · Reviewed {formatDate(source.reviewedAt)}</small>
                      </figcaption>
                    </figure>
                  ))}
                  {entry.answer.specialty && <p className="text-sm">Suggested lawyer specialization: <strong>{entry.answer.specialty}</strong></p>}
                  <p className="text-sm text-muted">{entry.answer.notice}</p>
                </li>
              ))}
            </ol>
          ) : !current && <EmptyState compact icon={BookOpen} title="Ask about a law or procedure">For example: “What rights does a person have to a fair trial?”</EmptyState>}
          <form className="mt-6 grid gap-4" onSubmit={send} noValidate>
            {error && <Notice tone="danger">{error}</Notice>}
            <Textarea label={current ? "Ask a follow-up question" : "Your general question"} rows={4} maxLength={2000} value={question}
              onChange={(event) => setQuestion(event.target.value)} disabled={busy} required error={fieldError && !question.trim() ? fieldError : undefined} />
            <Checkbox required checked={consent} onChange={(event) => setConsent(event.target.checked)}
              label="I agree to send this question, and recent questions from this conversation, to the configured AI provider." />
            {fieldError && question.trim() && !consent && <p className="text-sm font-medium text-danger" role="alert">{fieldError}</p>}
            <div><Button type="submit" busy={busy} disabled={busy}>{busy ? "Checking reviewed sources…" : "Ask the assistant"}</Button></div>
          </form>
        </Panel>
      </div>
    </>
  );
}
