"use client";

import ContentPlaceholder from "../../components/content-placeholder";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../lib/auth-request.mjs";
import { apiBase } from "../../lib/api";
import { AuthField, AuthScreen, AuthSubmit } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

function ResetPasswordForm() {
  const token = useSearchParams().get("token");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = form.get("password");
    if (new TextEncoder().encode(newPassword).length > 72) return setError("Use a password of at most 72 bytes.");
    if (newPassword !== form.get("confirmPassword")) return setError("Passwords do not match.");

    setError("");
    setLoading(true);
    try {
      await authClient.post(`${apiBase}/api/auth/reset-password`, { token, newPassword });
      setSuccess(true);
    } catch (error) {
      setError(authFailureMessage(error, "Could not reset your password. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <AuthScreen title="Password reset" description="You can now sign in with your new password.">
        <p className={styles.footer}><Link href="/login" className={styles.link}>Proceed to sign in</Link></p>
      </AuthScreen>
    );
  }

  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    return (
      <AuthScreen title="Invalid reset link" description="Request a new link to reset your password.">
        <p className={styles.footer}><Link href="/forgot-password" className={styles.link}>Request a new link</Link></p>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Choose a new password" description="Use at least eight characters.">
      <form className={styles.form} onSubmit={handleSubmit}>
        <AuthField label="New password" name="password" type="password" autoComplete="new-password" minLength={8} />
        <AuthField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} />
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <AuthSubmit busy={loading}>{loading ? "Saving password…" : "Reset password"}</AuthSubmit>
      </form>
      <p className={styles.footer}><Link href="/forgot-password" className={styles.link}>Request a new link</Link></p>
    </AuthScreen>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthScreen title="Reset password"><ContentPlaceholder /></AuthScreen>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
