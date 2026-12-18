"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../lib/auth-request.mjs";
import { apiBase } from "../../lib/api";
import { AuthField, AuthScreen, AuthSubmit } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

export default function ForgotPasswordPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email").trim();
    setError("");
    setLoading(true);
    try {
      await authClient.post(`${apiBase}/api/auth/forgot-password`, { email });
      setSubmittedEmail(email);
    } catch (error) {
      setError(authFailureMessage(error, "Could not request a reset link. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen
      title={submittedEmail ? "Check your inbox" : "Forgot password?"}
      description={submittedEmail ? undefined : "Enter your account email to request a reset link."}
    >
      {submittedEmail ? (
        <p role="status" className={styles.notice}>
          If an account exists for <strong>{submittedEmail}</strong>, a password reset link will be sent.
        </p>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit}>
          <AuthField label="Email address" name="email" type="email" autoComplete="email" />
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <AuthSubmit busy={loading}>{loading ? "Sending…" : "Send reset link"}</AuthSubmit>
        </form>
      )}
      <p className={styles.footer}><Link href="/login" className={styles.link}>Back to sign in</Link></p>
    </AuthScreen>
  );
}
