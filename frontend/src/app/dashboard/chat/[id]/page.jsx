"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import io from "socket.io-client";
import axios from "axios";
import { ArrowLeft, Paperclip, Search, Send } from "lucide-react";
import { apiBase, authHeaders } from "../../../../lib/api";
import useAuthStore from "../../../../store/useAuthStore";
import { downloadDocument } from "../../_components/document-panel";
import { useDocumentTitle } from "../../_components/app-shell";
import { formatDateTime } from "../../../../lib/format";
import { Button, ButtonLink, Input, Notice, PageHeader, Panel, Select, Skeleton } from "../../../../components/ui";
import AudioCall from "./audio-call";
import styles from "../../messages/messages.module.css";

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

  const userId = user?.id;
  // Depends on the account id, not the user object: refreshing the stored
  // profile must not drop the connection (and any call in progress).
  useEffect(() => {
    if (!userId) return;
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
      // The disconnect listener was removed above, so clear the state here:
      // never leave a closed connection on screen as if it were connected.
      setConnected(false);
      setSocket((current) => current === connection ? null : current);
      clearTimeout(timer.current);
    };
  }, [id, userId, base]);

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
    <div className={styles.chat}>
      <ConversationTitle title={title} />
      <PageHeader title={title} breadcrumb={[{ label: "Messages", href: "/dashboard/messages" }, { label: title }]}
        description={connected ? locked ? "This conversation is read-only because the case is closed or reassigned." : "Connected. Messages are delivered instantly." : "Connecting to the conversation…"}
        actions={<ButtonLink variant="secondary" icon={ArrowLeft} href={`${home}/case/${id}`}>Back to case</ButtonLink>} />
      {error && <Notice tone="danger">{error}</Notice>}
      <Panel title="Messages" flush>
        <form className={styles.toolbar} role="search" onSubmit={(event) => { event.preventDefault(); loadPage(true); }}>
          <Input label="Search this conversation" type="search" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} />
          <Button type="submit" variant="secondary" icon={Search}>Search</Button>
          {matches && <Button variant="text" onClick={() => { setMatches(null); setQuery(""); setOlder(messages.length >= 50); }}>Clear search</Button>}
        </form>
        {!connected && !messages.length && !error ? <div className="p-6"><Skeleton lines={4} label="Loading messages" /></div> : (
          <ol className={styles.thread} aria-label="Message history" aria-live="polite">
            {older && items.length > 0 && <li className="self-center"><Button variant="secondary" size="small" onClick={() => loadPage(false)}>Load older messages</Button></li>}
            {items.length === 0 && <li className="m-auto text-center text-muted">{matches ? `No messages match “${appliedQuery}”.` : "No messages yet. Say hello to start the conversation."}</li>}
            {items.map((entry) => (
              <li className={styles.bubble} data-own={entry.senderId === user.id} key={entry.id}>
                <strong>{entry.senderId === user.id ? "You" : entry.sender.name}</strong>
                {entry.text && <p>{entry.text}</p>}
                {entry.attachment && !entry.attachment.deletedAt && entry.attachment.storageState === "AVAILABLE" && (
                  <Button variant="secondary" size="small" icon={Paperclip} className="mt-2" onClick={() => downloadDocument(entry.attachment.id).catch(() => setError("This attachment is unavailable."))}>
                    Download {entry.attachment.fileName}
                  </Button>
                )}
                <span className={styles.bubbleMeta}><time dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>{new Date(entry.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>{entry.senderId === user.id && (entry.readAt ? " · Read" : " · Sent")}</span>
              </li>
            ))}
          </ol>
        )}
        {typing && <p role="status" className={styles.typing}>The other participant is typing…</p>}
        {writable && (
          <form className={styles.composer} onSubmit={send}>
            <div className={styles.composerRow}>
              <Input label="Message" required={!attachmentId} value={draft} placeholder="Write your message…" maxLength={5000} readOnly={sending}
                onChange={(event) => {
                  setDraft(event.target.value);
                  requestId.current = null;
                  if (Date.now() - lastTyping.current > 1500) {
                    lastTyping.current = Date.now();
                    socket.emit("typing", { caseId: id }, () => {});
                  }
                }} />
              <Button type="submit" icon={Send} busy={sending} disabled={sending || (!draft.trim() && !attachmentId)}>Send message</Button>
            </div>
            {attachments.length > 0 && (
              <Select label="Attach a scanned case document" optional value={attachmentId} disabled={sending} onChange={(event) => { requestId.current = null; setAttachmentId(event.target.value); }}>
                <option value="">No attachment</option>
                {attachments.map((file) => <option key={file.id} value={file.id}>{file.fileName}</option>)}
              </Select>
            )}
          </form>
        )}
      </Panel>
      <AudioCall caseId={id} userId={user.id} socket={socket} writable={writable} />
    </div>
  );
}

function ConversationTitle({ title }) {
  useDocumentTitle(title === "Case conversation" ? null : `Conversation: ${title}`);
  return null;
}
