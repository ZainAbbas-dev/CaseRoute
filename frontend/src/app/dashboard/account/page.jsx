"use client";

import Image from "next/image";
import FieldLabel from "../../../components/field-label";

import { useState } from "react";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

export default function AccountSettings() {
  const { user, login } = useAuthStore();
  const [avatar, setAvatar] = useState(user?.avatar ?? null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const name = new FormData(event.currentTarget).get("name");
      const { data } = await axios.patch(`${apiBase}/api/auth/account`, { name, avatar }, { headers: authHeaders() });
      login(data.user, sessionStorage.getItem("token"));
      setMessage({ text: "Account details saved." });
    } catch (error) {
      setMessage({ error: true, text: error.response?.data?.error || "Could not save your account details." });
    } finally {
      setBusy(false);
    }
  }

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1024 * 1024) {
      setMessage({ error: true, text: "Choose a PNG, JPEG or WebP photo, up to 1 MB." });
      event.target.value = "";
      return;
    }
    setReading(true);
    try {
      const result = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const image = new window.Image();
      image.src = result;
      await image.decode();
      setAvatar(result);
    } catch { setMessage({ error: true, text: "This photo could not be read. Choose another image." }); }
    finally { setReading(false); }
  }

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}><h1>Account settings</h1></div>
        <section className={`${styles.section} mt-4 max-w-xl`} aria-label="Personal details">
          <form onSubmit={save} className={styles.form}>
            <div className="flex items-center gap-4">
              {avatar ? <Image unoptimized src={avatar} alt="Account photo preview" width={88} height={88} className="rounded-full object-cover h-22 w-22" /> : <span className="rounded-full bg-brand-100 p-6" aria-label="No account photo">{user?.name?.slice(0, 1)}</span>}
              <div>
                <label className={styles.field}>Account photo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || reading} onChange={choosePhoto} /></label>
                <small>PNG, JPEG or WebP, up to 1 MB. Save account details to apply.</small>
                {avatar && <button type="button" className={styles.secondary} disabled={busy || reading} onClick={() => setAvatar(null)}>Remove photo</button>}
              </div>
            </div>
            <label className={styles.field}><FieldLabel>Full name</FieldLabel> <input name="name" defaultValue={user?.name} required maxLength={120} /></label>
            <label className={styles.field}>Email address <input value={user?.email || ""} readOnly /></label>
            {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
            <button type="submit" className={styles.button} disabled={busy || reading}>{busy ? "Saving…" : "Save account details"}</button>
          </form>
        </section>
      </main>
    </>
  );
}
