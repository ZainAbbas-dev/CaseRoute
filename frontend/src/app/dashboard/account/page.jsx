"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import { errorMessage } from "../../../lib/use-resource";
import { Avatar, Button, FileUpload, Input, Notice, PageHeader, Panel } from "../../../components/ui";

const roleNames = { USER: "Client", LAWYER: "Lawyer", ADMIN: "Administrator" };

export default function AccountSettings() {
  const { user, login } = useAuthStore();
  const [name, setName] = useState(user?.name ?? "");
  const [avatar, setAvatar] = useState(user?.avatar ?? null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [nameError, setNameError] = useState("");
  const [message, setMessage] = useState(null);

  async function save(event) {
    event.preventDefault();
    setMessage(null);
    if (!name.trim()) return setNameError("Enter your full name.");
    setNameError("");
    setBusy(true);
    try {
      const { data } = await axios.patch(`${apiBase}/api/auth/account`, { name, avatar }, { headers: authHeaders() });
      login(data.user, sessionStorage.getItem("token"));
      setMessage({ text: "Account details saved." });
    } catch (error) {
      setMessage({ error: true, text: errorMessage(error, "Could not save your account details. Your changes are still here.") });
    } finally {
      setBusy(false);
    }
  }

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1024 * 1024) {
      setPhotoError("Choose a PNG, JPEG or WebP photo of 1 MB or less.");
      event.target.value = "";
      return;
    }
    setPhotoError("");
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
    } catch { setPhotoError("This photo could not be read. Choose another image."); }
    finally { setReading(false); }
  }

  return (
    <>
      <PageHeader title="Profile and settings" description="Your name and photo appear to the people you work with on CaseRoute." />
      <div className="grid max-w-2xl gap-6">
        <Panel title="Personal details">
          <form onSubmit={save} className="grid gap-5" noValidate>
            <div className="flex flex-wrap items-start gap-5">
              {avatar
                ? <Image unoptimized src={avatar} alt="Account photo preview" width={88} height={88} className="h-22 w-22 rounded-full border border-border object-cover" />
                : <span aria-label="No account photo" role="img"><Avatar name={user?.name} size={88} /></span>}
              <div className="grid min-w-0 flex-1 basis-60 gap-2">
                <FileUpload label="Account photo" accept="image/png,image/jpeg,image/webp" disabled={busy || reading} onChange={choosePhoto} error={photoError}
                  hint="PNG, JPEG or WebP, up to 1 MB. Save account details to apply it." />
                {avatar && <div><Button variant="text" size="small" disabled={busy || reading} onClick={() => setAvatar(null)}>Remove photo</Button></div>}
              </div>
            </div>
            <Input label="Full name" name="name" required maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} error={nameError} />
            <Input label="Email address" value={user?.email || ""} readOnly hint="Your sign-in email can't be changed here." />
            <Input label="Account type" value={roleNames[user?.role] || ""} readOnly />
            {message && <Notice tone={message.error ? "danger" : "success"} role={message.error ? "alert" : "status"}>{message.text}</Notice>}
            <div><Button type="submit" busy={busy} disabled={busy || reading}>{busy ? "Saving…" : "Save account details"}</Button></div>
          </form>
        </Panel>
        <Panel title="Password">
          <p className="max-w-[70ch]">To change your password, we&apos;ll email you a secure reset link.</p>
          <p className="mt-3"><Link className="text-link" href="/forgot-password">Send me a password reset link</Link></p>
        </Panel>
        {user?.role === "LAWYER" && (
          <Panel title="Professional profile">
            <p className="max-w-[70ch]">Your practice details, availability and Bar credentials are managed separately.</p>
            <p className="mt-3"><Link className="text-link" href="/dashboard/lawyer/profile">Edit your professional profile</Link></p>
          </Panel>
        )}
      </div>
    </>
  );
}
