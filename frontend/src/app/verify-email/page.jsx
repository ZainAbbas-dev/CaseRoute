"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../lib/auth-request.mjs";
import { apiBase, authHeaders } from "../../lib/api";
import { AuthScreen, AuthSubmit } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

function Verification() {
  const token = useSearchParams().get("token");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (token) await authClient.post(`${apiBase}/api/auth/verification/confirm`, { token });
      else await authClient.post(`${apiBase}/api/auth/verification/send`, null, { headers: authHeaders() });
      setMessage(token ? "Email verified. Continue to your workspace." : "Check your inbox for the verification link.");
    } catch (error) {
      setError(authFailureMessage(error, "Verification is unavailable. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Verify your email" description="Confirm your email address before opening case data.">
      <form className={styles.form} onSubmit={submit}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {message && <p className={styles.notice} role="status">{message}</p>}
        {!(token && message) && <AuthSubmit busy={busy}>{token ? "Verify email" : "Send verification email"}</AuthSubmit>}
      </form>
      <p className={styles.footer}><Link className={styles.link} href="/dashboard/user">Continue to workspace</Link> · <Link className={styles.link} href="/login">Sign in</Link></p>
    </AuthScreen>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<AuthScreen title="Verify your email" />}><Verification /></Suspense>;
}
