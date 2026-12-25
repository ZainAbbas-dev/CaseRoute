"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../../lib/auth-request.mjs";
import { apiBase } from "../../../lib/api";
import { fieldError } from "../../../lib/validation.mjs";
import { ButtonLink } from "../../../components/ui/button";
import { Notice } from "../../../components/ui/feedback";
import { AuthField, AuthScreen, AuthSubmit, useFieldErrors } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

export default function ResetPassword() {
  const token = useSearchParams().get("token");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const { errors, check, validate } = useFieldErrors({
    password: (value) => value.length < 8 ? "Use at least 8 characters." : fieldError("password", "password", value),
    confirmPassword: (value, form) => value === (form ? form.get("password") : document.querySelector('[name="password"]')?.value) ? "" : "The passwords don't match. Re-enter the same password.",
  });

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!validate(form, [["password", "password"], ["confirmPassword", "password"]])) return;
    setLoading(true);
    try {
      await authClient.post(`${apiBase}/api/auth/reset-password`, { token, newPassword: form.get("password") });
      setSuccess(true);
    } catch (error) {
      setError(authFailureMessage(error, "Could not reset your password. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <AuthScreen title="Password changed" description="Your password has been reset. You've been signed out of other devices.">
        <ButtonLink href="/login" block className="mt-8">Sign in with your new password</ButtonLink>
      </AuthScreen>
    );
  }

  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    return (
      <AuthScreen title="This reset link isn't valid" description="The link may be incomplete or already used. Request a new one to reset your password.">
        <ButtonLink href="/forgot-password" block className="mt-8">Request a new reset link</ButtonLink>
      </AuthScreen>
    );
  }

  const onValidate = (name, value) => check(name, value, "password");
  return (
    <AuthScreen title="Choose a new password" description="Use at least 8 characters.">
      <form className={styles.form} onSubmit={handleSubmit} noValidate aria-labelledby="auth-title">
        {error && <Notice tone="danger">{error}</Notice>}
        <AuthField label="New password" name="password" type="password" autoComplete="new-password" errors={errors} onValidate={onValidate} />
        <AuthField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" errors={errors} onValidate={onValidate} />
        <AuthSubmit busy={loading}>{loading ? "Saving password…" : "Save new password"}</AuthSubmit>
      </form>
      <p className={styles.footer}><Link href="/forgot-password" className="text-link">Request a new link</Link></p>
    </AuthScreen>
  );
}
