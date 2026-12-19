"use client";

import { readSnapshot, writeSnapshot } from "../../../lib/dashboard-snapshots.mjs";

import ContentPlaceholder from "../../../components/content-placeholder";

import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

export default function MessagesPage() {
  const [rows, setRows] = useState(() => readSnapshot("conversations") ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const { data } = await axios.get(`${apiBase}/api/messages/conversations`, { headers: authHeaders(), signal: controller.signal });
        writeSnapshot("conversations", data);
        setRows(data);
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("Could not load conversations.");
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    const interval = setInterval(refresh, 10000);
    return () => { controller.abort(); window.removeEventListener("focus", refresh); clearInterval(interval); };
  }, []);

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}><div><h1>Messages</h1><p>Open a case conversation to chat or place an audio call.</p></div></div>
        <section className={`${styles.section} mt-4`}>
          {error && <p role="alert">{error}</p>}
          {!rows ? !error && <ContentPlaceholder /> : !rows.length ? <p>No assigned case conversations yet.</p> : (
            <ul>{rows.map((row) => <li className={styles.row} key={row.id}>
              <div><h2>{row.title}</h2><p className="capitalize">{row.status.replaceAll("_", " ").toLowerCase()}</p></div>
              <div className={styles.actions}>
                {row.unread > 0 && <span className={styles.tag}>{row.unread} unread</span>}
                <Link prefetch={true} href={`/dashboard/chat/${row.id}`} className={styles.secondary}>Open conversation</Link>
              </div>
            </li>)}</ul>
          )}
        </section>
      </main>
    </>
  );
}
