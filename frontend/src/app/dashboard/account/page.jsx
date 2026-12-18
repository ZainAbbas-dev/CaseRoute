"use client";

import FieldLabel from "../../../components/field-label";

import { useState } from "react";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

export default function AccountSettings() {
  const { user, login } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const name = new FormData(event.currentTarget).get("name");
      const { data } = await axios.patch(`${apiBase}/api/auth/account`, { name }, { headers: authHeaders() });
      login(data.user, localStorage.getItem("token"));
      setMessage({ text: "Account details saved." });
    } catch (error) {
      setMessage({ error: true, text: error.response?.data?.error || "Could not save your account details." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}><h1>Account settings</h1></div>
        <section className={`${styles.section} mt-4 max-w-xl`} aria-label="Personal details">
          <form onSubmit={save} className={styles.form}>
            <label className={styles.field}><FieldLabel>Full name</FieldLabel> <input name="name" defaultValue={user?.name} required maxLength={120} /></label>
            <label className={styles.field}>Email address <input value={user?.email || ""} readOnly /></label>
            {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
            <button type="submit" className={styles.button} disabled={busy}>{busy ? "Saving…" : "Save account details"}</button>
          </form>
        </section>
      </main>
    </>
  );
}
