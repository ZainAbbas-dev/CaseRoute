"use client";

import FieldLabel from "../../../../components/field-label";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import io from "socket.io-client";
import axios from "axios";
import { apiBase, authHeaders } from "../../../../lib/api";
import useAuthStore from "../../../../store/useAuthStore";
import WorkspaceHeader from "../../_components/workspace-header";
import { downloadDocument } from "../../_components/document-panel";
import AudioCall from "./audio-call";
import styles from "../../_components/desk.module.css";

function merge(previous, incoming) {
  const byId = new Map(previous.map((entry) => [entry.id, entry]));
  for (const entry of incoming) byId.set(entry.id, { ...entry, readAt: entry.readAt || byId.get(entry.id)?.readAt });
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

export default function ChatPage() {
  const { id } = useParams();
  return <Conversation key={id} id={id} />;
}

function Conversation({ id }) {
  const user = useAuthStore((state) => state.user);
  const [messages, setMessages] = useState([]);
  const [matches, setMatches] = useState(null);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [attachmentId, setAttachmentId] = useState("");
  const [title, setTitle] = useState("Case conversation");
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [locked, setLocked] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [older, setOlder] = useState(true);
  const [typing, setTyping] = useState(false);
  const latestId = useRef(0);
  const requestId = useRef(null);
  const timer = useRef(null);
  const lastTyping = useRef(0);
  const base = `${apiBase}/api/messages/${id}`;

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    const connection = io(apiBase, { auth: { token: sessionStorage.getItem("token") }, autoConnect: false });
    let generation = 0;
    connection.on("connect", async () => {
      const current = ++generation;
      const after = latestId.current;
      try {
        const joined = await connection.timeout(8000).emitWithAck("join_case_room", id);
        if (!joined.ok) throw new Error(joined.error);
        const options = { headers: authHeaders(), signal: controller.signal };
        const [{ data: details }, { data: docs }, { data: recent }] = await Promise.all([
          axios.get(`${apiBase}/api/cases/single/${id}`, options),
          axios.get(`${apiBase}/api/documents/case/${id}`, options),
          axios.get(base, options),
        ]);
        const entries = [...recent];
        if (after) {
          let cursor = after;
          const last = recent.at(-1)?.id || cursor;
          while (cursor < last) {
            const { data: page } = await axios.get(`${base}?after=${cursor}`, options);
            if (!page.length) break;
            entries.push(...page);
            cursor = page.at(-1).id;
          }
        }
        if (controller.signal.aborted || generation !== current) return;
        latestId.current = Math.max(latestId.current, entries.at(-1)?.id || 0);
        setMessages((previous) => merge(previous, entries));
        setOlder((previous) => after ? previous : recent.length === 50);
        setTitle(details.title);
        setAttachments(docs.filter((file) => file.storageState === "AVAILABLE"));
        setLocked(joined.readOnly);
        setConnected(true);
        setSocket(connection);
        setError("");
      } catch (error) {
        if (!controller.signal.aborted && generation === current) setError(error.response?.data?.error || error.message || "Could not connect to this chat.");
      }
    });
    connection.on("disconnect", () => { generation++; setConnected(false); });
    connection.on("connect_error", () => setError("Could not connect to chat. Check your connection or sign in again."));
    connection.on("receive_message", (entry) => {
      latestId.current = Math.max(latestId.current, entry.id);
      setMessages((previous) => merge(previous, [entry]));
    });
    connection.on("messages_read", ({ throughId, readerId }) => {
      setMessages((previous) => previous.map((entry) => entry.recipientId === readerId && entry.id <= throughId
        ? { ...entry, readAt: entry.readAt || new Date().toISOString() } : entry));
    });
    connection.on("peer_typing", () => {
      setTyping(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setTyping(false), 2800);
    });
    connection.connect();
    return () => {
      controller.abort();
      connection.removeAllListeners();
      connection.disconnect();
      clearTimeout(timer.current);
    };
  }, [id, user, base]);

  useEffect(() => {
    const newest = messages.at(-1)?.id;
    if (!connected || !socket || !newest || matches) return;
    function markRead() {
      if (document.visibilityState === "visible") socket.emit("read_messages", { caseId: id, throughId: newest }, () => {});
    }
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [connected, id, messages, socket, matches]);

  async function send(event) {
    event.preventDefault();
    if (!socket?.connected || locked || sending || (!draft.trim() && !attachmentId)) return;
    setSending(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    try {
      const result = await socket.timeout(12000).emitWithAck("send_message", {
        caseId: id, text: draft, requestId: requestId.current, attachmentId: attachmentId || null,
      });
      if (!result.message) throw new Error(result.error);
      setMessages((previous) => merge(previous, [result.message]));
      requestId.current = null;
      setDraft("");
      setAttachmentId("");
    } catch (error) { setError(error.message || "Delivery could not be confirmed."); }
    finally { setSending(false); }
  }

  async function loadPage(search) {
    try {
      const parameters = search ? { q: query } : { before: (matches ?? messages)[0]?.id, ...(matches && { q: appliedQuery }) };
      const { data } = await axios.get(base, { headers: authHeaders(), params: parameters });
      if (search) { setMatches(data); setAppliedQuery(query); }
      else if (matches) setMatches((previous) => merge(previous, data));
      else setMessages((previous) => merge(previous, data));
      setOlder(data.length === 50);
    } catch { setError("Could not load messages."); }
  }

  if (!user) return null;
  const items = matches ?? messages;
  const writable = connected && !locked;
  const home = user.role === "LAWYER" ? "/dashboard/lawyer" : "/dashboard/user";
  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}>
          <div><h1>{title}</h1><p>{connected ? locked ? "Read-only conversation" : "Connected" : "Connecting…"}</p></div>
          <Link prefetch={true} className={styles.heroLink} href={`${home}/case/${id}`}>Back to case</Link>
        </div>
        <div className={styles.sections}>
          {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
          <AudioCall caseId={id} userId={user.id} socket={socket} writable={writable} />
          <section className={styles.section}>
            <div className={styles.headerRow}><h2>Messages</h2></div>
            <form className={styles.actions} onSubmit={(event) => { event.preventDefault(); loadPage(true); }}>
              <label className={styles.field}>Search conversation <input value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} /></label>
              <button className={styles.secondary}>Search</button>
              {matches && <button className={styles.secondary} type="button" onClick={() => { setMatches(null); setQuery(""); setOlder(messages.length >= 50); }}>Clear search</button>}
            </form>
            {older && items.length > 0 && <button className={`${styles.secondary} mt-3`} type="button" onClick={() => loadPage(false)}>Load older messages</button>}
            {items.length ? (
              <ol className={`${styles.chatHistory} mt-3 max-h-[55vh] overflow-y-auto`} aria-label="Message history">{items.map((entry) => (
                <li className={styles.chatMessage} data-own={entry.senderId === user.id} key={entry.id}>
                  <div><strong>{entry.senderId === user.id ? "You" : entry.sender.name}</strong><p className="whitespace-pre-wrap">{entry.text}</p>
                    {entry.attachment && !entry.attachment.deletedAt && entry.attachment.storageState === "AVAILABLE" && (
                      <button className={styles.secondary} type="button" onClick={() => downloadDocument(entry.attachment.id).catch(() => setError("This attachment is unavailable."))}>
                        Download {entry.attachment.fileName}
                      </button>
                    )}
                  </div>
                  <span><time>{new Date(entry.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>{entry.senderId === user.id && (entry.readAt ? " · Read" : " · Sent")}</span>
                </li>
              ))}</ol>
            ) : <p className="mt-3">{matches ? "No matches." : "No messages yet."}</p>}
            {typing && <p role="status">The other participant is typing…</p>}
            {writable && <form className={`${styles.form} mt-4`} onSubmit={send}>
              <label className={styles.field}><FieldLabel required={!attachmentId}>Message</FieldLabel>
                <input required={!attachmentId} value={draft} placeholder="Write your message…" maxLength={5000} readOnly={sending}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    requestId.current = null;
                    if (Date.now() - lastTyping.current > 1500) {
                      lastTyping.current = Date.now();
                      socket.emit("typing", { caseId: id }, () => {});
                    }
                  }} />
              </label>
              {attachments.length > 0 && <label className={styles.field}>Attach a scanned case document
                <select value={attachmentId} disabled={sending} onChange={(event) => { requestId.current = null; setAttachmentId(event.target.value); }}>
                  <option value="">No attachment</option>
                  {attachments.map((file) => <option key={file.id} value={file.id}>{file.fileName}</option>)}
                </select>
              </label>}
              <button className={styles.button} disabled={sending || (!draft.trim() && !attachmentId)}>Send message</button>
            </form>}
          </section>
        </div>
      </main>
    </>
  );
}
