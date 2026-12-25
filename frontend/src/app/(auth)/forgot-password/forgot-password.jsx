"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../../lib/auth-request.mjs";
import { apiBase } from "../../../lib/api";
import { Notice } from "../../../components/ui/feedback";
import { AuthField, AuthScreen, AuthSubmit, useFieldErrors } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

export default function ForgotPassword() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const { errors, check, validate } = useFieldErrors();

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!validate(form, [["email", "email"]])) return;
    const email = form.get("email").trim();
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
      title={submittedEmail ? "Check your inbox" : "Reset your password"}
      description={submittedEmail ? undefined : "Enter the email address you signed up with and we'll send you a reset link."}
    >
      {submittedEmail ? (
        <Notice tone="success" className={styles.notice}>
          <p>If an account exists for <strong className="inline">{submittedEmail}</strong>, a password reset link is on its way. The link expires, so use it soon.</p>
        </Notice>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate aria-labelledby="auth-title">
          {error && <Notice tone="danger">{error}</Notice>}
          <AuthField label="Email address" name="email" type="email" autoComplete="email" errors={errors} onValidate={(name, value) => check(name, value, "email")} />
          <AuthSubmit busy={loading}>{loading ? "Sending…" : "Send reset link"}</AuthSubmit>
        </form>
      )}
      <p className={styles.footer}><Link href="/login" className="text-link">Back to sign in</Link></p>
    </AuthScreen>
  );
}
